import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VOXEL_TO_SURFACE } from '../anatomy.ts';
import {
  alignInput,
  checkConformed,
  fitAffine,
  intensityNormalize,
  mat,
  topofitInput,
  type Mat4,
  type Template,
} from './preprocess.ts';
import template from './template.json';

const N = 256;
// A conformed grid: LIA, centred off the scanner origin as real scans are.
const VOX2WORLD: Mat4 = [
  [-1, 0, 0, 131.5],
  [0, 0, 1, -119.25],
  [0, -1, 0, 140.75],
  [0, 0, 0, 1],
];
// A template-to-scan world transform near the identity, as align.onnx fits on adult heads.
const AFFINE: Mat4 = [
  [1.05, 0.02, -0.01, 2.5],
  [-0.03, 0.98, 0.04, -7],
  [0.01, -0.02, 1.02, 11],
  [0, 0, 0, 1],
];
// Scrambled from 1 up: a grid shifted by a voxel changes the values, not just their offset, which
// normalisation would remove; the crop's zero padding stands apart.
const scrambled = () => ({
  data: Float32Array.from({ length: N ** 3 }, (_, i) => 1 + ((i * 7919) % 104729)),
  dims: [N, N, N],
  vox2world: VOX2WORLD,
});
const digest = (array: Float32Array) =>
  createHash('sha256')
    .update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
    .digest('hex')
    .slice(0, 16);
// Element-wise toEqual on millions of floats takes minutes; count the differences instead.
const differences = (a: Float32Array, b: Float32Array) => {
  expect(a.length).toBe(b.length);
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
};

describe('intensityNormalize', () => {
  it('divides by the k-th largest value, k = 1% of voxels + 1, and clips', () => {
    const data = intensityNormalize(
      Float32Array.from({ length: 100 }, (_, i) => i + 10),
      0.99,
    );
    // After subtracting 10, k = 2 picks 98.
    expect(data[49]).toBeCloseTo(0.5, 6);
    expect(data[99]).toBe(1);
  });

  it('divides by the maximum without a quantile', () => {
    const data = intensityNormalize(Float32Array.from([4, 6, 8]), null);
    expect([...data]).toEqual([0, 0.5, 1]);
  });
});

describe('checkConformed', () => {
  it('rejects a volume off FreeSurfer’s conformed LIA grid', () => {
    const ras = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    expect(() =>
      checkConformed({ data: new Float32Array(0), dims: [N, N, N], vox2world: ras }),
    ).toThrow('LIA');
    expect(() =>
      checkConformed({ data: new Float32Array(0), dims: [N, N, 128], vox2world: VOX2WORLD }),
    ).toThrow('256³');
  });
});

describe('alignInput', () => {
  it('samples a 2 mm RAS grid at the voxels its vox2world names', () => {
    const volume = scrambled();
    const { image, dims, vox2world } = alignInput(scrambled());
    expect(dims).toEqual([1, 128, 128, 128]);
    expect(vox2world.slice(0, 3).map((row) => row.slice(0, 3))).toEqual([
      [2, 0, 0],
      [0, 2, 0],
      [0, 0, 2],
    ]);
    const toVoxel = mat.mul(mat.inv(VOX2WORLD), vox2world);
    const expected = new Float32Array(image.length);
    for (let i = 0; i < 128; i++)
      for (let j = 0; j < 128; j++)
        for (let k = 0; k < 128; k++) {
          const [x, y, z] = mat.apply(toVoxel, [i, j, k]);
          expected[(i * 128 + j) * 128 + k] = volume.data[x + N * (y + N * z)]!;
        }
    expect(differences(image, intensityNormalize(expected, 0.99))).toBe(0);
  });
});

describe('fitAffine', () => {
  it('recovers each hemisphere’s transform from its own 12 points', () => {
    const source = template.align_source.flat();
    const right: Mat4 = mat.mul(mat.translate([-4, 3, 1]), AFFINE);
    const target = new Float32Array(source.length);
    for (let n = 0; n < 24; n++) {
      const m = n < 12 ? AFFINE : right;
      target.set([...mat.apply(m, source.slice(4 * n, 4 * n + 3)), 1], 4 * n);
    }
    const mass = Float32Array.from({ length: 24 }, (_, n) => 1 + (n % 5));
    for (const [hemi, m] of [
      ['lh', AFFINE],
      ['rh', right],
    ] as const) {
      const fitted = fitAffine(source, target, mass, hemi);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) expect(fitted[i]![j]!).toBeCloseTo(m[i]![j]!, 3);
    }
  });
});

describe('topofitInput', () => {
  const volume = scrambled();

  it.each(['lh', 'rh'] as const)(
    '%s: crops in steps of 16 at the voxels toSurface names',
    (hemi) => {
      const input = topofitInput(volume, AFFINE, hemi, template as Template);
      const [, X, Y, Z] = input.dims as [number, number, number, number];
      for (const size of [X, Y, Z]) expect(size % 16).toBe(0);
      const toVoxel = mat.mul(mat.inv(VOXEL_TO_SURFACE.map((row) => [...row])), input.toSurface);
      const expected = new Float32Array(X * Y * Z);
      let padding = 0;
      for (let x = 0; x < X; x++)
        for (let y = 0; y < Y; y++)
          for (let z = 0; z < Z; z++) {
            const n = (x * Y + y) * Z + z;
            const [i, j, k] = mat.apply(toVoxel, [x, y, z]).map(Math.round) as [
              number,
              number,
              number,
            ];
            if (input.image[n] === 0)
              padding++; // surfa pads past the hull's box
            else expected[n] = volume.data[i + N * (j + N * k)]!;
          }
      expect(padding / expected.length).toBeLessThan(0.02);
      expect(differences(input.image, intensityNormalize(expected, null))).toBe(0);
    },
  );

  // Crops of the bench port, checked equal to deepsurfer's (topofit-port), on a repeating pattern.
  it('crops where the bench port cropped', () => {
    const pattern = {
      ...volume,
      data: Float32Array.from({ length: N ** 3 }, (_, i) => (i % 251) / 4),
    };
    const crops = (['lh', 'rh'] as const).map((hemi) => {
      const { dims, image, affine, toSurface } = topofitInput(
        pattern,
        AFFINE,
        hemi,
        template as Template,
      );
      return [
        dims.join(),
        digest(image),
        digest(mat.flat32(affine)),
        digest(mat.flat32(toSurface)),
      ];
    });
    expect(crops).toEqual([
      ['1,96,160,192', '6746c2ab9b45cb5c', 'b4cd8f1bbdc8e987', '2bc09bb83accd92f'],
      ['1,112,160,192', '026b6f8740432122', 'c12e9566533a7c83', 'f725de6c97efa670'],
    ]);
  });
});
