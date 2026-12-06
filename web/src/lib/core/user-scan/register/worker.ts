// One hemisphere's sphere registration, off the scan worker's thread.
import type { Hemisphere } from '../topofit/preprocess.ts';
import { runChain } from './chain.ts';

export interface RegisterJob {
  hemi: Hemisphere;
  /** `?h.white`, a surface file. */
  white: Uint8Array;
  /** Where the tools and folding atlases are served. */
  tools: string;
}

export type RegisterReply =
  | { kind: 'step'; step: number }
  | { kind: 'done'; sphereReg: Uint8Array; distanceError: number }
  | { kind: 'error'; error: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<RegisterJob>) => void) | null;
  location: Location;
  postMessage(message: RegisterReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = async ({ data: { hemi, white, tools } }) => {
  try {
    const { sphereReg, distanceError } = await runChain(
      hemi,
      white,
      new URL(tools, scope.location.href),
      (step) => scope.postMessage({ kind: 'step', step }, []),
    );
    scope.postMessage({ kind: 'done', sphereReg, distanceError }, [sphereReg.buffer]);
  } catch (error) {
    scope.postMessage(
      { kind: 'error', error: error instanceof Error ? error.message : String(error) },
      [],
    );
  }
};
