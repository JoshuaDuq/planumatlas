import { pathOf } from '../path-of.ts';

export { TRACTSEG_BUNDLES } from './bundles.ts';

const TRACK = /(?:^|\/)TOM_trackings\/([^/.][^/]*)\.(tck|trk)$/;
const MASK = /(?:^|\/)bundle_segmentations\/[^/.][^/]*\.nii(?:\.gz)?$/;

/** A TractSeg output folder's files: every bundle mask, and each tracking by TractSeg's bundle name. */
export interface TractFolder {
  masks: File[];
  tracks: Map<string, File>;
}

/**
 * The TractSeg output among `files` (github.com/MIC-DKFZ/TractSeg: `bundle_segmentations` and
 * `TOM_trackings`), or null where they hold no tracking. The file manager's hidden files are skipped.
 */
export function tractFolder(files: readonly File[]): TractFolder | null {
  const tracks = new Map<string, File>();
  const masks: File[] = [];
  for (const file of files) {
    const path = pathOf(file);
    const track = TRACK.exec(path);
    // A bundle tracked in both formats is read from its .tck, TractSeg's default format.
    if (track && (track[2] === 'tck' || !tracks.has(track[1]!))) tracks.set(track[1]!, file);
    else if (MASK.test(path)) masks.push(file);
  }
  return tracks.size ? { masks, tracks } : null;
}
