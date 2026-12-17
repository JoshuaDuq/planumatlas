import { describe, expect, it } from 'vitest';
import type { ScanAnatomy } from './anatomy.ts';
import {
  contrastByRegion,
  contrastFiles,
  contrastToNoise,
  defectCount,
  eulerNumber,
  freesurferNormals,
  grayWhiteContrast,
  readVertexMgh,
  sampleVolume,
  scanContrast,
  scanQuality,
  segStats,
  subjectQuality,
  surfaceToVoxel,
  whiteMatterSnr,
  writeVertexMgh,
  type QualityFiles,
} from './quality.ts';

/** An octahedron of radius `radius` about the origin, its eight faces wound outward. */
function octahedron(radius: number) {
  const vertices = Float32Array.of(
    ...[
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ].flatMap((p) => p.map((x) => x * radius)),
  );
  const faces: number[] = [];
  for (const x of [0, 1])
    for (const y of [2, 3])
      for (const z of [4, 5]) {
        // Outward where the corner's octant has an even number of negative axes.
        const negative = x + (y - 2) + (z - 4);
        faces.push(...(negative % 2 ? [x, z, y] : [x, y, z]));
      }
  return { vertices, faces: Uint32Array.from(faces) };
}

const near = (actual: ArrayLike<number>, expected: number[], digits = 6) =>
  expected.forEach((value, k) => expect(actual[k]).toBeCloseTo(value, digits));

describe('freesurferNormals', () => {
  it('sums each triangle’s unit normal at the vertex, whatever its area or angle there', () => {
    // At vertex 0: a right-angled triangle facing +z, and a long one of 30° there facing −x.
    const vertices = Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 8.66, -5, 7, 7, 7);
    const faces = Uint32Array.of(0, 1, 2, 0, 2, 3);
    const normals = freesurferNormals(vertices, faces);
    near(normals.subarray(0, 3), [-Math.SQRT1_2, 0, Math.SQRT1_2]);
    // A vertex on no triangle keeps a zero normal.
    expect([...normals.subarray(12)]).toEqual([0, 0, 0]);
  });
});

describe('sampleVolume', () => {
  // 2 × 2 × 2 voxels, x fastest.
  const volume = [0, 10, 20, 30, 40, 50, 60, 70];
  const dims = [2, 2, 2] as const;

  it('reads trilinearly between voxels', () => {
    expect(sampleVolume(volume, dims, 0.5, 0.5, 0.5)).toBeCloseTo(35, 9);
    expect(sampleVolume(volume, dims, 0.25, 0, 1)).toBeCloseTo(42.5, 9);
  });

  it('holds a point within half a voxel of the edge to it, and reads 0 beyond', () => {
    expect(sampleVolume(volume, dims, 1.4, 0, 0)).toBe(10);
    expect(sampleVolume(volume, dims, -0.4, 1, 1)).toBe(60);
    expect(sampleVolume(volume, dims, 1.6, 0, 0)).toBe(0);
  });
});

describe('surfaceToVoxel', () => {
  // bert's conformed grid: LIA, centred at c_ras (5.4, 18, 0).
  const conformed = [
    [-1, 0, 0, 133.4],
    [0, 0, 1, -110],
    [0, -1, 0, 128],
    [0, 0, 0, 1],
  ];

  it('takes surface RAS through the scanner to the voxels of the scan as read', () => {
    const apply = (m: number[][], p: number[]) =>
      m.map((row) => row[0]! * p[0]! + row[1]! * p[1]! + row[2]! * p[2]! + row[3]!);
    // The surface's origin is the conformed grid's centre voxel.
    near(apply(surfaceToVoxel(conformed, conformed), [0, 0, 0]), [128, 128, 128]);
    // A RAS scan of 2 mm voxels whose voxel 0 lies at scanner (−100, −120, −90): surface (1, 2, 3) is
    // scanner (6.4, 20, 3), voxel ((6.4 + 100) / 2, (20 + 120) / 2, (3 + 90) / 2).
    const ras = [
      [2, 0, 0, -100],
      [0, 2, 0, -120],
      [0, 0, 2, -90],
      [0, 0, 0, 1],
    ];
    near(apply(surfaceToVoxel(ras, conformed), [1, 2, 3]), [53.2, 70, 46.5]);
  });
});

// A volume of 16³ voxels brighter towards low z: 200 − 10 k at slice k, which trilinear reads exactly.
const SLOPE = Float32Array.from({ length: 16 ** 3 }, (_, i) => 200 - 10 * Math.floor(i / 256));
const SLOPE_DIMS = [16, 16, 16] as const;
// Surface RAS onto voxels with the origin at voxel (8, 8, 8).
const CENTRED = [
  [1, 0, 0, 8],
  [0, 1, 0, 8],
  [0, 0, 1, 8],
];

describe('grayWhiteContrast', () => {
  const surface = octahedron(4);
  const white = { white: surface.vertices, faces: surface.faces };
  const brightness = (z: number) => 200 - 10 * (z + 8);
  const percent = (w: number, g: number) => (100 * (w - g)) / ((w + g) / 2);

  it('reads white matter 1 mm inside and grey matter 0.3 of the thickness outside, along the normal', () => {
    const thickness = new Float32Array(6).fill(2.5);
    const pct = grayWhiteContrast(
      white,
      thickness,
      () => true,
      { data: SLOPE, dims: SLOPE_DIMS },
      CENTRED,
    );
    // The top vertex reads W at z = 3 and G at z = 4.75; the bottom one W at z = −3, G at z = −4.75.
    expect(pct[4]).toBeCloseTo(percent(brightness(3), brightness(4.75)), 4);
    expect(pct[5]).toBeCloseTo(percent(brightness(-3), brightness(-4.75)), 4);
    // Normals across the slope read one brightness inside and out.
    expect(pct[0]).toBeCloseTo(0, 6);
  });

  it('gives 0 off the cortex, and the bare W where G lies outside the volume', () => {
    const thickness = Float32Array.of(2.5, 2.5, 2.5, 2.5, 20, 2.5);
    const pct = grayWhiteContrast(
      white,
      thickness,
      (v) => v !== 5,
      { data: SLOPE, dims: SLOPE_DIMS },
      CENTRED,
    );
    expect(pct[5]).toBe(0);
    // G at z = 10, voxel 18, past the volume: mri_vol2surf leaves it 0.
    expect(pct[4]).toBeCloseTo(200, 4);
  });

  it('refuses a surface wound inward', () => {
    const inward = { white: surface.vertices, faces: surface.faces.slice().reverse() };
    expect(() =>
      grayWhiteContrast(
        inward,
        new Float32Array(6).fill(2.5),
        () => true,
        { data: SLOPE, dims: SLOPE_DIMS },
        CENTRED,
      ),
    ).toThrow('wound inward');
  });
});

describe('segStats', () => {
  it('gives the SD over n − 1 with FreeSurfer’s single-precision mean and first term', () => {
    // 5,000 each of 1000 and 1001: n·mean² is 10,010,002,500, which single precision rounds to
    // 10,010,002,432, so FreeSurfer's sum of squares is 2,432 where the exact one is 2,500.
    const values = Float32Array.from({ length: 10_000 }, (_, i) => 1000 + (i % 2));
    const { count, mean, sd } = segStats(values, values.keys());
    expect(count).toBe(10_000);
    expect(mean).toBe(1000.5);
    expect(sd).toBe(Math.fround(Math.sqrt(2432 / 9999)));
  });

  it('gives an SD of 0 where single precision takes equal values’ sum of squares below 0', () => {
    // Five of 10.1 as float32: n·mean² rounds below 2·mean·sum − Σx² by about 2e-5.
    const values = new Float32Array(5).fill(10.1);
    expect(segStats(values, values.keys())).toEqual({ count: 5, mean: values[0], sd: 0 });
  });
});

// The conformed grid, its bytes a sum of one profile along each axis about the centre voxel.
const GRID_DIMS = [256, 256, 256] as const;
// The conformed grid centred on the scanner's origin: LIA, its centre voxel at 0.
const SURFACE_GRID = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
];
function profiled(
  profiles: [Record<number, number>, Record<number, number>, Record<number, number>],
) {
  const volume = new Uint8Array(256 ** 3);
  for (let k = 120; k <= 136; k++)
    for (let j = 120; j <= 136; j++)
      for (let i = 120; i <= 136; i++) {
        const value = [i, j, k].reduce(
          (sum, at, axis) => sum + (profiles[axis]![Math.abs(at - 128)] ?? 0),
          0,
        );
        volume[i + 256 * (j + 256 * k)] = value;
      }
  return volume;
}

describe('contrastToNoise', () => {
  // A white octahedron of radius 4 inside a pial one of radius 6: each vertex reads along one axis,
  // white matter at 3 mm from the centre, grey matter at 4 and 6, CSF at 7.
  const white = octahedron(4);
  const pial = octahedron(6);
  const surfaces = { white: white.vertices, pial: pial.vertices, faces: white.faces };
  const volume = profiled([
    { 3: 110, 4: 80, 6: 70, 7: 20 },
    { 3: 100, 4: 75, 6: 60, 7: 30 },
    { 3: 120, 4: 85, 6: 65, 7: 10 },
  ]);

  it('divides the squared difference of the means by the sum of the population variances', () => {
    // White 110 ± √(200/3), CSF 20 ± √(200/3), grey 72.5 over its twelve samples.
    const grayVariance =
      (80 ** 2 + 75 ** 2 + 85 ** 2 + 70 ** 2 + 60 ** 2 + 65 ** 2) / 6 - 72.5 ** 2;
    const { gray_white, gray_csf } = contrastToNoise(volume, GRID_DIMS, surfaces);
    expect(gray_white).toBeCloseTo((72.5 - 110) ** 2 / (grayVariance + 200 / 3), 9);
    expect(gray_csf).toBeCloseTo((72.5 - 20) ** 2 / (grayVariance + 200 / 3), 9);
  });
});

describe('whiteMatterSnr', () => {
  // A 9³ block of white matter at voxels 4–12 of a 17³ volume, its corner voxel missing and its
  // centre a hypointensity (77).
  const dims = [17, 17, 17] as const;
  const at = (i: number, j: number, k: number) => i + 17 * (j + 17 * k);
  const codes = new Uint8Array(17 ** 3);
  for (let k = 4; k <= 12; k++)
    for (let j = 4; j <= 12; j++) for (let i = 4; i <= 12; i++) codes[at(i, j, k)] = 2;
  codes[at(4, 4, 4)] = 0;
  codes[at(8, 8, 8)] = 77;
  const volume = Float32Array.from(codes, (_, n) => 100 + (n % 3));

  it('erodes the white matter three times over the 26-neighbourhood, then divides its mean by its SD', () => {
    const snr = whiteMatterSnr(codes, volume, dims);
    // The 3³ core, less the voxel that sees the missing corner along the diagonal.
    const core: number[] = [];
    for (let k = 7; k <= 9; k++)
      for (let j = 7; j <= 9; j++)
        for (let i = 7; i <= 9; i++) if (i + j + k > 21) core.push(at(i, j, k));
    expect(snr.voxels).toBe(26);
    const values = core.map((n) => volume[n]!);
    const mean = values.reduce((a, b) => a + b) / values.length;
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1));
    expect(snr.mean).toBeCloseTo(mean, 5);
    expect(snr.sd).toBeCloseTo(sd, 5);
    expect(snr.snr).toBeCloseTo(mean / sd, 4);
  });
});

describe('eulerNumber', () => {
  it('counts each edge once, whichever triangles share it', () => {
    expect(eulerNumber(octahedron(1))).toBe(2);
    // The octahedron less one face is a disc.
    const { vertices, faces } = octahedron(1);
    expect(eulerNumber({ vertices, faces: faces.subarray(3) })).toBe(1);
  });
});

describe('defectCount', () => {
  it('counts the distinct positive labels', () => {
    expect(defectCount(Float32Array.of(0, 3, 3, 1, 0, 2, 2, 2))).toBe(3);
    expect(defectCount(new Float32Array(4))).toBe(0);
  });
});

/** A Desikan-Killiany atlas of two regions a side and the medial wall (label 0), as the anatomy carries it. */
function anatomyOf(left: number[], right: number[]): ScanAnatomy {
  const region = (hemisphere: string, label: number, kind = 'cortex') => ({
    region: { id: `${hemisphere}-${label}`, hemisphere, kind, source_label_id: label },
  });
  return {
    atlases: [
      {
        entry: { id: 'desikan' },
        meshes: ['left', 'right'].flatMap((side) => [
          region(side, 0, 'non-region'),
          region(side, 1),
          region(side, 2),
        ]),
        vertexLabels: { left: Int16Array.from(left), right: Int16Array.from(right) },
      },
    ],
  } as unknown as ScanAnatomy;
}

describe('contrastByRegion', () => {
  it('gives each region its vertices’ mean and SD, zeros included, and each hemisphere its regions’ vertices’ mean', () => {
    const contrast = contrastByRegion(
      {
        left: Float32Array.of(10, 20, 0, 40, 99, -1),
        right: Float32Array.of(5, 5, 7, 9, 0, 0),
      },
      anatomyOf([1, 1, 1, 2, 0, -1], [2, 2, 2, 2, 0, -1]),
    );
    expect(contrast.regions['left-1']![0]).toBeCloseTo(10, 6);
    expect(contrast.regions['left-1']![1]).toBeCloseTo(10, 5);
    expect(contrast.regions['left-2']).toEqual([40, 0]);
    // Neither the medial wall nor an unlabelled vertex counts.
    expect(contrast.hemispheres.left).toBeCloseTo(17.5, 6);
    expect(contrast.hemispheres.right).toBeCloseTo(6.5, 6);
    expect(contrast.regions['right-1']).toBeUndefined();
  });

  it('leaves a scan’s vertices without a thickness out of its regions and hemispheres', () => {
    // A registered scan: fsaverage's labels reach vertices where the fit measured no cortex.
    const pct = {
      left: Float32Array.of(10, 20, 0, 40, 99, -1),
      right: Float32Array.of(5, 5, 7, 9, 0, 0),
    };
    const measured = Float32Array.of(2, 2, 0, 2, 2, 2);
    const contrast = contrastByRegion(pct, anatomyOf([1, 1, 1, 2, 0, -1], [2, 2, 2, 2, 0, -1]), {
      left: measured,
      right: measured,
    });
    expect(contrast.regions['left-1']![0]).toBeCloseTo(15, 6);
    expect(contrast.hemispheres.left).toBeCloseTo(70 / 3, 5);
    expect(contrast.hemispheres.right).toBeCloseTo(19 / 3, 5);
  });
});

describe('subjectQuality', () => {
  const white = octahedron(4);
  const pial = octahedron(6);
  const hemisphere = { white: white.vertices, pial: pial.vertices, faces: white.faces };
  const orig = profiled([
    { 3: 110, 4: 80, 6: 70, 7: 20 },
    { 3: 100, 4: 75, 6: 60, 7: 30 },
    { 3: 120, 4: 85, 6: 65, 7: 10 },
  ]);
  // White matter in a 9³ block about the centre: its 3³ core is left after the erosions.
  const codes = new Uint8Array(256 ** 3);
  for (let k = 124; k <= 132; k++)
    for (let j = 124; j <= 132; j++)
      for (let i = 124; i <= 132; i++) codes[i + 256 * (j + 256 * k)] = 41;
  const read = (overrides: Partial<QualityFiles>): QualityFiles => ({
    contrast: { lh: new Float32Array(6), rh: new Float32Array(6) },
    nofix: { lh: octahedron(1), rh: octahedron(1) },
    defects: { lh: Float32Array.of(0, 1, 1, 0, 2, 0), rh: new Float32Array(6) },
    norm: Float32Array.from(codes, (code, n) => (code ? 100 + (n % 2) : 0)),
    ...overrides,
  });
  const quality = (files: QualityFiles) =>
    subjectQuality({
      files,
      dims: GRID_DIMS,
      codes,
      orig,
      surfaces: { lh: hemisphere, rh: hemisphere },
      anatomy: anatomyOf([1, 1, 1, 2, 2, 2], [1, 1, 1, 2, 2, 2]),
    });

  it('reads the topology of each ?h.orig.nofix and its defect labels', () => {
    const { euler, defects, wm_snr } = quality(read({}));
    expect(euler).toEqual({ left: 2, right: 2 });
    expect(defects).toEqual({ left: 2, right: 0 });
    expect(wm_snr).toMatchObject({ voxels: 27 });
  });

  it('names the file a measure is missing, and never gives a value in its place', () => {
    const missing = quality(
      read({
        contrast: { lh: new Float32Array(6), rh: undefined },
        nofix: { lh: octahedron(1), rh: undefined },
        norm: undefined,
      }),
    );
    expect(missing.contrast).toEqual({ missing: 'surf/rh.w-g.pct.mgh' });
    expect(missing.euler).toEqual({ missing: 'surf/rh.orig.nofix' });
    // Defect labels describe the vertices of the surface that is missing.
    expect(missing.defects).toEqual({ missing: 'surf/rh.orig.nofix' });
    expect(missing.wm_snr).toEqual({ missing: 'mri/norm.mgz' });
  });

  it('refuses defect labels of another surface', () => {
    expect(() =>
      quality(read({ defects: { lh: new Float32Array(5), rh: new Float32Array(6) } })),
    ).toThrow('defect_labels');
  });
});

describe('scanQuality', () => {
  const white = octahedron(4);
  const surface = { white: white.vertices, pial: octahedron(6).vertices, faces: white.faces };
  const t1 = profiled([
    { 3: 110, 4: 80, 6: 70, 7: 20 },
    { 3: 100, 4: 75, 6: 60, 7: 30 },
    { 3: 120, 4: 85, 6: 65, 7: 10 },
  ]);
  const conformed = { dims: GRID_DIMS, voxelToWorld: SURFACE_GRID };
  const thickness = Float32Array.of(2, 2, 2, 2, 2, 0);
  const anatomy = {
    ...anatomyOf([1, 1, 1, 2, 2, 2], [1, 1, 1, 2, 2, 2]),
    thickness: { fields: { left: thickness, right: thickness } },
  } as unknown as ScanAnatomy;
  const quality = (surfaces?: { lh: typeof surface; rh: typeof surface }) =>
    scanQuality({
      contrast: scanContrast({
        scan: { data: t1, zero: 0, dims: GRID_DIMS, voxelToWorld: SURFACE_GRID },
        conformed,
        surfaces,
        anatomy,
      }),
      conformed,
      codes: new Uint8Array(256 ** 3),
      t1,
      surfaces,
      anatomy,
    });

  it('gives the contrast on TopoFit’s surfaces, and neither the CNR nor the SNR', () => {
    const fitted = quality({ lh: surface, rh: surface });
    const toVoxel = surfaceToVoxel(SURFACE_GRID, SURFACE_GRID);
    const pct = grayWhiteContrast(
      surface,
      thickness,
      (v) => thickness[v]! > 0,
      { data: t1, dims: GRID_DIMS },
      toVoxel,
    );
    // The last vertex has no thickness: it is off the cortex and enters no region.
    expect(fitted.contrast).toEqual(
      contrastByRegion({ left: pct, right: pct }, anatomy, { left: thickness, right: thickness }),
    );
    expect(fitted.contrast).not.toEqual(contrastByRegion({ left: pct, right: pct }, anatomy));
    expect(fitted.cnr).toEqual({ absent: 'scan' });
    expect(fitted.wm_snr).toEqual({ absent: 'scan' });
    // The template's topology is TopoFit's, not the scan's.
    expect(fitted.euler).toEqual({ absent: 'template' });
    expect(fitted.defects).toEqual({ absent: 'template' });
  });

  it('reads the contrast above the scan’s zero, a voxel without a value as no signal', () => {
    const contrast = (data: ArrayLike<number>, zero: number) =>
      scanContrast({
        scan: { data, zero, dims: GRID_DIMS, voxelToWorld: SURFACE_GRID },
        conformed,
        surfaces: { lh: surface, rh: surface },
        anatomy,
      });
    const plain = contrast(t1, 0)!;
    expect(plain.left.some((pct) => pct > 0)).toBe(true);
    // The same scan offset by a constant, as a scan stored with an intercept is.
    expect(
      contrast(
        Float32Array.from(t1, (value) => value + 1000),
        1000,
      ),
    ).toEqual(plain);
    // The same scan with its background masked to NaN.
    expect(
      contrast(
        Float32Array.from(t1, (value) => value || Number.NaN),
        0,
      ),
    ).toEqual(plain);
  });

  it('gives no measure of the surfaces where the cortex was meshed from the labels', () => {
    expect(quality()).toEqual({
      contrast: { absent: 'meshed' },
      cnr: { absent: 'scan' },
      wm_snr: { absent: 'scan' },
      euler: { absent: 'meshed' },
      defects: { absent: 'meshed' },
    });
  });
});

describe('?h.w-g.pct.mgh', () => {
  it('rejects non-finite contrast and invalid vertex counts before measuring', () => {
    const bytes = new Uint8Array(writeVertexMgh(Float32Array.of(1, NaN)));
    expect(() => readVertexMgh(bytes)).toThrow('non-finite');
    new DataView(bytes.buffer).setInt32(4, -1);
    expect(() => readVertexMgh(bytes)).toThrow('MGH');
  });

  it('holds a float per vertex, read back to the bit, under FreeSurfer’s path', () => {
    const left = Float32Array.of(21.5, -0.1, 0, Math.fround(1 / 3));
    const files = contrastFiles({ left, right: Float32Array.of(7) });
    expect([...files.keys()]).toEqual(['surf/lh.w-g.pct.mgh', 'surf/rh.w-g.pct.mgh']);
    const bytes = new Uint8Array(files.get('surf/lh.w-g.pct.mgh')!);
    expect(readVertexMgh(bytes)).toEqual(left);
    // Voxel sizes of 1 and FreeSurfer's direction cosines, its good-RAS flag set.
    const view = new DataView(bytes.buffer);
    expect(view.getInt16(28)).toBe(1);
    expect(Array.from({ length: 12 }, (_, n) => view.getFloat32(30 + 4 * n))).toEqual([
      1, 1, 1, -1, 0, 0, 0, 0, -1, 0, 1, 0,
    ]);
    expect(readVertexMgh(new Uint8Array(writeVertexMgh(new Float32Array())))).toEqual(
      new Float32Array(),
    );
  });
});
