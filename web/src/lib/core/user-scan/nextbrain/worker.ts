import { failed, type FolderReply } from '../add-folder.ts';
import { buildNextbrain, type NextbrainInput } from './build.ts';
import type { NextbrainLevel } from './level.ts';

export type NextbrainReply = FolderReply<{ level: NextbrainLevel }>;

interface WorkerScope {
  onmessage: ((event: MessageEvent<NextbrainInput>) => void) | null;
  postMessage(message: NextbrainReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = ({ data }) => {
  buildNextbrain(data, (share) => scope.postMessage({ kind: 'progress', share }, [])).then(
    (level) => scope.postMessage({ kind: 'built', level }, [level.glb, level.volume]),
    (error: unknown) => scope.postMessage(failed(error), []),
  );
};
