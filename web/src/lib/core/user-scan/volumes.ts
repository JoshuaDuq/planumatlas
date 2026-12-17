// FreeSurfer 8.2's global brain volumes (mri_brainvol_stats: utils/cma.cpp ComputeBrainVolumeStats2,
// KeepCSF=1), its structure volumes corrected for partial volume (mri_segstats --pv), each cortical
// region's grey-matter volume (mris_anatomical_stats -no-th3) and the estimated intracranial volume
// (utils/mri.cpp MRIestimateTIV), from labels on the conformed 1 mm grid, the white and pial surfaces
// and the thickness.
import type { Region } from '../../types/index.ts';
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
  const volume = 1948.106e3 / det;
  if (!Number.isFinite(volume) || volume <= 0)
    throw new Error('talairach.xfm does not give a finite positive intracranial volume');
  return volume;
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

// MRIcomputeLabelNbhd's half-widths: the neighbours a border voxel may share with, and the cube over
// which each code's mean is taken.
const NEAR = 1;
const MEANS = 7;
const SIDE = 2 * MEANS + 1;

/**
 * Each of `codes`' volumes corrected for partial volume, mm³, as FreeSurfer 8.2's mri_segstats --pv
 * gives aseg.stats' Volume_mm3 (utils/mri.cpp MRIvoxelsInLabelWithPartialVolumeEffects on the border of
 * utils/mri2.cpp MRIsegBorder), from labels on a 1 mm grid (aseg's codes, or aparc+aseg's) and the
 * intensities FreeSurfer reads there (norm.mgz). A voxel whose six face neighbours share its code
 * counts whole. A voxel on a border takes each code's mean over the 15³ voxels around it, edges
 * repeated. Of the other codes among its 26 neighbours, the one with most voxels in that cube whose
 * mean lies across the voxel's intensity from its own code's shares the voxel: the intensity's place
 * between the two means is its own code's share, and the rest the other's. With no such code, the
 * voxel counts whole for its own. Single precision, each volume summed in FreeSurfer's voxel order
 * (x outermost, z innermost), as FreeSurfer computes it.
 */
export function partialVolumes(
  labels: ArrayLike<number>,
  intensities: ArrayLike<number>,
  [nx, ny, nz]: readonly [number, number, number],
  codes: readonly number[],
): Map<number, number> {
  const count = nx * ny * nz;
  if (labels.length !== count || intensities.length !== count)
    throw new Error('The labels and intensities do not fill the grid');
  // Each code is held by its rank among the codes present, so a stray large code allocates nothing.
  const present = new Set<number>();
  for (let v = 0, last = NaN; v < count; v++) {
    const code = asAseg(labels[v]!);
    if (code === last) continue;
    if (!Number.isInteger(code) || code < 0) throw new Error(`${labels[v]} is no label code`);
    present.add(code);
    last = code;
  }
  const rank = new Map([...present].sort((a, b) => a - b).map((code, r) => [code, r]));
  const seg = new Int32Array(count);
  for (let v = 0, last = NaN, r = -1; v < count; v++) {
    const code = asAseg(labels[v]!);
    if (code !== last) r = rank.get((last = code))!;
    seg[v] = r;
  }
  // MRIgetVoxVal's single precision.
  const values = Float32Array.from(intensities);
  const wanted = new Uint8Array(rank.size);
  for (const code of codes) if (rank.has(code)) wanted[rank.get(code)!] = 1;
  const volumes = new Float32Array(rank.size);
  const near = new Int32Array(rank.size);
  const inCube = new Int32Array(rank.size);
  const sums = new Float32Array(rank.size);
  const touched: number[] = [];
  const plane = nx * ny;
  const clamp = (i: number, n: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  const steps = [
    [-1, 0, 0],
    [1, 0, 0],
    [0, -1, 0],
    [0, 1, 0],
    [0, 0, -1],
    [0, 0, 1],
  ] as const;
  // Only the box around the codes asked for, widened by a voxel, can add to their volumes.
  const low = [nx, ny, nz];
  const high = [-1, -1, -1];
  for (let z = 0, v = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, v++) {
        if (!wanted[seg[v]!]) continue;
        [x, y, z].forEach((at, axis) => {
          low[axis] = Math.min(low[axis]!, at);
          high[axis] = Math.max(high[axis]!, at);
        });
      }
  const [x0, y0, z0] = low.map((at) => Math.max(at - 1, 0)) as [number, number, number];
  const [x1, y1, z1] = high.map((at, axis) => Math.min(at + 1, [nx, ny, nz][axis]! - 1));
  const faces: number[] = [];
  const candidates: number[] = [];
  const rows = new Int32Array(SIDE);
  const slices = new Int32Array(SIDE);
  for (let x = x0; x <= x1!; x++)
    for (let y = y0; y <= y1!; y++)
      for (let z = z0; z <= z1!; z++) {
        const v = x + nx * y + plane * z;
        const own = seg[v]!;
        faces.length = 0;
        let asked = wanted[own] === 1;
        for (const [dx, dy, dz] of steps) {
          const [xi, yi, zi] = [x + dx, y + dy, z + dz];
          if (xi < 0 || yi < 0 || zi < 0 || xi >= nx || yi >= ny || zi >= nz) continue;
          const code = seg[xi + nx * yi + plane * zi]!;
          if (code === own || faces.includes(code)) continue;
          faces.push(code);
          if (wanted[code]) asked = true;
        }
        if (!faces.length) {
          if (asked) volumes[own]! += 1;
          continue;
        }
        if (!asked) continue;
        candidates.length = 0;
        for (let dx = -NEAR; dx <= NEAR; dx++)
          for (let dy = -NEAR; dy <= NEAR; dy++)
            for (let dz = -NEAR; dz <= NEAR; dz++) {
              const code =
                seg[clamp(x + dx, nx) + nx * clamp(y + dy, ny) + plane * clamp(z + dz, nz)]!;
              if (code !== own && !near[code]++) candidates.push(code);
            }
        for (let d = 0; d < SIDE; d++) {
          rows[d] = nx * clamp(y + d - MEANS, ny);
          slices[d] = plane * clamp(z + d - MEANS, nz);
        }
        for (let dx = -MEANS; dx <= MEANS; dx++) {
          const xi = clamp(x + dx, nx);
          for (let dy = 0; dy < SIDE; dy++) {
            const row = xi + rows[dy]!;
            for (let dz = 0; dz < SIDE; dz++) {
              const at = row + slices[dz]!;
              const code = seg[at]!;
              if (!inCube[code]++) touched.push(code);
              sums[code]! += values[at]!;
            }
          }
        }
        const mean = (code: number) => Math.fround(sums[code]! / inCube[code]!);
        const value = values[v]!;
        const ownMean = mean(own);
        // The lowest code wins a tie, as FreeSurfer reads the codes upward; ranks keep their order.
        candidates.sort((a, b) => a - b);
        let shared = -1;
        let most = 0;
        for (const code of candidates) {
          const across =
            Math.fround(Math.fround(mean(code) - value) * Math.fround(ownMean - value)) < 0;
          if (inCube[code]! > most && across) {
            most = inCube[code]!;
            shared = code;
          }
        }
        // The share of the voxel its own code holds; negative where FreeSurfer gives it to neither.
        let share = 1;
        if (shared >= 0) {
          const other = mean(shared);
          share = Math.min(
            Math.fround(Math.fround(value - other) / Math.fround(ownMean - other)),
            1,
          );
        }
        if (wanted[own] && share >= 0) volumes[own]! += share;
        if (shared >= 0 && wanted[shared] && faces.includes(shared) && share >= 0)
          volumes[shared]! += Math.fround(1 - share);
        for (const code of candidates) near[code] = 0;
        for (const code of touched) {
          inCube[code] = 0;
          sums[code] = 0;
        }
        touched.length = 0;
      }
  return new Map(codes.map((code) => [code, rank.has(code) ? volumes[rank.get(code)!]! : 0]));
}

/**
 * A single-precision volume at the tenth of a mm³ aseg.stats prints (`%10.1f`): C rounds the value's
 * exact decimal expansion half to even, where JavaScript's own formatting rounds half up.
 */
export function printedTenths(volume: number): number {
  // Exact: a float32's 24 bits times 10 fit a double's 53.
  const tenths = Math.fround(volume) * 10;
  const below = Math.floor(tenths);
  const rest = tenths - below;
  return (rest > 0.5 || (rest === 0.5 && below % 2 !== 0) ? below + 1 : below) / 10;
}

/**
 * Each aseg structure's volume as aseg.stats prints it (`partialVolumes`, `printedTenths`), by region
 * id, from recon-all's aseg.mgz and norm.mgz on the conformed grid.
 */
export function structureVolumes(
  aseg: ArrayLike<number>,
  norm: ArrayLike<number>,
  dims: readonly [number, number, number],
  structures: readonly Pick<Region, 'id' | 'source_label_id'>[],
): Record<string, number> {
  const codes = structures.map(({ source_label_id }) => source_label_id!);
  const volumes = partialVolumes(aseg, norm, dims, codes);
  return Object.fromEntries(
    structures.map(({ id, source_label_id }) => [
      id,
      printedTenths(volumes.get(source_label_id!)!),
    ]),
  );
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
