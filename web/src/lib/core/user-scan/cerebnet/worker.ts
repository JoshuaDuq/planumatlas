// CerebNet's own worker, started by the scan worker as the scan is read (scan.ts `lobuleWorker`).
// onnxruntime-web 1.31.1 blocks the thread at a session made after one that failed, before any
// WebGPU call, so the lobules never run where TopoFit failed.
import type { Grid } from '../conform.ts';
import { loadCerebNet, scanLobules, type LobuleRefusal } from './lobules.ts';

/** Label the lobules; a ping is answered at once while they run. */
export type LobuleJob =
  | {
      kind: 'label';
      t1: Uint8Array;
      codes: Uint16Array;
      scan: Grid;
      labels: Pick<Grid, 'voxelToWorld'>;
    }
  | { kind: 'ping' };

export type LobuleReply =
  | { kind: 'pong' }
  | { kind: 'lobules'; lobules: Uint16Array<ArrayBuffer> | LobuleRefusal }
  | { kind: 'error'; error: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<LobuleJob>) => void) | null;
  postMessage(message: LobuleReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

// The models come down while the scan is segmented; the run fetches them again if this fails.
void loadCerebNet().catch(() => {});

scope.onmessage = async ({ data: job }) => {
  if (job.kind === 'ping') return scope.postMessage({ kind: 'pong' }, []);
  try {
    const lobules = (await scanLobules(job.t1, job.codes, job.scan, job.labels)) as
      Uint16Array<ArrayBuffer> | LobuleRefusal;
    scope.postMessage(
      { kind: 'lobules', lobules },
      typeof lobules === 'string' ? [] : [lobules.buffer],
    );
  } catch (error) {
    scope.postMessage(
      { kind: 'error', error: error instanceof Error ? error.message : String(error) },
      [],
    );
  }
};
