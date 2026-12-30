// What passes between the scan worker and the page as a lesion is outlined: its outline, how the
// search for one ended, and what the reader answers.
import type { Grid } from '../conform.ts';
import type { Dims } from '../mesh.ts';
import type { MaskProblem } from './mask-file.ts';
import type { SearchRefusal } from './synthstroke.ts';

/**
 * How the search ended: with an outline, with none, with one that covers too much of the brain to
 * use, or why it did not run.
 */
export type SearchEnd = 'found' | 'none' | 'extent' | SearchRefusal;

/** Where an accepted outline comes from: SynthStroke's suggestion, or the reader's mask `file`. */
export type LesionOrigin = { from: 'suggestion' } | { from: 'file'; file: string };

/** An outline the reader accepted: 1 in the lesion, on the scan's conformed grid. */
export type AcceptedLesion = LesionOrigin & { outline: Uint8Array<ArrayBuffer> };

/** What is asked of the lesion as a scan is read: to search for one, or to use one accepted before. */
export type LesionRequest = 'search' | AcceptedLesion | null;

/** An outline for the reader to check. The scan waits for the answer. */
export interface LesionReview {
  /** The scan's bytes on the conformed grid. */
  t1: Uint8Array;
  /** The grid's voxels to scanner RAS, mm. */
  voxelToWorld: readonly (readonly number[])[];
  /** The scan's own file grid, which a saved outline is written on. */
  scan: Grid;
  /** The middle of the labelled brain, a conformed voxel. */
  centre: Dims;
  search: SearchEnd;
  /** The suggestion, or the mask file's that replaced it; null where there is neither. */
  lesion: AcceptedLesion | null;
  /** The mask file last given, where it cannot be used. */
  refused: { file: string; problem: MaskProblem } | null;
}

/** Use the outline shown, go on without a lesion, run a failed search again, or read this mask file. */
export type LesionAnswer = 'use' | 'ignore' | 'search' | File;
