// The WebGPU adapter TopoFit and CerebNet run on, judged as brainchop's checkSupport judges one
// (@brainchop/core device.ts). Its import would load brainchop with the dialog, so its rules are here.

/** brainchop's WEBGPU_ADAPTER_TIMEOUT_MS: a GPU process that crashed can leave the request unanswered. */
const ADAPTER_TIMEOUT_MS = 10_000;
/** brainchop's SOFTWARE_RENDERER: a rasteriser on the CPU, too slow to run a model on. */
const SOFTWARE_RENDERER = /SwiftShader|llvmpipe|lavapipe|softpipe|Software|Basic Render/i;

interface Adapter {
  info?: {
    vendor: string;
    architecture: string;
    description?: string;
    isFallbackAdapter?: boolean;
  };
  isFallbackAdapter?: boolean;
}

/**
 * This browser's hardware WebGPU adapter, as the models get it (no power preference); null without
 * WebGPU, with a fallback or software adapter, or with none given within 10 s.
 */
export async function hardwareAdapter(): Promise<Adapter | null> {
  const { gpu } = navigator as { gpu?: { requestAdapter(): Promise<Adapter | null> } };
  if (!gpu) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const adapter = await Promise.race([
    gpu.requestAdapter().catch(() => null),
    new Promise<null>((resolve) => (timer = setTimeout(resolve, ADAPTER_TIMEOUT_MS, null))),
  ]).finally(() => clearTimeout(timer));
  if (!adapter) return null;
  const { info } = adapter;
  const software =
    (info?.isFallbackAdapter ?? adapter.isFallbackAdapter) ||
    SOFTWARE_RENDERER.test(`${info?.vendor} ${info?.architecture} ${info?.description}`);
  return software ? null : adapter;
}
