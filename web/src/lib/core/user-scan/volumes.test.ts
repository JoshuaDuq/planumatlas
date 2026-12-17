import { describe, expect, it } from 'vitest';
import { readRepoJson } from '../../../../test/repo.ts';
import type { HemisphereSurfaces } from './topofit/surfaces.ts';
import {
  brainVolumes,
  cortexVolume,
  estimatedTiv,
  mniX,
  partialVolumes,
  printedTenths,
  readTalairach,
  scanVolumes,
  vertexGrayVolume,
  volumeInSurface,
} from './volumes.ts';

// The unit cube's corners, and its twelve triangles wound outward.
const CORNERS = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
// Two triangles a side: below, above, in front, behind, left and right.
const FACES = Uint32Array.from(
  [
    [0, 2, 1, 0, 3, 2],
    [4, 5, 6, 4, 6, 7],
    [0, 1, 5, 0, 5, 4],
    [3, 7, 6, 3, 6, 2],
    [0, 4, 7, 0, 7, 3],
    [1, 2, 6, 1, 6, 5],
  ].flat(),
);
const cube = (side: number, corner = [0, 0, 0]) =>
  Float32Array.from(CORNERS.flatMap((point) => point.map((x, k) => corner[k]! + side * x)));
/** A hemisphere whose white surface is a cube of side `white`, inside a pial one of side `pial`. */
const nested = (white: number, pial: number): HemisphereSurfaces => ({
  white: cube(white, [-white / 2, -white / 2, -white / 2]),
  pial: cube(pial, [-pial / 2, -pial / 2, -pial / 2]),
  faces: FACES,
});

describe('the volume inside a surface', () => {
  it('is what a closed surface wound outward holds, wherever it lies, and negative wound inward', () => {
    expect(volumeInSurface(cube(2, [5, -3, 7]), FACES)).toBeCloseTo(8, 10);
    expect(volumeInSurface(cube(2, [5, -3, 7]), FACES.slice().reverse())).toBeCloseTo(-8, 10);
  });

  it('gives the cortex as the pial surface’s less the white one’s', () => {
    expect(cortexVolume(nested(2, 4))).toBeCloseTo(64 - 8, 10);
  });
});

describe('each vertex’s grey matter', () => {
  it('takes a third of each triangle’s mean thickness times its area on the two surfaces averaged', () => {
    // A right triangle of 0.5 mm² on the white surface and 2 mm² on the pial one; only its first
    // corner is measured, so the triangle's thickness is 1 mm.
    const triangle: HemisphereSurfaces = {
      white: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
      pial: Float32Array.of(0, 0, 1, 2, 0, 1, 0, 2, 1),
      faces: Uint32Array.of(0, 1, 2),
    };
    const shares = vertexGrayVolume(triangle, Float32Array.of(3, 0, 0));
    for (const share of shares) expect(share).toBeCloseTo((1 * (0.5 + 2)) / 2 / 3, 12);
  });

  it('sums over a closed surface to the thickness times the mean of the two areas', () => {
    const shares = vertexGrayVolume(nested(2, 4), new Float32Array(8).fill(1.5));
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo((1.5 * (24 + 96)) / 2, 10);
  });
});

describe('talairach.xfm', () => {
  const XFM = [
    'MNI Transform File',
    '% avi2talxfm',
    '',
    'Transform_Type = Linear;',
    'Linear_Transform = ',
    '1.1 0.0 0.0 -2.0',
    '0.0 1.1 0.0 3.0',
    '0.0 0.0 1.1 4.0;',
    '',
  ].join('\n');

  it('reads the affine to MNI305, and refuses a file without one', () => {
    expect(readTalairach(XFM)).toEqual([
      [1.1, 0, 0, -2],
      [0, 1.1, 0, 3],
      [0, 0, 1.1, 4],
    ]);
    expect(() => readTalairach('MNI Transform File\nTransform_Type = Linear;')).toThrow(
      'talairach.xfm holds no linear transform',
    );
    expect(() => readTalairach(XFM.replace('-2.0', ''))).toThrow();
  });

  it('gives FreeSurfer’s eTIV: 1948.106 cm³ over the determinant of its linear part', () => {
    expect(estimatedTiv(readTalairach(XFM))).toBeCloseTo(1_948_106 / 1.1 ** 3, 6);
  });

  it.each(['0', '-1.1', '1e-308', '1.7e308'])('refuses an invalid eTIV for x scale %s', (x) => {
    expect(() => estimatedTiv(readTalairach(XFM.replace('1.1', x)))).toThrow('talairach.xfm');
  });

  it('places a voxel of the conformed grid at its MNI305 x', () => {
    // FreeSurfer's conformed LIA grid: x = 128 − i in scanner millimetres.
    const conformed = [
      [-1, 0, 0, 128],
      [0, 0, 1, -128],
      [0, -1, 0, 128],
      [0, 0, 0, 1],
    ];
    const row = mniX(readTalairach(XFM), conformed);
    [-1.1, 0, 0, 1.1 * 128 - 2].forEach((value, k) => expect(row[k]).toBeCloseTo(value, 10));
  });
});

describe('the global volumes', () => {
  const DIMS = [10, 10, 10] as const;
  const labels = new Uint16Array(1000);
  let filled = 0;
  for (const [code, count] of [
    // Cerebral white matter and its non-hypointense lesions, each side.
    [2, 30],
    [78, 2],
    [41, 20],
    [79, 1],
    // Cerebral cortex, as aseg's codes and as aparc+aseg's parcels.
    [3, 10],
    [1005, 5],
    [2010, 12],
    // Ventricles and choroid plexus.
    [4, 7],
    [5, 3],
    [43, 6],
    [44, 2],
    [31, 1],
    [63, 1],
    // The 3rd, 4th and 5th ventricles and CSF.
    [14, 4],
    [15, 3],
    [24, 50],
    [72, 1],
    // Cerebellum.
    [7, 9],
    [8, 11],
    [46, 8],
    [47, 10],
    // Subcortical grey matter.
    [10, 5],
    [49, 6],
    [11, 2],
    [50, 2],
    [12, 1],
    [51, 1],
    [13, 1],
    [52, 1],
    [17, 3],
    [53, 3],
    [18, 1],
    [54, 1],
    [26, 1],
    [58, 1],
    [28, 2],
    [60, 2],
    // The corpus callosum, half to each side's white matter.
    [251, 2],
    [252, 1],
    [253, 1],
    [254, 1],
    [255, 1],
    // A vessel and non-white-matter hypointensities: in the LUT, so brain.
    [30, 1],
    [80, 1],
    // Brain-Stem and Optic-Chiasm are left out; the substantia nigra and wmparc's codes are not in the LUT.
    [16, 20],
    [85, 2],
    [27, 3],
    [3000, 1],
  ]) {
    labels.fill(code!, filled, filled + count!);
    filled += count!;
  }
  // White-matter hypointensities on the grid's last row: three left of x = 4.5, one right.
  for (const i of [1, 2, 3, 7]) labels[990 + i] = 77;
  const toMniX = [1, 0, 0, -4.5];
  const BRAIN = 30 + 2 + 20 + 1 + 27 + 20 + 58 + 38 + 33 + 6 + 2 + 4;

  it('counts each measure by FreeSurfer 8.2’s codes, the hypointensities sided by MNI305 x', () => {
    expect(brainVolumes(labels, DIMS, null, toMniX)).toEqual({
      BrainSegVol: BRAIN,
      BrainSegVolNotVent: BRAIN - 20 - 58,
      lhCerebralWhiteMatterVol: 30 + 2 + 3 + 3,
      rhCerebralWhiteMatterVol: 20 + 1 + 1 + 3,
      CerebralWhiteMatterVol: 30 + 2 + 20 + 1 + 4 + 6,
      SubCortGrayVol: 33,
      SupraTentorialVol: BRAIN - 38,
    });
  });

  it('gives no side of the white matter where hypointensities are labelled and no transform sides them', () => {
    const unsided = brainVolumes(labels, DIMS, null, null);
    expect(unsided).not.toHaveProperty('lhCerebralWhiteMatterVol');
    expect(unsided).not.toHaveProperty('rhCerebralWhiteMatterVol');
    expect(unsided.CerebralWhiteMatterVol).toBe(63);
    // Without hypointensities, as MindSnap labels none, the sides need no transform.
    const none = labels.map((code) => (code === 77 ? 0 : code));
    expect(brainVolumes(none, DIMS, null, null)).toMatchObject({
      lhCerebralWhiteMatterVol: 35,
      rhCerebralWhiteMatterVol: 24,
    });
  });

  it('gives a scan segmented here only the measures that agreed with FreeSurfer, the surface ones where it was fitted', () => {
    const scan = labels.map((code) => (code === 77 ? 0 : code));
    const surfaces = { lh: nested(2, 4), rh: nested(1, 3) };
    const fitted = scanVolumes(scan, DIMS, surfaces);
    expect(Object.keys(fitted)).toEqual([
      'BrainSegVolNotVent',
      'lhCortexVol',
      'rhCortexVol',
      'CortexVol',
      'lhCerebralWhiteMatterVol',
      'rhCerebralWhiteMatterVol',
      'CerebralWhiteMatterVol',
      'TotalGrayVol',
    ]);
    // BrainSegVol, SupraTentorialVol and SubCortGrayVol are left out, each other one kept as it is.
    expect(brainVolumes(scan, DIMS, surfaces, null)).toMatchObject(fitted);
    expect(Object.keys(scanVolumes(scan, DIMS, null))).toEqual([
      'BrainSegVolNotVent',
      'lhCerebralWhiteMatterVol',
      'rhCerebralWhiteMatterVol',
      'CerebralWhiteMatterVol',
    ]);
  });

  it('adds the cortex between the surfaces, and the total grey matter', () => {
    const volumes = brainVolumes(labels, DIMS, { lh: nested(2, 4), rh: nested(1, 3) }, toMniX);
    expect(volumes.lhCortexVol).toBeCloseTo(56, 10);
    expect(volumes.rhCortexVol).toBeCloseTo(26, 10);
    expect(volumes.CortexVol).toBeCloseTo(82, 10);
    // Subcortical grey matter, the cortex and the cerebellar cortex.
    expect(volumes.TotalGrayVol).toBeCloseTo(33 + 82 + 21, 10);
  });
});

/**
 * A 30 × 34 × 38 label volume, its intensities, and each code's Volume_mm3 as FreeSurfer 8.2's
 * mri_segstats --pv printed it for them (make-partial-volume.py).
 */
const fixture = readRepoJson<{
  shape: [number, number, number];
  labels: string;
  intensities: string;
  mri_segstats: Record<string, { voxels: number; volume_mm3: string }>;
}>('web/test/fixtures/user-scan/partial-volume.json');
const decoded = (text: string) => Uint8Array.from(Buffer.from(text, 'base64'));

describe('volumes corrected for partial volume', () => {
  const labels = decoded(fixture.labels);
  const intensities = decoded(fixture.intensities);
  const codes = Object.keys(fixture.mri_segstats).map(Number);
  const printed = (volumes: Map<number, number>) =>
    Object.fromEntries([...volumes].map(([code, mm3]) => [code, printedTenths(mm3).toFixed(1)]));
  const expected = Object.fromEntries(
    Object.entries(fixture.mri_segstats).map(([code, { volume_mm3 }]) => [code, volume_mm3]),
  );

  it('equal mri_segstats --pv to the tenth of a mm³ it prints', () => {
    expect(printed(partialVolumes(labels, intensities, fixture.shape, codes))).toEqual(expected);
  });

  it('read aparc+aseg’s parcels as cortex', () => {
    const parcels = Uint16Array.from(labels, (code, voxel) =>
      code === 3 ? 1000 + (voxel % 35) : code,
    );
    expect(printed(partialVolumes(parcels, intensities, fixture.shape, codes))).toEqual(expected);
  });

  it('hold codes far above FreeSurfer’s by rank, allocating nothing for them', () => {
    // 2⁴⁰ takes CSF's place as the highest code: a typed array that long cannot be made.
    const huge = 2 ** 40;
    const relabelled = Float64Array.from(labels, (code) => (code === 24 ? huge : code));
    const volumes = partialVolumes(
      relabelled,
      intensities,
      fixture.shape,
      codes.map((code) => (code === 24 ? huge : code)),
    );
    const { 24: csf, ...rest } = expected;
    expect(printed(volumes)).toEqual({ ...rest, [huge]: csf });
  });

  it('are 0 for a code the labels lack', () => {
    expect(partialVolumes(labels, intensities, fixture.shape, [53]).get(53)).toBe(0);
  });

  it('refuse labels and intensities that do not fill the grid', () => {
    expect(() => partialVolumes(labels, intensities.subarray(1), fixture.shape, codes)).toThrow(
      'do not fill the grid',
    );
  });

  it('print as C does, half to even on the value’s exact expansion', () => {
    expect([0.25, 0.75, 1.05, 8431.7001953125, 566.25].map(printedTenths)).toEqual([
      0.2, 0.8, 1, 8431.7, 566.2,
    ]);
  });
});
