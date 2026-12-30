// A network on onnxruntime-web's WebGPU, as CerebNet's and SynthStroke's workers run theirs: its
// code and model fetched and checked, and a session that submits one dispatch at a time.
import type { InferenceSession, Tensor } from 'onnxruntime-web/webgpu';
import { sha256Hex } from '../assets/asset-cache.ts';

/** A model as Planum serves it. */
export interface ServedModel {
  url: URL;
  sha256: string;
}

/** A model's bytes, or why they cannot be used: not fetched, or not the bytes published. */
export async function fetchModel({
  url,
  sha256,
}: ServedModel): Promise<Uint8Array<ArrayBuffer> | 'download' | 'checksum'> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const response = await fetch(url);
    if (!response.ok) return 'download';
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    console.error(error);
    return 'download';
  }
  return (await sha256Hex(bytes)) === sha256 ? bytes : 'checksum';
}

/** onnxruntime's code, or `download` where it could not be fetched, as a model that was not. */
export async function runtime() {
  try {
    return await import('onnxruntime-web/webgpu');
  } catch (error) {
    console.error(error);
    return 'download' as const;
  }
}

export type Runtime = Exclude<Awaited<ReturnType<typeof runtime>>, string>;

/** onnxruntime or the GPU device failed under a network: the scan stays as it is. */
export class DeviceFailure extends Error {}

const onDevice = async <T>(work: Promise<T>): Promise<T> => {
  try {
    return await work;
  } catch (cause) {
    throw new DeviceFailure('The network did not run on this device', { cause });
  }
};

const OPTIONS: InferenceSession.SessionOptions = {
  executionProviders: ['webgpu'],
  graphOptimizationLevel: 'all',
  logSeverityLevel: 3,
  extra: { ep: { webgpuexecutionprovider: { maxNumPendingDispatches: '1' } } },
};

/** A session on `model`; a failure of the device under it is a `DeviceFailure`. */
export async function openNetwork(ort: Runtime, model: Uint8Array) {
  ort.env.wasm.numThreads = 1;
  const session = await onDevice(ort.InferenceSession.create(model, OPTIONS));
  // onnxruntime destroys its device as the last session is released, so each session watches the
  // device it runs on. A device lost while it runs fails the run rather than leaving it waiting.
  const device = (await onDevice(ort.env.webgpu.device)) as {
    lost: Promise<{ reason: string; message: string }>;
  };
  const lost = device.lost.then(({ reason, message }) => {
    throw new Error(`The GPU device was lost (${reason}): ${message}`);
  });
  // Handled by the run it is raced with; the loss as the session is released has none to fail.
  lost.catch(() => {});
  return {
    /** The values of `output` for one input. */
    run: async (
      input: string,
      values: Float32Array<ArrayBuffer>,
      dims: readonly number[],
      output: string,
    ): Promise<Float32Array> => {
      const feeds = { [input]: new ort.Tensor('float32', values, dims) };
      const result: Record<string, Tensor> = await onDevice(
        Promise.race([session.run(feeds), lost]),
      );
      const given = result[output]!;
      try {
        return (await onDevice(given.getData())) as Float32Array;
      } finally {
        given.dispose();
      }
    },
    release: () => onDevice(session.release()),
  };
}
