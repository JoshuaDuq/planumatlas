// TopoFit (deepsurfer, FreeSurfer 8.2) on onnxruntime-web's WebGPU: the reader's white and pial
// surfaces from their conformed T1, both hemispheres. Each model session is released as soon as it
// has run, and submits its work to the GPU one dispatch at a time: an integrated GPU held longer
// by one submission is reset by the system, and the device is lost.
import type { InferenceSession, Tensor } from 'onnxruntime-web/webgpu';
import {
  alignInput,
  fitAffine,
  mat,
  topofitInput,
  toSurface,
  type Hemisphere,
  type Mat4,
  type Template,
} from './preprocess.ts';
import { scanChunk } from '../scan-error.ts';
import { LEVELS, templateTopology } from './topology.ts';

export interface HemisphereSurfaces {
  /** Surface RAS (tkregister) millimetres, x y z per vertex. */
  white: Float32Array;
  pial: Float32Array;
  /** Triangles shared by both surfaces, wound outward. */
  faces: Uint32Array;
  /** FreeSurfer's own thickness at each vertex, mm, where a subject's folder gives it; 0 off the cortex. */
  thickness?: Float32Array;
  /** FreeSurfer's sulcal depth at each vertex, mm, where a subject's folder or the registration gives it. */
  sulc?: Float32Array;
  /** sphere.reg at each vertex, where a subject's folder or the registration gives it. */
  sphere?: Float32Array;
}

export type TopoFitSurfaces = Record<Hemisphere, HemisphereSurfaces>;

async function download(url: URL): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

// onnxruntime and the template are the scan's code; the models are its weights.
const fetchTopoFit = () =>
  Promise.all([
    scanChunk(import('onnxruntime-web/webgpu')),
    scanChunk(import('./template.json') as Promise<{ default: Template }>),
    download(new URL('./align.onnx', import.meta.url)),
    download(new URL('./topofit.onnx', import.meta.url)),
  ]);

let loading: ReturnType<typeof fetchTopoFit> | null = null;

/**
 * onnxruntime, TopoFit's template and both models' weights, fetched once. The scan worker asks for
 * them while the scan is segmented, so the fit does not wait on the network; a fetch that failed is
 * tried again by the fit.
 */
export function loadTopoFit(): ReturnType<typeof fetchTopoFit> {
  loading ??= fetchTopoFit().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Each triangle's corners in reverse order: deepsurfer's right-hemisphere winding. */
function reversed(faces: Int32Array): Uint32Array {
  const out = Uint32Array.from(faces);
  for (let f = 0; f < out.length; f += 3) [out[f], out[f + 2]] = [faces[f + 2]!, faces[f]!];
  return out;
}

export interface FitListener {
  /** A hemisphere's fit starts. */
  onFitting?: (hemi: Hemisphere) => void;
  /** A hemisphere's surfaces, as soon as they are fitted. */
  onFitted?: (hemi: Hemisphere, surfaces: HemisphereSurfaces) => void;
}

/** The surfaces of a T1 on FreeSurfer's conformed grid (bytes, `vox2world` to scanner RAS). */
export async function fitSurfaces(
  t1: Uint8Array,
  vox2world: Mat4,
  { onFitting, onFitted }: FitListener = {},
): Promise<TopoFitSurfaces> {
  const [ort, { default: template }, alignModel, topofitModel] = await loadTopoFit();
  // The site cannot be cross-origin isolated, so onnxruntime's WebAssembly side runs one thread.
  ort.env.wasm.numThreads = 1;
  const options: InferenceSession.SessionOptions = {
    executionProviders: ['webgpu'],
    graphOptimizationLevel: 'all',
    // Errors only: its node-placement warning reaches the console as an error.
    logSeverityLevel: 3,
    // onnxruntime gathers several dispatches into each GPU submission. On an integrated GPU (AMD
    // RDNA 2, Windows) one of the right hemisphere's could hold the GPU until Windows reset it
    // (DXGI_ERROR_DEVICE_HUNG), about one scan in four. One dispatch per submission fitted 16 scans
    // of 16 there, in the same time and with the same surfaces.
    extra: { ep: { webgpuexecutionprovider: { maxNumPendingDispatches: '1' } } },
  };
  const float = (data: Float32Array, dims: readonly number[]) =>
    new ort.Tensor('float32', data, dims);
  const topology = templateTopology(template.base_faces);
  const tables = Object.fromEntries(
    Object.entries(topology.inputs).map(([name, { data, dims }]) => [
      name,
      data instanceof Float32Array ? float(data, dims) : new ort.Tensor('int32', data, dims),
    ]),
  );
  const volume = { data: Float32Array.from(t1), dims: [256, 256, 256], vox2world };
  // One session at a time, each released once it has run, and TopoFit's made anew for each
  // hemisphere: its buffers are then freed between the two runs.
  const run = async (model: Uint8Array, feeds: Record<string, Tensor>) => {
    const session = await ort.InferenceSession.create(model, options);
    try {
      // onnxruntime destroys its device as the last session is released: each run watches its own.
      // A device lost while the run waits fails the run rather than leaving it waiting.
      const device = (await ort.env.webgpu.device) as {
        lost: Promise<{ reason: string; message: string }>;
      };
      const lost = device.lost.then(({ reason, message }) => {
        throw new Error(`The GPU device was lost (${reason}): ${message}`);
      });
      return await Promise.race([session.run(feeds), lost]);
    } finally {
      await session.release();
    }
  };
  const surface = (vertices: Float32Array, matrix: Mat4) => {
    const positions = toSurface(vertices, matrix);
    if (!positions.every(Number.isFinite)) throw new Error('TopoFit gave a non-finite vertex');
    return positions;
  };
  const a = alignInput(volume);
  const aligned = await run(alignModel, {
    image: float(a.image, a.dims),
    vox2world: float(mat.flat32(a.vox2world), [4, 4]),
  });
  const target = Float32Array.from(aligned.target!.data as Float32Array);
  const mass = Float32Array.from(aligned.mass!.data as Float32Array);
  for (const tensor of Object.values(aligned)) tensor.dispose();
  const faces = topology.levels[LEVELS - 1]!.faces;
  const surfaces: Partial<TopoFitSurfaces> = {};
  for (const hemi of ['lh', 'rh'] as const) {
    onFitting?.(hemi);
    const affine = fitAffine(template.align_source.flat(), target, mass, hemi);
    const input = topofitInput(volume, affine, hemi, template);
    const out = await run(topofitModel, {
      image: float(input.image, input.dims),
      affine: float(mat.flat32(input.affine), [4, 4]),
      ...tables,
    });
    const fitted = {
      white: surface(out.interior!.data as Float32Array, input.toSurface),
      pial: surface(out.exterior!.data as Float32Array, input.toSurface),
      faces: hemi === 'rh' ? reversed(faces) : Uint32Array.from(faces),
    };
    for (const tensor of Object.values(out)) tensor.dispose();
    surfaces[hemi] = fitted;
    onFitted?.(hemi, fitted);
  }
  return surfaces as TopoFitSurfaces;
}
