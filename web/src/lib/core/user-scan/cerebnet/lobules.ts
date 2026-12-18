// CerebNet's networks on onnxruntime-web's WebGPU in their own worker, after the scan has opened. The
// models are FastSurfer's CerebNet checkpoints v1.0.0 (Kügler, Faber, Bahrami-Rad and Reuter,
// doi:10.5281/zenodo.10390742, CC BY 4.0), changed by Planum: converted to ONNX with each max
// pooling's indices and max unpooling rewritten as strided maxima, and weights stored as float16.
// Each session submits one dispatch at a time and is released before the next view's is made, as
// TopoFit's are.
import type { InferenceSession, Tensor } from 'onnxruntime-web/webgpu';
import { sha256Hex } from '../../assets/asset-cache.ts';
import type { Grid } from '../conform.ts';
import {
  cerebellarLobules,
  CHANNELS,
  nearScanEdge,
  PLANES,
  type Plane,
  type ViewNetwork,
} from './cerebnet.ts';

/**
 * Why a scan has no lobules: the stage did not run, was refused, failed on this device, or its worker
 * stopped (scan.ts `lobuleWorker`).
 */
export type LobuleRefusal =
  'no-webgpu' | 'field-of-view' | 'no-cerebellum' | 'download' | 'checksum' | 'failed' | 'stopped';

const MODELS: Record<Plane, { url: URL; sha256: string }> = {
  axial: {
    url: new URL('./cerebnet-axial.onnx', import.meta.url),
    sha256: '84e2461c8217b72a68748164e6cd09237d7af7953f7d2131df2d0bda577f3b3e',
  },
  coronal: {
    url: new URL('./cerebnet-coronal.onnx', import.meta.url),
    sha256: '5499491078073db9cde7d661b8782a1e1e74dc80e7dc4ab167a4b7efe9396665',
  },
  sagittal: {
    url: new URL('./cerebnet-sagittal.onnx', import.meta.url),
    sha256: 'dd7e01262549c3a09476ec74bfcdebc7859c58372a4fd5881338bc47604cfcd1',
  },
};

/** A model's bytes, or why they cannot be used: not fetched, or not the bytes published. */
async function model(plane: Plane): Promise<Uint8Array<ArrayBuffer> | 'download' | 'checksum'> {
  const { url, sha256: expected } = MODELS[plane];
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const response = await fetch(url);
    if (!response.ok) return 'download';
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    console.error(error);
    return 'download';
  }
  return (await sha256Hex(bytes)) === expected ? bytes : 'checksum';
}

/** onnxruntime's code, or `download` where it could not be fetched, as a model that was not. */
async function runtime() {
  try {
    return await import('onnxruntime-web/webgpu');
  } catch (error) {
    console.error(error);
    return 'download' as const;
  }
}

const fetchCerebNet = async () => {
  const [ort, ...models] = await Promise.all([runtime(), ...PLANES.map(model)]);
  if (typeof ort === 'string') return ort;
  const failed = models.find((bytes) => typeof bytes === 'string');
  if (failed) return failed;
  return {
    ort,
    models: Object.fromEntries(PLANES.map((plane, i) => [plane, models[i]])) as Record<
      Plane,
      Uint8Array<ArrayBuffer>
    >,
  };
};

let loading: ReturnType<typeof fetchCerebNet> | null = null;

/**
 * onnxruntime and the three models, fetched once and checked. The worker asks for them as it starts,
 * while the scan is segmented; models that could not be fetched or did not check are fetched again by
 * the run.
 */
export function loadCerebNet(): ReturnType<typeof fetchCerebNet> {
  loading ??= fetchCerebNet().then((loaded) => {
    if (typeof loaded === 'string') loading = null;
    return loaded;
  });
  return loading;
}

/** onnxruntime or the GPU device failed under a network: the scan stays as it is. */
class DeviceFailure extends Error {}

const onDevice = async <T>(work: Promise<T>): Promise<T> => {
  try {
    return await work;
  } catch (cause) {
    throw new DeviceFailure('CerebNet did not run on this device', { cause });
  }
};

const OPTIONS: InferenceSession.SessionOptions = {
  executionProviders: ['webgpu'],
  graphOptimizationLevel: 'all',
  logSeverityLevel: 3,
  extra: { ep: { webgpuexecutionprovider: { maxNumPendingDispatches: '1' } } },
};

/**
 * The cerebellar lobules of a conformed T1 (bytes) and its MindSnap codes, as FreeSurfer codes on
 * the same grid, or why there are none. A cerebellum within 5 mm of the scan's edge (`scan`, the
 * file's grid, against `labels`, the conformed one) is refused before anything runs.
 */
export async function scanLobules(
  t1: Uint8Array,
  codes: Uint16Array,
  scan: Grid,
  labels: Pick<Grid, 'voxelToWorld'>,
): Promise<Uint16Array | LobuleRefusal> {
  if (nearScanEdge(codes, scan, labels)) return 'field-of-view';
  const loaded = await loadCerebNet();
  if (typeof loaded === 'string') return loaded;
  const { ort, models } = loaded;
  ort.env.wasm.numThreads = 1;
  const open = async (plane: Plane): Promise<ViewNetwork> => {
    const session = await onDevice(ort.InferenceSession.create(models[plane], OPTIONS));
    // onnxruntime destroys its device as the last session is released, so each view watches the
    // device its own session runs on. A device lost while the view runs fails the run rather than
    // leaving it waiting.
    const device = (await onDevice(ort.env.webgpu.device)) as {
      lost: Promise<{ reason: string; message: string }>;
    };
    const lost = device.lost.then(({ reason, message }) => {
      throw new Error(`The GPU device was lost (${reason}): ${message}`);
    });
    // Handled by the run it is raced with; the loss as the session is released has none to fail.
    lost.catch(() => {});
    return {
      run: async (stacks, count) => {
        const feeds = { stack: new ort.Tensor('float32', stacks, [count, CHANNELS, 128, 128]) };
        const result: Record<string, Tensor> = await onDevice(
          Promise.race([session.run(feeds), lost]),
        );
        const logits = result.logits!;
        try {
          return (await onDevice(logits.getData())) as Float32Array;
        } finally {
          logits.dispose();
        }
      },
      release: () => onDevice(session.release()),
    };
  };
  try {
    const lobules = await cerebellarLobules(t1, codes, open);
    if (!lobules) return 'no-cerebellum';
    if (lobules.some(Boolean)) return lobules;
    // A cerebellum the networks label nowhere, as logits that are not numbers do: the device failed.
    console.error(new Error('CerebNet labelled no voxel of the cerebellum'));
    return 'failed';
  } catch (error) {
    // The GPU device can be lost on integrated graphics, as under TopoFit; the scan stays as it is.
    if (!(error instanceof DeviceFailure)) throw error;
    console.error(error);
    return 'failed';
  }
}
