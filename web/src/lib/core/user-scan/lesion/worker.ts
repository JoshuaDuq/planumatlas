// SynthStroke's own worker, started by the scan worker as a scan to be searched is read (search.ts).
// onnxruntime-web 1.31.1 blocks the thread at a session made after one that failed, so TopoFit and
// CerebNet run on workers of their own.
import { serveNetwork } from '../network-worker.ts';
import { lesionProbability, loadSynthStroke, type SearchRefusal } from './synthstroke.ts';

export interface SearchInput {
  values: Float32Array<ArrayBuffer>;
}

void loadSynthStroke().catch(() => {});

serveNetwork<SearchInput, Float32Array | SearchRefusal>(
  ({ values }) => lesionProbability(values),
  (probability) => (typeof probability === 'string' ? [] : [probability.buffer]),
);
