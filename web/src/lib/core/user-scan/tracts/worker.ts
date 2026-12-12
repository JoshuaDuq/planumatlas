import { ScanError, type ScanFailure } from '../scan-failure.ts';
import { buildTracts, type TractInput } from './build.ts';

export type TractReply =
  | { kind: 'progress'; share: number }
  | { kind: 'built'; files: [string, ArrayBuffer][] }
  | { kind: 'error'; error: string; scan?: ScanFailure; file?: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<TractInput>) => void) | null;
  postMessage(message: TractReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = ({ data }) => {
  buildTracts(data, (share) => scope.postMessage({ kind: 'progress', share }, [])).then(
    (files) => scope.postMessage({ kind: 'built', files: [...files] }, [...files.values()]),
    (error: unknown) =>
      scope.postMessage(
        {
          kind: 'error',
          error: error instanceof Error ? error.message : String(error),
          ...(error instanceof ScanError && { scan: error.code, file: error.file }),
        },
        [],
      ),
  );
};
