// The scan's archive written in a worker: hashing and compressing its files would hold the page for seconds.
import type { scanExport } from './export.ts';
import { ScanError, workerUnloaded } from './scan-error.ts';

type Archive = Awaited<ReturnType<typeof scanExport>>;

/** The scan's files, which the worker is given copies of, and the date of the archive. */
export interface ArchiveJob {
  files: ReadonlyMap<string, ArrayBuffer>;
  at: Date;
  /** Held until the worker ends, however it ends: the page learns of the end as it is released. */
  lock: string;
}

export type ArchiveReply =
  /** The worker holds the job's lock: its release is the worker's end. */
  { kind: 'held' } | { kind: 'written'; archive: Archive } | { kind: 'error'; error: string };

/** `scanExport` of the scan's `files`, in a worker that ends with it. */
export function writeArchive(files: ArchiveJob['files'], at: Date): Promise<Archive> {
  const worker = new Worker(new URL('./archive-worker.ts', import.meta.url), { type: 'module' });
  const lock = `planum-archive-${crypto.randomUUID()}`;
  return new Promise<Archive>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ArchiveReply>) => {
      if (data.kind === 'written') return resolve(data.archive);
      if (data.kind === 'error') return reject(new Error(data.error));
      // The browser ends a worker that runs out of memory without an error event.
      void navigator.locks.request(lock, () => reject(new ScanError('worker')));
    };
    worker.onmessageerror = () => reject(new ScanError('worker'));
    worker.onerror = (event) =>
      reject(
        new ScanError(workerUnloaded(event) ? 'chunk' : 'worker', {
          cause: event.error ?? event.message,
        }),
      );
    worker.postMessage({ files, at, lock } satisfies ArchiveJob);
  }).finally(() => worker.terminate());
}
