import { readSurface, restoreGlb } from '../../core/assets/shared-surface.ts';

/** One layer as the site serves it, and the surface it shares. */
export interface SurfaceJob {
  surface: ArrayBuffer;
  part: ArrayBuffer;
}

/** The layer's published GLB. */
export type SurfaceReply = { glb: ArrayBuffer } | { error: string };

/** The slice of a dedicated worker's global scope this module uses (the app's tsconfig is DOM). */
interface WorkerScope {
  onmessage: ((event: MessageEvent<SurfaceJob>) => void) | null;
  postMessage(message: SurfaceReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = async ({ data: { surface, part } }) => {
  try {
    const glb = await restoreGlb(new Uint8Array(part), await readSurface(new Uint8Array(surface)));
    scope.postMessage({ glb: glb.buffer }, [glb.buffer]);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }, []);
  }
};
