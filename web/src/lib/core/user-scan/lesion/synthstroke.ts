// SynthStroke on onnxruntime-web's WebGPU in its own worker, before the cortex is fitted. The model
// is the SPM toolbox's (Chalcroft, Pappas, Price and Ashburner, doi:10.59275/j.melba.2025-f3g6, MIT),
// changed by Planum: converted to ONNX with the softmax's lesion channel as its output and weights
// stored as float16 (scripts/prepare_scan_synthstroke.py).
import { DeviceFailure, fetchModel, openNetwork, runtime, type ServedModel } from '../network.ts';
import { SIDE } from './outline.ts';

/** Why the scan was not searched for a lesion. */
export type SearchRefusal = 'no-webgpu' | 'download' | 'checksum' | 'failed' | 'stopped';

const MODEL: ServedModel = {
  url: new URL('./synthstroke.onnx', import.meta.url),
  sha256: '0846140f4d5076a709d98c2d4187fe3b2490dbc9e4afaacb5517f2c7af11a9f3',
};

const fetchSynthStroke = async () => {
  const [ort, model] = await Promise.all([runtime(), fetchModel(MODEL)]);
  return typeof ort === 'string' ? ort : typeof model === 'string' ? model : { ort, model };
};

let loading: ReturnType<typeof fetchSynthStroke> | null = null;

/** onnxruntime and the model, fetched once and checked; a run fetches again what failed. */
export function loadSynthStroke(): ReturnType<typeof fetchSynthStroke> {
  loading ??= fetchSynthStroke().then((loaded) => {
    if (typeof loaded === 'string') loading = null;
    return loaded;
  });
  return loading;
}

/** Each voxel's lesion probability in the network's box (outline.ts `networkInput`), or why there is none. */
export async function lesionProbability(
  values: Float32Array<ArrayBuffer>,
): Promise<Float32Array | SearchRefusal> {
  const loaded = await loadSynthStroke();
  if (typeof loaded === 'string') return loaded;
  try {
    const network = await openNetwork(loaded.ort, loaded.model);
    const probability = await network.run('t1', values, [1, 1, SIDE, SIDE, SIDE], 'lesion');
    // The answer stands whether or not the device then lets the network go.
    await network.release().catch((error: unknown) => console.error(error));
    if (probability.every((p) => p >= 0 && p <= 1)) return probability;
    // A device that fails quietly gives values that are no probability: they say nothing of a lesion.
    console.error(new Error('SynthStroke gave values that are no probability'));
    return 'failed';
  } catch (error) {
    if (!(error instanceof DeviceFailure)) throw error;
    console.error(error);
    return 'failed';
  }
}
