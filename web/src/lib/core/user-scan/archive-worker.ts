import { scanExport } from './export.ts';
import type { ArchiveJob, ArchiveReply } from './write-archive.ts';

interface WorkerScope {
  onmessage: ((event: MessageEvent<ArchiveJob>) => void) | null;
  onmessageerror: (() => void) | null;
  postMessage(message: ArchiveReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;
const fail = (error: string) => scope.postMessage({ kind: 'error', error }, []);

// Files the browser had no memory to copy here.
scope.onmessageerror = () => fail('The scan’s files could not be read');
scope.onmessage = ({ data: { files, at, lock } }) => {
  void navigator.locks.request(lock, () => {
    scope.postMessage({ kind: 'held' }, []);
    scanExport(files, at).then(
      (archive) =>
        scope.postMessage({ kind: 'written', archive }, [archive.bytes.buffer as ArrayBuffer]),
      (error: unknown) => fail(error instanceof Error ? error.message : String(error)),
    );
    return new Promise<never>(() => {});
  });
};
