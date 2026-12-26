import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { test } from 'vitest';
import { readRepoJson, repoRoot } from '../../../../test/repo.ts';
import type { Manifest, RegisteredSpace } from '../../types/index.ts';
import { carryImage, carryVolume } from './carry.ts';
import { nativeSpace, placeNative } from '../coordinates/spaces.ts';
import { invertField, nativeInverse } from './inverse-field.ts';
import type { InverseField } from './inverse-field.ts';
import { volumeOf } from './nifti.ts';
import type { NiftiImage } from './nifti.ts';

const models = 'public/models/cdmd/';
const { field: record } = readRepoJson<Manifest>(`${models}manifest.json`).coordinate_spaces!
  .spaces[0] as RegisteredSpace;
const bytes = gunzipSync(readFileSync(resolve(repoRoot, models, record.file)));
const inverse = invertField(
  record,
  new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
);
// Two vertices of this brain: one inside it, one far beyond any template.
const cortex = {
  left: { pial: Float32Array.of(-30, -20, 50), white: Float32Array.of(-28, -20, 45) },
  right: { pial: Float32Array.of(400, 0, 0), white: Float32Array.of(400, 0, 0) },
};

const shape: [number, number, number] = [101, 121, 101];
const voxels = shape[0] * shape[1] * shape[2];

/** A template map with a volume per function of the voxel index. */
function image(values: ((i: number) => number)[], origin = -100): NiftiImage {
  // Sheared, so a voxel's edges are not its affine's diagonal.
  const voxelToWorld = [
    [2, 0.5, 0, origin],
    [0, 2, 0, origin - 20],
    [0, 0, 2, origin + 20],
    [0, 0, 0, 1],
  ];
  return {
    shape,
    voxelToWorld,
    volumes: values.map((value) => Float32Array.from({ length: voxels }, (_, i) => value(i))),
    secondsPerVolume: values.length > 1 ? 2 : null,
    intent: 0,
    description: '',
  };
}

test('a carried map says its grid, its voxel edges, its range and how much of the cortex it reaches', () => {
  const { map, summary } = carryImage(
    { ...image([(i) => (i % 7) - 3]), xform: 3 },
    0,
    inverse,
    cortex,
  );
  assert.deepEqual(summary.shape, [101, 121, 101]);
  assert.deepEqual(summary.voxelMm, [2, Math.hypot(0.5, 2), 2]);
  assert.deepEqual(summary.range, [-3, 3]);
  assert.equal(summary.binary, false);
  assert.equal(summary.volumes, 1);
  assert.equal(summary.secondsPerVolume, null);
  assert.equal(summary.xform, 3);
  assert.equal(summary.cortexCovered, 0.5);
  assert.ok(Number.isFinite(map.cortex.left[0]!));
  assert.ok(Number.isNaN(map.cortex.right[0]!));
  assert.equal(map.volume.length, 2 * map.grid.shape[0] * map.grid.shape[1] * map.grid.shape[2]);
});

test('a map of zeros and ones is a mask; NaN does not count against it', () => {
  const { summary } = carryImage(
    image([(i) => (i < 1000 ? Number.NaN : i % 2)]),
    0,
    inverse,
    cortex,
  );
  assert.equal(summary.binary, true);
  assert.deepEqual(summary.range, [0, 1]);
});

test('a map with nothing to draw, or nowhere near the brain, is refused', () => {
  assert.throws(
    () => carryImage(image([() => Number.NaN]), 0, inverse, cortex),
    /no finite values/,
  );
  assert.throws(() => carryImage(image([() => 0]), 0, inverse, cortex), /only zeros/);
  assert.throws(
    () => carryImage(image([() => 1], 5000), 0, inverse, cortex),
    /does not reach the brain/,
  );
});

test('a series is summarised over every volume and carries the volume asked for', () => {
  const series = image([() => 0, () => 4, () => -2]);
  const { map, summary } = carryImage(series, 1, inverse, cortex);
  assert.deepEqual(summary.range, [-2, 4]);
  assert.equal(summary.binary, false);
  assert.equal(summary.volumes, 3);
  assert.equal(summary.secondsPerVolume, 2);
  assert.ok(Math.abs(map.cortex.left[0]! - 4) < 1e-6);
  const last = carryVolume(volumeOf(series, 2), inverse, cortex);
  assert.ok(Math.abs(last.cortex.left[0]! + 2) < 1e-6);
});

test('a series reaches the cortex its voxels reach in any volume, and is refused only when none does', () => {
  // An empty first volume is shown as it is, not refused.
  const late = carryImage(image([() => 0, () => 3]), 0, inverse, cortex);
  assert.ok(Number.isNaN(late.map.cortex.left[0]!));
  assert.equal(late.summary.cortexCovered, 0.5);
  assert.throws(
    () => carryImage(image([() => 0, () => 1], 5000), 0, inverse, cortex),
    /does not reach the brain/,
  );
});

test('a series cannot combine interpolation weights from different volumes to reach the cortex or cuts', () => {
  const local: InverseField = {
    origin: [0, 0, 0],
    shape: [2, 2, 2],
    spacing: 1,
    map: (points, count, out) => out.set(points.subarray(0, 3 * count)),
  };
  const series: NiftiImage = {
    shape: [2, 2, 2],
    voxelToWorld: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
    volumes: [Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0), Float32Array.of(0, 1, 0, 0, 0, 1, 0, 0)],
    secondsPerVolume: 1,
    intent: 0,
    description: '',
  };
  // At every depth the vertex gives each of the four columns ¼ of the weight.
  const side = { pial: Float32Array.of(0.5, 0.5, 0), white: Float32Array.of(0.5, 0.5, 1) };
  const surfaces = { left: side, right: side };
  assert.equal(carryImage(series, 0, local, surfaces).summary.cortexCovered, 0);

  // Just within the affine tolerance at x = 0, the first column has weight
  // (1 + 5e-7) × (0.5 − 1.2e-7) > ½. The other column has a tiny negative weight.
  series.voxelToWorld[0]![3] = 5e-7;
  series.voxelToWorld[1]![3] = -0.50000012;
  const edge = { pial: Float32Array.of(0, 0, 0), white: Float32Array.of(0, 0, 1) };
  assert.equal(carryImage(series, 0, local, { left: edge, right: edge }).summary.cortexCovered, 1);

  // Shift the voxel centres so the only cut samples inside the image are also midway.
  series.voxelToWorld[0]![3] = series.voxelToWorld[1]![3] = 0.5;
  assert.throws(() => carryImage(series, 0, local, cortex), /does not reach the brain/);
  // The second volume alone now supplies half the weight.
  series.volumes[1]![0] = 1;
  assert.doesNotThrow(() => carryImage(series, 0, local, cortex));
});

test('a series counts each vertex read together by the volume that reaches it', () => {
  const local: InverseField = {
    origin: [0, 0, 0],
    shape: [4, 2, 2],
    spacing: 1,
    map: (points, count, out) => out.set(points.subarray(0, 3 * count)),
  };
  // Volume v has values only at x = v, so no volume reaches x = 3.
  const column = (x: number) => Float32Array.from({ length: 16 }, (_, i) => Number(i % 4 === x));
  const series: NiftiImage = {
    shape: [4, 2, 2],
    voxelToWorld: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
    volumes: [column(0), column(1), column(2)],
    secondsPerVolume: 1,
    intent: 0,
    description: '',
  };
  const at = (...xs: number[]) => {
    const points = Float32Array.from(xs.flatMap((x) => [x, 0, 0]));
    return { pial: points, white: points };
  };
  const surfaces = { left: at(2, 0, 3, 1), right: at(3, 3, 1, 3) };
  assert.equal(carryImage(series, 0, local, surfaces).summary.cortexCovered, 4 / 8);
});

test('a later volume can reach only the cut grid, at its Float32 half-weight boundary', () => {
  const local: InverseField = {
    origin: [0, 0, 0],
    shape: [3, 3, 3],
    spacing: 1,
    map: (points, count, out) => out.set(points.subarray(0, 3 * count)),
  };
  const series: NiftiImage = {
    shape: [2, 2, 2],
    voxelToWorld: [
      [1, 0, 0, 1.5 + 1e-8],
      [0, 1, 0, 1],
      [0, 0, 1, 1],
      [0, 0, 0, 1],
    ],
    volumes: [new Float32Array(8), Float32Array.of(0, 0, 0, 0, 0, 0, 0, 1)],
    secondsPerVolume: 1,
    intent: 0,
    description: '',
  };
  // Only the last grid centre (2, 2, 2) reaches the second volume's valued voxel.
  const { map, summary } = carryImage(series, 0, local, cortex);
  assert.equal(summary.cortexCovered, 0);
  assert.ok(map.volume.every((value) => value === 0));
  series.voxelToWorld[0]![3] = 1.5 + 1e-7;
  assert.throws(() => carryImage(series, 0, local, cortex), /does not reach the brain/);
});

test('on the MNI template a map in its own space lands where the scale puts it, with no field', () => {
  const native = nativeSpace(
    readRepoJson<Manifest>('public/models/mni152/manifest.json').coordinate_spaces,
  )!;
  // A 4 mm ball at MNI (−42, 22, 6) on a 1 mm template grid.
  const peak = [-42, 22, 6];
  const grid: [number, number, number] = [61, 61, 61];
  const origin = peak.map((value) => value - 30);
  const map = {
    shape: grid,
    voxelToWorld: [
      [1, 0, 0, origin[0]!],
      [0, 1, 0, origin[1]!],
      [0, 0, 1, origin[2]!],
      [0, 0, 0, 1],
    ],
    data: Float32Array.from({ length: 61 ** 3 }, (_, n) =>
      Math.hypot((n % 61) - 30, (Math.floor(n / 61) % 61) - 30, Math.floor(n / 3721) - 30) <= 4
        ? 1
        : 0,
    ),
    intent: 0,
    description: '',
  };
  const { grid: placed, volume } = carryVolume(map, nativeInverse(native), {
    left: { pial: new Float32Array(), white: new Float32Array() },
    right: { pial: new Float32Array(), white: new Float32Array() },
  });
  const sum = [0, 0, 0];
  let count = 0;
  const [nx, ny] = placed.shape;
  for (let n = 0; n < volume.length / 2; n++) {
    if (!(volume[2 * n + 1]! >= 0.5 && volume[2 * n]! / volume[2 * n + 1]! > 0.5)) continue;
    const at = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / (nx * ny))];
    at.forEach((index, axis) => (sum[axis]! += placed.origin[axis]! + index * placed.spacing));
    count++;
  }
  const centre = sum.map((value) => value / count);
  const wanted = placeNative(native, peak as [number, number, number])!;
  // The ball is drawn at 0.9 of its size, about its own centre.
  assert.ok(Math.abs(count - (4 / 3) * Math.PI * (4 * 0.9) ** 3) < 40, String(count));
  centre.forEach((value, axis) => assert.ok(Math.abs(value - wanted[axis]!) < 0.5, String(centre)));
});
