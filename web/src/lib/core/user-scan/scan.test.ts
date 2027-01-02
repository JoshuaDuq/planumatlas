import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { VOXEL_TO_SURFACE } from './anatomy.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from './mgh.ts';
import { MINDSNAP_CODES } from './mindsnap.ts';
import { ScanError } from './scan-error.ts';
import {
  checkLabels,
  checkPlacement,
  csfCaudates,
  labelsAtEdge,
  readScan,
  surfaceAreas,
  whiteToCortex,
} from './scan.ts';

// A right triangle with 10 mm legs (50 mm²) as the white surface, scaled 2× (200 mm²) as the pial.
const white = Float32Array.of(0, 0, 0, 10, 0, 0, 0, 10, 0);
const hemisphere = { white, pial: white.map((value) => value * 2), faces: Uint32Array.of(0, 1, 2) };

describe('surfaceAreas', () => {
  it('measures TopoFit’s millimetre surfaces in mm²', () => {
    expect(surfaceAreas({ lh: hemisphere, rh: hemisphere }).left).toEqual({
      white_mm2: 50,
      pial_mm2: 200,
      vertices: 3,
    });
  });

  it('leaves out each triangle with most of its corners in the lesion, and counts every vertex', () => {
    // Two such triangles, over vertices 0–2 and 3–5; the pial triangles are 200 mm² each.
    const both = (positions: Float32Array) => Float32Array.of(...positions, ...positions);
    const pair = {
      white: both(hemisphere.white),
      pial: both(hemisphere.pial),
      faces: Uint32Array.of(0, 1, 2, 3, 4, 5),
    };
    const left = Uint8Array.of(1, 1, 0, 0, 0, 1);
    const areas = surfaceAreas({ lh: pair, rh: pair }, { left, right: new Uint8Array(6) });
    expect(areas.left).toEqual({ white_mm2: 50, pial_mm2: 200, vertices: 6 });
    expect(areas.right).toEqual({ white_mm2: 100, pial_mm2: 400, vertices: 6 });
  });
});

describe('whiteToCortex', () => {
  // Left and right white matter, cortex of both sides, a thalamus and the background.
  const codes = Uint16Array.of(2, 41, 2, 1028, 2011, 1003, 10, 0);
  const bytes = (cortex: number[]) => Uint8Array.of(144, 150, 140, ...cortex, 255, 255);

  it('divides the median of the cerebral white matter by the median of the cortex', () => {
    expect(whiteToCortex(codes, bytes([90, 100, 96]))).toBe(1.5);
    // To three decimals: 144 over 97 is 1.4845.
    expect(whiteToCortex(codes, bytes([90, 100, 97]))).toBe(1.485);
    // Another contrast: the cortex is the brighter.
    expect(whiteToCortex(codes, bytes([160, 180, 200]))).toBe(0.8);
  });

  it('counts a cortex without signal as the least byte', () => {
    expect(whiteToCortex(codes, bytes([0, 0, 7]))).toBe(144);
  });

  it('fails on labels without one of the two tissues', () => {
    const none = 'The labels hold no cerebral white matter or cortex';
    expect(() => whiteToCortex(Uint16Array.of(2, 41, 10), Uint8Array.of(1, 2, 3))).toThrow(none);
    expect(() => whiteToCortex(Uint16Array.of(1028, 10), Uint8Array.of(1, 2))).toThrow(none);
  });
});

describe('checkLabels', () => {
  const refused = expect.objectContaining({ constructor: ScanError, code: 'input' });
  // One voxel of each class but the background, then the same without some codes.
  const classes = MINDSNAP_CODES.filter(Boolean);
  const without = (left: (code: number) => boolean) =>
    Uint16Array.from([0, ...classes.filter((code) => !left(code)), 0]);
  const leftCortex = (code: number) => code >= 1000 && code < 2000;
  const rightCortex = (code: number) => code >= 2000 && code < 3000;
  // All but cerebral white matter and the first 25 parcels of each side: 52 of the 103 stay.
  const half = (code: number) => code !== 2 && code !== 41 && !(code > 1000 && code % 1000 <= 26);
  const count = (codes: Uint16Array) => new Set(codes).size - 1;

  it('passes the labels of a head: every class of the model', () => {
    expect(classes).toHaveLength(103);
    expect(() => checkLabels(without(() => false))).not.toThrow();
  });

  it('passes a head that lacks structures, down to half of the classes', () => {
    // Without the cerebellum, the brainstem and the corpus callosum.
    const hindbrain = [7, 8, 46, 47, 16, 251, 252, 253, 254, 255];
    expect(() => checkLabels(without((code) => hindbrain.includes(code)))).not.toThrow();
    expect(count(without(half))).toBe(52);
    expect(() => checkLabels(without(half))).not.toThrow();
  });

  it('stops labels that leave most classes out, as a statistical map’s do', () => {
    // What a z-map was given: white matter on both sides, a few parcels and a cerebellar blob.
    const few = [2, 41, 46, 1003, 1008, 1009, 1011, 1029, 2003, 2027, 2029];
    expect(() => checkLabels(Uint16Array.from([0, ...few]))).toThrow(refused);
    // One class under half.
    const under = (code: number) => half(code) || code === 2026;
    expect(count(without(under))).toBe(51);
    expect(() => checkLabels(without(under))).toThrow(refused);
  });

  it('stops labels without cerebral white matter or cortex in a hemisphere', () => {
    for (const lacking of [
      (code: number) => code === 2,
      (code: number) => code === 41,
      leftCortex,
      rightCortex,
    ]) {
      expect(() => checkLabels(without(lacking))).toThrow(refused);
    }
    expect(() => checkLabels(new Uint16Array(8))).toThrow(refused);
  });
});

describe('readScan', () => {
  // A 4 × 5 × 6 int16 volume whose sform (code 1) puts voxel (0, 0, 0) at (-2, -3, -4) mm, with a
  // qform of the identity rotation, `qfac` and `offset` under `code`.
  const file = (code: number, qfac: number, offset: number[]) => {
    const out = new Uint8Array(NIFTI_HEADER_BYTES + 4 * 5 * 6 * 2);
    const sform = [
      [1, 0, 0, -2],
      [0, 1, 0, -3],
      [0, 0, 1, -4],
    ];
    writeNiftiHeader(out, [4, 5, 6], [1, 1, 1], { nifti: 4, bytes: 2 }, sform);
    const view = new DataView(out.buffer);
    view.setInt16(252, code, true);
    view.setFloat32(76, qfac, true);
    offset.forEach((value, axis) => view.setFloat32(268 + 4 * axis, value, true));
    return out.buffer;
  };
  // The sform's z mirrored about the centre brainchop takes, shape / 2: z = -k + 2 for z = k - 4.
  const mirrored = () => file(2, -1, [-2, -3, 2]);
  const placement = expect.objectContaining({ constructor: ScanError, code: 'placement' });

  it('refuses a single slice and declared statistics or labels before segmentation', async () => {
    const slice = file(1, 1, [-2, -3, -4]);
    new DataView(slice).setInt16(46, 1, true);
    await expect(readScan(slice)).rejects.toMatchObject({ code: 'input' });
    for (const intent of [2, 5, 24, 1002, 1003]) {
      const map = file(1, 1, [-2, -3, -4]);
      new DataView(map).setInt16(68, intent, true);
      await expect(readScan(map)).rejects.toMatchObject({ code: 'mapIntent' });
    }
  });

  it('keeps a value within half a stored step of zero, which a map reads as zero', async () => {
    const scan = file(1, 1, [-2, -3, -4]);
    const view = new DataView(scan);
    view.setFloat32(112, 0.5, true);
    view.setFloat32(116, 0.125, true);
    expect(new Set((await readScan(scan)).volumes[0])).toEqual(new Set([0.125]));
  });

  it('refuses several volumes along the fifth dimension, which a map may hold', async () => {
    const scan = new Uint8Array(NIFTI_HEADER_BYTES + 2 * 4 * 5 * 6 * 2);
    scan.set(new Uint8Array(file(1, 1, [-2, -3, -4])));
    const view = new DataView(scan.buffer);
    [5, 4, 5, 6, 1, 2].forEach((n, i) => view.setInt16(40 + 2 * i, n, true));
    await expect(readScan(scan.buffer)).rejects.toMatchObject({ code: 'dimensions' });
  });

  it('refuses a grid in metres or micrometres, which brainchop would read as millimetres', async () => {
    for (const spatial of [1, 3]) {
      const scan = file(1, 1, [-2, -3, -4]);
      new DataView(scan).setUint8(123, spatial);
      await expect(readScan(scan)).rejects.toMatchObject({ code: 'spatialUnits' });
    }
  });

  it('refuses a non-finite higher-coded qform even with a valid sform', async () => {
    await expect(readScan(file(2, 1, [NaN, -3, -4]))).rejects.toThrow(placement);
  });

  it('stops a higher-coded qform that mirrors the sform about the scan’s centre', async () => {
    await expect(readScan(mirrored())).rejects.toThrow(placement);
    await expect(
      readScan(Uint8Array.from(gzipSync(new Uint8Array(mirrored()))).buffer),
    ).rejects.toThrow(placement);
  });

  it('stops a higher-coded qform 1 mm or 0.15 mm from the sform, and reads one within 0.1 mm of it', async () => {
    await expect(readScan(file(2, 1, [-2, -3, -3]))).rejects.toThrow(placement);
    await expect(readScan(file(2, 1, [-2, -3, -3.85]))).rejects.toThrow(placement);
    await expect(readScan(file(2, 1, [-2, -3, -4.09]))).resolves.toMatchObject({
      shape: [4, 5, 6],
    });
  });

  it('reads a higher-coded qform that agrees with the sform, and a lower-coded one that does not', async () => {
    await expect(readScan(file(2, 1, [-2, -3, -4]))).resolves.toMatchObject({ shape: [4, 5, 6] });
    // Under qform_code 1 = sform_code, brainchop also takes the sform.
    await expect(readScan(file(1, -1, [-2, -3, 2]))).resolves.toMatchObject({ shape: [4, 5, 6] });
  });
});

describe('checkPlacement', () => {
  // A sagittal scan whose centre, (176, 256, 256) / 2 voxels, lies at (10, -20, 30) mm.
  const scan = {
    shape: [176, 256, 256] as [number, number, number],
    voxelToWorld: [
      [0, 0, -1, 138],
      [-1, 0, 0, 68],
      [0, -1.2, 0, 183.6],
      [0, 0, 0, 1],
    ],
  };
  // The conformed grid brainchop centres on a point.
  const labels = (centre: number[]) =>
    VOXEL_TO_SURFACE.map((row, axis) =>
      axis < 3 ? [...row.slice(0, 3), row[3] + centre[axis]!] : [...row],
    );

  it('passes labels centred on the scan, or within 0.1 mm of its centre', () => {
    expect(() => checkPlacement(scan, labels([10, -20, 30]))).not.toThrow();
    expect(() => checkPlacement(scan, labels([10, -20, 30.05]))).not.toThrow();
  });

  it('stops labels centred elsewhere, as a qform apart from the sform places them', () => {
    for (const z of [31, 30.15]) {
      expect(() => checkPlacement(scan, labels([10, -20, z]))).toThrow(
        expect.objectContaining({ constructor: ScanError, code: 'placement' }),
      );
    }
  });
});

describe('csfCaudates', () => {
  // Medians of 20 in the ventricles and 100 in the putamina, each with an outlier.
  const references: [code: number, byte: number][] = [
    [4, 20],
    [43, 20],
    [4, 200],
    [12, 100],
    [51, 100],
    [12, 5],
  ];
  const dark = (caudates: [code: number, byte: number][], given = references) => {
    const voxels = [...given, ...caudates, [0, 0], [10, 20]];
    return csfCaudates(
      Uint16Array.from(voxels, ([code]) => code!),
      Uint8Array.from(voxels, ([, byte]) => byte!),
    );
  };

  it('are those with more than half their voxels nearer the ventricles’ median than the putamina’s', () => {
    expect(
      dark([
        [11, 0],
        [11, 59],
        [11, 100],
        [50, 0],
        [50, 60],
        [50, 100],
      ]),
    ).toEqual([11]);
    // Exactly half.
    expect(
      dark([
        [50, 20],
        [50, 100],
      ]),
    ).toEqual([]);
  });

  it('are found where the ventricles are the brighter', () => {
    const inverted = references.map(([code, byte]): [number, number] => [code, 255 - byte]);
    expect(
      dark(
        [
          [11, 155],
          [50, 230],
        ],
        inverted,
      ),
    ).toEqual([50]);
  });

  it('are none on labels without a ventricle or a putamen to compare with', () => {
    const without = (...codes: number[]) => references.filter(([code]) => !codes.includes(code));
    expect(dark([[11, 0]])).toEqual([11]);
    expect(dark([[11, 0]], without(4, 43))).toEqual([]);
    expect(dark([[11, 0]], without(12, 51))).toEqual([]);
  });
});

describe('labelsAtEdge', () => {
  const identity = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  // One labelled voxel of the conformed grid.
  const labelled = (x: number, y: number, z = 100) => {
    const codes = new Uint16Array(256 ** 3);
    codes[x + 256 * (y + 256 * z)] = 17;
    return codes;
  };

  it('says where a label lies on or beyond the last voxel the scan covers', () => {
    // A scan that covers the grid's first 200 planes along y.
    const scan = { dims: [256, 200, 256] as [number, number, number], voxelToWorld: identity };
    expect(labelsAtEdge(labelled(100, 198), scan, identity)).toBe(false);
    expect(labelsAtEdge(labelled(100, 199), scan, identity)).toBe(true);
    expect(labelsAtEdge(labelled(100, 230), scan, identity)).toBe(true);
  });

  it('takes the neighbours along the labels’ axes, whatever the scan’s', () => {
    // A scan whose first axis runs along x + y: it covers the voxels where x + y is under its length.
    const sheared = {
      dims: [227, 256, 256] as [number, number, number],
      voxelToWorld: [[1, -1, 0, 0], ...identity.slice(1)],
    };
    expect(labelsAtEdge(labelled(100, 125), sheared, identity)).toBe(false);
    expect(labelsAtEdge(labelled(100, 126), sheared, identity)).toBe(true);
  });

  it('counts the voxels beyond the grid as outside the scan', () => {
    // A scan that reaches 20 voxels past the grid on each side of x.
    const wide = {
      dims: [296, 256, 256] as [number, number, number],
      voxelToWorld: [[1, 0, 0, -20], ...identity.slice(1)],
    };
    expect(labelsAtEdge(labelled(128, 100), wide, identity)).toBe(false);
    expect(labelsAtEdge(labelled(255, 100), wide, identity)).toBe(true);
  });

  it('says where a label ends within 10 mm of a side of the grid the scan continues past', () => {
    // A scan that continues past the grid's far end of x alone.
    const tall = { dims: [300, 256, 256] as [number, number, number], voxelToWorld: identity };
    expect(labelsAtEdge(labelled(245, 100), tall, identity)).toBe(false);
    expect(labelsAtEdge(labelled(246, 100), tall, identity)).toBe(true);
    expect(labelsAtEdge(labelled(5, 100), tall, identity)).toBe(false);
    expect(labelsAtEdge(labelled(100, 250), tall, identity)).toBe(false);
    // The near end of y, on a scan shifted past it.
    const low = {
      dims: [256, 300, 256] as [number, number, number],
      voxelToWorld: [identity[0]!, [0, 1, 0, -44], ...identity.slice(2)],
    };
    expect(labelsAtEdge(labelled(100, 10), low, identity)).toBe(false);
    expect(labelsAtEdge(labelled(100, 9), low, identity)).toBe(true);
    // The far end of z.
    const deep = { dims: [256, 256, 300] as [number, number, number], voxelToWorld: identity };
    expect(labelsAtEdge(labelled(100, 100, 245), deep, identity)).toBe(false);
    expect(labelsAtEdge(labelled(100, 100, 246), deep, identity)).toBe(true);
  });
});
