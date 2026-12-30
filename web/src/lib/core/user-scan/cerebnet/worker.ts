// CerebNet's own worker, started by the scan worker as the scan is read (scan.ts `lobuleWorker`).
// onnxruntime-web 1.31.1 blocks the thread at a session made after one that failed, before any
// WebGPU call, so the lobules never run where TopoFit failed.
import type { Grid } from '../conform.ts';
import { serveNetwork } from '../network-worker.ts';
import { loadCerebNet, scanLobules, type LobuleRefusal } from './lobules.ts';

export interface LobuleInput {
  t1: Uint8Array;
  codes: Uint16Array;
  scan: Grid;
  labels: Pick<Grid, 'voxelToWorld'>;
}

// The models come down while the scan is segmented; the run fetches them again if this fails.
void loadCerebNet().catch(() => {});

serveNetwork<LobuleInput, Uint16Array | LobuleRefusal>(
  ({ t1, codes, scan, labels }) => scanLobules(t1, codes, scan, labels),
  (lobules) => (typeof lobules === 'string' ? [] : [lobules.buffer]),
);
