// One hemisphere's sphere registration, or the check of a licence, off the caller's thread.
import { RegistrationError, type RegistrationFailure } from '../scan-error.ts';
import type { Hemisphere } from '../topofit/preprocess.ts';
import { licenceAccepted, runChain } from './chain.ts';

export interface RegisterJob {
  kind: 'register';
  hemi: Hemisphere;
  /** The fitted white surface, a surface file. */
  fitted: Uint8Array;
  /** Where the tools and folding atlases are served. */
  tools: string;
  /** The reader's FreeSurfer licence, the text of their license.txt. */
  licence: string;
  /** The Web Lock the worker holds while it lives (register.ts `registerHemisphere`). */
  lock: string;
}

/** Ask FreeSurfer's own check whether it accepts a licence. */
export interface LicenceJob {
  kind: 'licence';
  tools: string;
  licence: string;
}

export type RegisterReply =
  | { kind: 'step'; step: number }
  | {
      kind: 'done';
      white: Uint8Array;
      sphereReg: Uint8Array;
      distanceError: number;
      /** The finer mesh of the sulcal depth and its `?h.sulc`. */
      depth: { white: Uint8Array; sulc: Uint8Array };
    }
  | { kind: 'licence'; accepted: boolean }
  | { kind: 'error'; error: string; failure?: RegistrationFailure };

interface WorkerScope {
  onmessage: ((event: MessageEvent<RegisterJob | LicenceJob>) => void) | null;
  location: Location;
  postMessage(message: RegisterReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

/** Holds `lock` until the worker ends, however it ends, so the thread that started it learns of the end. */
const live = (lock: string) =>
  new Promise<void>((held) => {
    void navigator.locks.request(lock, () => {
      held();
      return new Promise<never>(() => {});
    });
  });

scope.onmessage = async ({ data: job }) => {
  try {
    const tools = new URL(job.tools, scope.location.href);
    if (job.kind === 'licence') {
      const accepted = await licenceAccepted(job.licence, tools);
      return scope.postMessage({ kind: 'licence', accepted }, []);
    }
    await live(job.lock);
    const { white, sphereReg, distanceError, depth } = await runChain(
      job.hemi,
      job.fitted,
      tools,
      job.licence,
      (step) => scope.postMessage({ kind: 'step', step }, []),
    );
    scope.postMessage({ kind: 'done', white, sphereReg, distanceError, depth }, [
      white.buffer,
      sphereReg.buffer,
      depth.white.buffer,
      depth.sulc.buffer,
    ]);
  } catch (error) {
    scope.postMessage(
      {
        kind: 'error',
        error: error instanceof Error ? error.message : String(error),
        failure: error instanceof RegistrationError ? error.failure : undefined,
      },
      [],
    );
  }
};
