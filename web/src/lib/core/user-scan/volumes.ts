// FreeSurfer 8.2's global brain volumes (mri_brainvol_stats: utils/cma.cpp ComputeBrainVolumeStats2,
// KeepCSF=1), each cortical region's grey-matter volume (mris_anatomical_stats -no-th3) and the
// estimated intracranial volume (utils/mri.cpp MRIestimateTIV), from labels on the conformed 1 mm grid,
// the white and pial surfaces and the thickness.
import type { HemisphereSurfaces, TopoFitSurfaces } from './topofit/surfaces.ts';

/** The measures, by aseg.stats' names (asegstats2table's for the intracranial volume), in its order. */
export const BRAIN_VOLUMES = [
  'BrainSegVol',
  'BrainSegVolNotVent',
  'lhCortexVol',
  'rhCortexVol',
  'CortexVol',
  'lhCerebralWhiteMatterVol',
  'rhCerebralWhiteMatterVol',
  'CerebralWhiteMatterVol',
  'SubCortGrayVol',
  'TotalGrayVol',
  'SupraTentorialVol',
  'EstimatedTotalIntraCranialVol',
] as const;

export type BrainVolume = (typeof BRAIN_VOLUMES)[number];

/**
 * The measures a scan segmented and fitted in the browser gives: those within 5% of FreeSurfer's on
 * each of three test heads (docs/features/your-scan.md › Volumes). BrainSegVol and SupraTentorialVol
 * fell 20–25% short, since MindSnap labels almost none of the CSF outside the brain that FreeSurfer
 * 8.2 counts; SubCortGrayVol 4–11%.
 */
export const SCAN_VOLUMES: readonly BrainVolume[] = [
  'BrainSegVolNotVent',
  'lhCortexVol',
  'rhCortexVol',
  'CortexVol',
  'lhCerebralWhiteMatterVol',
  'rhCerebralWhiteMatterVol',
  'CerebralWhiteMatterVol',
  'TotalGrayVol',
];

/**
 * The measures an archive of a subject folder gives (export.ts), equal to the folder's: its labels hold
 * only the codes the anatomy draws (subject.ts `subjectCodes`), without the hypointensities and vessels
 * that BrainSegVolNotVent and the cerebral white matter count, and it holds no talairach.xfm.
 */
export const SUBJECT_ARCHIVE_VOLUMES: readonly BrainVolume[] = [
  'lhCortexVol',
  'rhCortexVol',
  'CortexVol',
  'TotalGrayVol',
];

// FreeSurfer's ASegStatsLUT.txt, without Brain-Stem (16) and Optic-Chiasm (85).
const BRAIN = [
  2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14, 15, 17, 18, 24, 26, 28, 30, 31, 41, 42, 43, 44, 46, 47, 49,
  50, 51, 52, 53, 54, 58, 60, 62, 63, 72, 77, 78, 79, 80, 81, 82, 251, 252, 253, 254, 255,
];
const VENTRICLES_CHOROID = [4, 5, 31, 43, 44, 63];
// The 3rd, 4th and 5th ventricles, and CSF (KeepCSF=1).
const OTHER_CSF = [14, 15, 24, 72];
const CEREBELLUM = [7, 8, 46, 47];
const CEREBELLAR_CORTEX = [8, 47];
// IsSubCorticalGray without the substantia nigra (27, 59), which is not in the LUT and so never counted.
const SUBCORTICAL_GREY = [10, 11, 12, 13, 17, 18, 26, 28, 49, 50, 51, 52, 53, 54, 58, 60];
const LEFT_WHITE = [2, 78];
const RIGHT_WHITE = [41, 79];
const HYPOINTENSITIES = 77;
const CALLOSUM = [251, 252, 253, 254, 255];

/** aparc+aseg's code as aseg's: a Desikan-Killiany parcel is cerebral cortex. */
const asAseg = (code: number) =>
  code >= 1000 && code < 2000 ? 3 : code >= 2000 && code < 3000 ? 42 : code;

/** The volume a closed surface wound outward holds, mm³ (MRISvolumeInSurf, on a conformed grid). */
export function volumeInSurface(positions: Float32Array, faces: Uint32Array): number {
  let total = 0;
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]! * 3, faces[f + 1]! * 3, faces[f + 2]! * 3];
    const u = [0, 1, 2].map((k) => positions[b + k]! - positions[a + k]!);
    const v = [0, 1, 2].map((k) => positions[c + k]! - positions[a + k]!);
    const centre = [0, 1, 2].map((k) => positions[a + k]! + positions[b + k]! + positions[c + k]!);
    total +=
      centre[0]! * (u[1]! * v[2]! - u[2]! * v[1]!) +
      centre[1]! * (u[2]! * v[0]! - u[0]! * v[2]!) +
      centre[2]! * (u[0]! * v[1]! - u[1]! * v[0]!);
  }
  // The centre is three times the centroid, and the cross product twice the area.
  return total / 18;
}

/** The volume between a hemisphere's white and pial surfaces, mm³ (lhCortexVol). */
export const cortexVolume = ({ white, pial, faces }: HemisphereSurfaces): number =>
  volumeInSurface(pial, faces) - volumeInSurface(white, faces);

/**
 * Each vertex's share of the grey matter, mm³, as mris_anatomical_stats -no-th3 gives a region's
 * GrayVol: a triangle holds its corners' mean thickness times its area, averaged over the white and
 * pial surfaces, and a third of it goes to each corner. A region's GrayVol is its vertices' sum.
 */
export function vertexGrayVolume(
  { white, pial, faces }: HemisphereSurfaces,
  thickness: Float32Array,
): Float64Array {
  const shares = new Float64Array(thickness.length);
  const area = (positions: Float32Array, a: number, b: number, c: number) => {
    const u = [0, 1, 2].map((k) => positions[b * 3 + k]! - positions[a * 3 + k]!);
    const v = [0, 1, 2].map((k) => positions[c * 3 + k]! - positions[a * 3 + k]!);
    return (
      Math.hypot(
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ) / 2
    );
  };
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
    const mean = (thickness[a]! + thickness[b]! + thickness[c]!) / 3;
    const share = (mean * (area(white, a, b, c) + area(pial, a, b, c))) / 2 / 3;
    shares[a] += share;
    shares[b] += share;
    shares[c] += share;
  }
  return shares;
}

/**
 * The 3 × 4 affine of an MNI transform file (recon-all's mri/transforms/talairach.xfm), from scanner
 * RAS to MNI305, mm.
 */
export function readTalairach(text: string): number[][] {
  const values = (text.split('Linear_Transform =')[1] ?? '')
    .split(';')[0]!
    .trim()
    .split(/\s+/)
    .map(Number);
  if (values.length !== 12 || !values.every(Number.isFinite))
    throw new Error('talairach.xfm holds no linear transform');
  return [values.slice(0, 4), values.slice(4, 8), values.slice(8, 12)];
}

/** FreeSurfer's eTIV, mm³: 1948.106 cm³ over the determinant of the affine to MNI305. */
export function estimatedTiv(talairach: readonly (readonly number[])[]): number {
  const [[a, b, c], [d, e, f], [g, h, i]] = talairach as number[][];
  const det = a! * (e! * i! - f! * h!) - b! * (d! * i! - f! * g!) + c! * (d! * h! - e! * g!);
  return 1948.106e3 / det;
}

/**
 * MNI305 x of a voxel as a row over its indices and 1: talairach.xfm after the grid's voxel-to-scanner
 * matrix. FreeSurfer sides the white-matter hypointensities by it.
 */
export function mniX(
  talairach: readonly (readonly number[])[],
  voxelToWorld: readonly (readonly number[])[],
): number[] {
  const row = talairach[0]!;
  return [0, 1, 2, 3].map(
    (c) =>
      [0, 1, 2].reduce((sum, r) => sum + row[r]! * voxelToWorld[r]![c]!, 0) +
      (c === 3 ? row[3]! : 0),
  );
}

/**
 * The global measures of aseg.stats' header from labels on a 1 mm grid (aseg's codes, or
 * aparc+aseg's), the white and pial surfaces where there are some, and MNI305 x (`mniX`) where there
 * is a talairach.xfm. The two sides of the cerebral white matter are left out where hypointensities
 * are labelled and no transform sides them; surface measures where there are no surfaces.
 */
export function brainVolumes(
  labels: ArrayLike<number>,
  dims: readonly [number, number, number],
  surfaces: TopoFitSurfaces | null,
  toMniX: readonly number[] | null,
): Partial<Record<BrainVolume, number>> {
  const counts = new Float64Array(256);
  // Hypointensities left and right of MNI305's midline.
  const sided = [0, 0];
  const [nx, ny] = dims;
  for (let voxel = 0; voxel < labels.length; voxel++) {
    const code = asAseg(labels[voxel]!);
    if (code < counts.length) counts[code]++;
    if (code !== HYPOINTENSITIES || !toMniX) continue;
    const i = voxel % nx,
      j = Math.floor(voxel / nx) % ny,
      k = Math.floor(voxel / (nx * ny));
    sided[toMniX[0]! * i + toMniX[1]! * j + toMniX[2]! * k + toMniX[3]! <= 0 ? 0 : 1]++;
  }
  const sum = (codes: readonly number[]) => codes.reduce((total, code) => total + counts[code]!, 0);
  const brain = sum(BRAIN);
  const callosum = sum(CALLOSUM);
  const subcortical = sum(SUBCORTICAL_GREY);
  const volumes: Partial<Record<BrainVolume, number>> = {
    BrainSegVol: brain,
    BrainSegVolNotVent: brain - sum(VENTRICLES_CHOROID) - sum(OTHER_CSF),
    ...((toMniX || !counts[HYPOINTENSITIES]) && {
      lhCerebralWhiteMatterVol: sum(LEFT_WHITE) + sided[0]! + callosum / 2,
      rhCerebralWhiteMatterVol: sum(RIGHT_WHITE) + sided[1]! + callosum / 2,
    }),
    CerebralWhiteMatterVol: sum([...LEFT_WHITE, ...RIGHT_WHITE, HYPOINTENSITIES, ...CALLOSUM]),
    SubCortGrayVol: subcortical,
    SupraTentorialVol: brain - sum(CEREBELLUM),
  };
  if (!surfaces) return volumes;
  const lh = cortexVolume(surfaces.lh);
  const rh = cortexVolume(surfaces.rh);
  return {
    ...volumes,
    lhCortexVol: lh,
    rhCortexVol: rh,
    CortexVol: lh + rh,
    TotalGrayVol: subcortical + lh + rh + sum(CEREBELLAR_CORTEX),
  };
}

/** The measures of `given` that a scan's labels, and its surfaces where it was fitted, give. */
export function scanVolumes(
  labels: Uint16Array,
  dims: readonly [number, number, number],
  surfaces: TopoFitSurfaces | null,
  given: readonly BrainVolume[] = SCAN_VOLUMES,
): Partial<Record<BrainVolume, number>> {
  const all = brainVolumes(labels, dims, surfaces, null);
  return Object.fromEntries(
    given.flatMap((measure) => (measure in all ? [[measure, all[measure]]] : [])),
  );
}
