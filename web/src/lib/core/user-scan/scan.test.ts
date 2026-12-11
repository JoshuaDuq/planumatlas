import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { VOXEL_TO_SURFACE } from './anatomy.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from './mgh.ts';
import { MINDSNAP_CODES } from './mindsnap.ts';
import { ScanError } from './scan-error.ts';
import { checkLabels, checkPlacement, readScan, surfaceAreas, whiteToCortex } from './scan.ts';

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
});

describe('whiteToCortex', () => {
  // Left and right white matter, cortex of both sides, a thalamus and the background.
  const codes = Uint16Array.of(2, 41, 2, 1028, 2011, 1003, 10, 0);
  const bytes = (cortex: number[]) => Uint8Array.of(144, 150, 140, ...cortex, 255, 255);

  it('divides the median of the cerebral white matter by the median of the cortex', () => {
    expect(whiteToCortex(codes, bytes([90, 100, 96]))).toBe(1.5);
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

  it('stops a higher-coded qform that mirrors the sform about the scan’s centre', async () => {
    await expect(readScan(mirrored())).rejects.toThrow(placement);
    await expect(
      readScan(Uint8Array.from(gzipSync(new Uint8Array(mirrored()))).buffer),
    ).rejects.toThrow(placement);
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

  it('passes labels centred on the scan', () => {
    expect(() => checkPlacement(scan, labels([10, -20, 30]))).not.toThrow();
  });

  it('stops labels centred elsewhere, as a qform apart from the sform places them', () => {
    expect(() => checkPlacement(scan, labels([10, -20, 31]))).toThrow(
      expect.objectContaining({ constructor: ScanError, code: 'placement' }),
    );
  });
});
