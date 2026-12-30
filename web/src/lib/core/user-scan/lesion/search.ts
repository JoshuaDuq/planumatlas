// The scan worker's side of outlining a lesion: SynthStroke's suggestion, the reader's mask, and the
// scan filled once an outline is accepted.
import { networkWorker } from '../network-worker.ts';
import type { ConformedScan, OutlinedLesion } from '../scan.ts';
import { filledScan, midPlane, mirroredShare, MOST_MIRRORED } from './fill.ts';
import { maskProblem } from './mask-file.ts';
import { networkInput, suggestedOutline } from './outline.ts';
import type { SearchEnd } from './review.ts';
import type { SearchRefusal } from './synthstroke.ts';
import type { SearchInput } from './worker.ts';

/** SynthStroke's worker, started as the scan is read so its model comes down meanwhile. */
export const searchWorker = () =>
  networkWorker<SearchInput, Float32Array | SearchRefusal>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    'SynthStroke',
  );

export type SearchWorker = Pick<ReturnType<typeof searchWorker>, 'run'>;

/** The outline SynthStroke suggests on the scan, or how the search ended without one. */
export async function suggestLesion(
  { t1, codes }: ConformedScan,
  worker: SearchWorker | null,
): Promise<Uint8Array<ArrayBuffer> | Exclude<SearchEnd, 'found'>> {
  if (!worker) return 'no-webgpu';
  const { values, corner } = networkInput(t1, codes);
  const probability = await worker.run({ values });
  if (typeof probability === 'string') return probability;
  const outline = suggestedOutline(probability, corner, codes);
  if (!outline) return 'none';
  return maskProblem(outline, codes) ? 'extent' : outline;
}

/** The scan prepared to be built around the accepted `outline`. */
export function outlinedLesion(conformed: ConformedScan, outline: Uint8Array): OutlinedLesion {
  const { t1, codes } = conformed;
  const plane = midPlane(codes, outline);
  if (!plane) throw new Error('No plane between the hemispheres can be fitted beside the lesion');
  const mirrored = mirroredShare(outline, plane);
  return {
    conformed,
    outline,
    plane,
    mirrored,
    filled: mirrored <= MOST_MIRRORED ? filledScan(t1, outline, plane) : null,
  };
}
