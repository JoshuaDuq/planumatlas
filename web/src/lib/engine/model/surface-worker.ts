import { readSurface, restoreGlb } from '../../core/assets/shared-surface.ts';
import { spliced } from '../../core/assets/spliced.ts';

/** One layer as the site serves it, and the file it shares: its anatomy's surface, or structures. */
export interface SurfaceJob {
  shares: 'surface' | 'structures';
  shared: ArrayBuffer;
  part: ArrayBuffer;
}

/** The layer's whole GLB. */
export type SurfaceReply = { glb: ArrayBuffer } | { error: string };

/** The slice of a dedicated worker's global scope this module uses (the app's tsconfig is DOM). */
interface WorkerScope {
  onmessage: ((event: MessageEvent<SurfaceJob>) => void) | null;
  postMessage(message: SurfaceReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = async ({ data }) => {
  const [part, shared] = [new Uint8Array(data.part), new Uint8Array(data.shared)];
  try {
    const glb =
      data.shares === 'surface'
        ? await restoreGlb(part, await readSurface(shared))
        : spliced(part, shared);
    scope.postMessage({ glb: glb.buffer }, [glb.buffer]);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }, []);
  }
};
