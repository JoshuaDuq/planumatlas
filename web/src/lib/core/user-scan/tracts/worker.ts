import { failed, type FolderReply } from '../add-folder.ts';
import { buildTracts, type TractInput } from './build.ts';

export type TractReply = FolderReply<{ files: [string, ArrayBuffer][] }>;

interface WorkerScope {
  onmessage: ((event: MessageEvent<TractInput>) => void) | null;
  postMessage(message: TractReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = ({ data }) => {
  buildTracts(data, (share) => scope.postMessage({ kind: 'progress', share }, [])).then(
    (files) => scope.postMessage({ kind: 'built', files: [...files] }, [...files.values()]),
    (error: unknown) => scope.postMessage(failed(error), []),
  );
};
