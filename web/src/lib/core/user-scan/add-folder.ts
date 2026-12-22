// What adding a folder to the open scan shares, whatever the folder holds (tracts/open.ts,
// nextbrain/open.ts): the scan it is added to, and the worker that reads it.
import { localFiles, stagedFiles } from '../assets/local-anatomy.ts';
import { ScanError, workerUnloaded, type ScanFailure } from './scan-error.ts';

/** What a folder's worker answers: its progress, what it built, or why it failed. */
export type FolderReply<Built extends object> =
  | { kind: 'progress'; share: number }
  | ({ kind: 'built' } & Built)
  | { kind: 'error'; error: string; scan?: ScanFailure; file?: string };

/** Two files of a scan hold the same bytes. */
function sameBytes(a: ArrayBuffer | undefined, b: ArrayBuffer): boolean {
  if (!a || a.byteLength !== b.byteLength) return false;
  if (a === b) return true;
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)];
  return x.every((byte, index) => byte === y[index]);
}

/**
 * Where the scan's grid lies on the scanner, which the folder is placed in. With its T1 it names
 * the scan: a later build crops the labels again to hold its lobules (files.ts), so the labels'
 * file and their record change while the scan does not.
 */
const placement = (volumes: ArrayBuffer | undefined) =>
  volumes &&
  JSON.stringify(
    (JSON.parse(new TextDecoder().decode(volumes)) as { grid_to_scanner_ras_mm: unknown })
      .grid_to_scanner_ras_mm,
  );

/**
 * The open scan's grid and labels, for a folder to be placed on, and `now`: that scan's latest files
 * once the folder is read, or null where another scan took its place. `missing` says no scan is open.
 */
export function openScan(missing: ScanFailure) {
  const scan = stagedFiles() ?? localFiles();
  const volumes = scan?.get('volumes.json');
  const labels = scan?.get('aseg.volume');
  const t1 = scan?.get('mri.volume');
  if (!volumes || !labels || !t1) throw new ScanError(missing);
  const placed = placement(volumes);
  return {
    volumes,
    labels,
    now() {
      const files = stagedFiles() ?? localFiles();
      return files &&
        sameBytes(files.get('mri.volume'), t1) &&
        placement(files.get('volumes.json')) === placed
        ? files
        : null;
    },
  };
}

/** What `worker` builds from `input`, or null once `signal` aborts. The worker ends either way. */
export async function builtBy<Built extends object>(
  worker: Worker,
  input: object,
  transfer: Transferable[],
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<Built | null> {
  try {
    return await new Promise<Built | null>((resolve, reject) => {
      signal.addEventListener('abort', () => resolve(null), { once: true });
      worker.onerror = (event) =>
        reject(
          new ScanError(workerUnloaded(event) ? 'chunk' : 'worker', {
            cause: event.error ?? event.message,
          }),
        );
      worker.onmessageerror = () => reject(new ScanError('worker'));
      worker.onmessage = ({ data }: MessageEvent<FolderReply<Built>>) => {
        if (data.kind === 'progress') return onProgress(data.share);
        if (data.kind === 'built') return resolve(data);
        reject(data.scan ? new ScanError(data.scan, { file: data.file }) : new Error(data.error));
      };
      worker.postMessage(input, transfer);
    });
  } finally {
    worker.terminate();
  }
}

/** A failure as a folder's worker answers it. */
export const failed = (error: unknown): FolderReply<never> => ({
  kind: 'error',
  error: error instanceof Error ? error.message : String(error),
  ...(error instanceof ScanError && { scan: error.code, file: error.file }),
});
