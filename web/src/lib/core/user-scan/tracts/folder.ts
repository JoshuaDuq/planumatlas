import { ScanError } from '../scan-error.ts';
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
  const roots = new Set<string>();
  const paths = new Set<string>();
  let duplicate = false;
  for (const file of files) {
    const path = pathOf(file).replaceAll('\\', '/');
    const track = TRACK.exec(path);
    const matched = track ?? MASK.exec(path);
    if (!matched) continue;
    // Keep the common parent of TOM_trackings and bundle_segmentations, even in a ZIP.
    roots.add(path.slice(0, matched.index));
    if (paths.has(path)) duplicate = true;
    paths.add(path);
    // A bundle tracked in both formats is read from its .tck, TractSeg's default format.
    if (track && (track[2] === 'tck' || !tracks.has(track[1]!))) tracks.set(track[1]!, file);
    else if (!track) masks.push(file);
  }
  if (!tracks.size) return null;
  if (roots.size !== 1 || duplicate) throw new ScanError('tractAmbiguous');
  return { masks, tracks };
}
