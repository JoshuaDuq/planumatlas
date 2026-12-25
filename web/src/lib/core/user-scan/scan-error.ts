export { ScanError, scanChunk, type ScanFailure } from './scan-failure.ts';
import type { ScanError, ScanFailure } from './scan-failure.ts';

/**
 * Whether a worker's `error` event says its script was not fetched or did not load: the browser
 * fires a plain Event then, and an ErrorEvent, with its message, for an error the script threw
 * (as lib/core/assets/worker-load.ts reads it).
 */
export const workerUnloaded = (event: Event): boolean => !('message' in event);

/** A failure's reason in the reader's language; one that names a file takes it. */
export const scanReason = (
  reasons: Record<ScanFailure, string | ((file: string) => string)>,
  error: ScanError,
): string => {
  const reason = reasons[error.code];
  return typeof reason === 'string' ? reason : reason(error.file ?? '');
};

type Side = 'left' | 'right';

/**
 * Why the open scan's cortex was not registered: a FreeSurfer tool's exit or its want of memory on
 * a hemisphere, a file of the tools that could not be downloaded, the code that registers it that
 * could not be fetched, the licence FreeSurfer refused, a worker the browser stopped (a
 * hemisphere's, or the scan's own without `side`), a fit that did not run when the registration ran
 * again, the reader's cancel, or an error of Planum's own.
 */
export type RegistrationFailure =
  | { cause: 'exit'; tool: string; status: number; side: Side }
  | { cause: 'memory'; tool: string; side: Side }
  | { cause: 'download'; file: string }
  | { cause: 'chunk' }
  | { cause: 'licence' }
  | { cause: 'worker'; side?: Side }
  | { cause: 'fit' }
  | { cause: 'cancelled' }
  | { cause: 'unexpected' };

/** A registration that failed for a cause the reader is told; it crosses the workers as its failure. */
export class RegistrationError extends Error {
  readonly failure: RegistrationFailure;

  constructor(failure: RegistrationFailure, options?: ErrorOptions) {
    super(`The cortex was not registered (${JSON.stringify(failure)})`, options);
    this.name = 'RegistrationError';
    this.failure = failure;
  }
}

/** The words a failed registration is said in (i18n/areas/scan.ts). */
interface RegistrationCopy {
  registrationFailed: (cause: string) => string;
  registrationCancelled: string;
  registration: {
    exit: (tool: string, status: number, side: string) => string;
    memory: (tool: string, side: string) => string;
    download: (file: string) => string;
    chunk: string;
    licence: string;
    worker: (side: string) => string;
    scanWorker: string;
    fit: string;
    unexpected: string;
  };
  dialog: { side: Record<Side, string> };
}

/** A failed registration's reason in the reader's language. */
export function registrationReason(copy: RegistrationCopy, failure: RegistrationFailure): string {
  const { registration: said, dialog } = copy;
  switch (failure.cause) {
    case 'cancelled':
      return copy.registrationCancelled;
    case 'exit':
      return copy.registrationFailed(
        said.exit(failure.tool, failure.status, dialog.side[failure.side]),
      );
    case 'memory':
      return copy.registrationFailed(said.memory(failure.tool, dialog.side[failure.side]));
    case 'download':
      return copy.registrationFailed(said.download(failure.file));
    case 'worker':
      return copy.registrationFailed(
        failure.side ? said.worker(dialog.side[failure.side]) : said.scanWorker,
      );
    default:
      return copy.registrationFailed(said[failure.cause]);
  }
}
