import { pathOf } from '../path-of.ts';
import { ScanError } from '../scan-error.ts';

const SIDE = /(?:^|\/)seg\.(left|right)\.nii\.gz$/;
/** What the level is built from, by its path in the folder `mri_histo_atlas_segment_fireants` writes. */
const FILES = {
  left: 'seg.left.nii.gz',
  right: 'seg.right.nii.gz',
  lut: 'lut.txt',
  outlines: 'SuperSynth/segmentation.mgz',
} as const;

export type NextbrainFolder = Record<keyof typeof FILES, File>;

/**
 * The NextBrain output (FreeSurfer 8.2's fast version) among `files`, or null where neither
 * hemisphere's labels are there. One hemisphere, or a folder without the colour table or
 * SuperSynth's segmentation, is refused by the file it lacks.
 */
export function nextbrainFolder(files: readonly File[]): NextbrainFolder | null {
  const byPath = new Map<string, File>();
  const roots = new Set<string>();
  let duplicate = false;
  for (const file of files) {
    const path = pathOf(file).replaceAll('\\', '/');
    const side = SIDE.exec(path);
    if (side) {
      roots.add(path.slice(0, side.index + (side[0].startsWith('/') ? 1 : 0)));
      duplicate ||= byPath.has(path);
    }
    byPath.set(path, file);
  }
  if (!roots.size) return null;
  if (roots.size > 1 || duplicate) throw new ScanError('nextbrainAmbiguous');
  const [root] = roots;
  const given = (name: string) => {
    const file = byPath.get(root + name);
    if (!file) throw new ScanError('nextbrainFile', { file: name });
    return file;
  };
  return {
    left: given(FILES.left),
    right: given(FILES.right),
    lut: given(FILES.lut),
    outlines: given(FILES.outlines),
  };
}
