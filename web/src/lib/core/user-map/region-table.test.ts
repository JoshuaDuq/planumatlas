import { expect, test } from 'vitest';
import { regionCourse } from './course.ts';
import { nativeInverse } from './inverse-field.ts';
import type { NiftiImage } from './nifti.ts';
import { regionTable } from './region-table.ts';

// Template millimetres are this brain's own, so a point reads the map where it lies.
const inverse = nativeInverse({
  scale: 1,
  template_to_surface_ras_mm: [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ],
  bounds_ras_mm: [
    [-100, -100, -100],
    [100, 100, 100],
  ],
});

// A 2 mm grid whose outermost centres lie at x = −40 and x = 0, y and z = ±5.
const shape: [number, number, number] = [21, 6, 6];
const voxels = shape[0] * shape[1] * shape[2];
const x = (i: number) => -40 + 2 * (i % shape[0]);
function image(values: ((i: number) => number)[]): NiftiImage {
  return {
    shape,
    voxelToWorld: [
      [2, 0, 0, -40],
      [0, 2, 0, -5],
      [0, 0, 2, -5],
      [0, 0, 0, 1],
    ],
    volumes: values.map((value) => Float32Array.from({ length: voxels }, (_, i) => value(i))),
    secondsPerVolume: 2,
    intent: 0,
    description: '',
  };
}
/** Points along x at y = z = 0. */
const row = (from: number, to: number) =>
  Float32Array.from({ length: 3 * (to - from + 1) }, (_, n) => (n % 3 ? 0 : from + n / 3));

// Linear and never zero, so each point reads its own x − 100.
const linear = (i: number) => x(i) - 100;
const inside = row(-10, -1);
// x = 0 lies on the outermost centres; 1 to 4 lie beyond them.
const straddling = row(-3, 4);
const odd = row(-5, -1);
const none = new Float32Array(0);

test('a map’s mean, population SD and median are over each region’s points with a value', () => {
  const table = regionTable(image([linear]), inverse, [inside, straddling, odd, none]);
  expect([...table.points]).toEqual([10, 8, 5, 0]);
  expect([...table.counts]).toEqual([10, 4, 5, 0]);
  // −110 … −101: divisor n, as numpy's std and nilearn's standard_deviation strategy.
  expect(table.means[0]).toBeCloseTo(-105.5, 12);
  expect(table.spread!.sd[0]).toBeCloseTo(Math.sqrt((10 ** 2 - 1) / 12), 12);
  expect(table.spread!.median[0]).toBeCloseTo(-105.5, 12);
  // Only the four points in the map count: −103 … −100, not diluted by the four beyond it.
  expect(table.means[1]).toBeCloseTo(-101.5, 12);
  expect(table.spread!.median[1]).toBeCloseTo(-101.5, 12);
  expect(table.spread!.median[2]).toBeCloseTo(-103, 12);
  // A region without points has no value, not 0.
  expect(table.means[3]).toBeNaN();
  expect(table.spread!.sd[3]).toBeNaN();
  expect(table.spread!.median[3]).toBeNaN();
});

test('a series gives each region’s course, volume by volume, and no spread', () => {
  const series = image([linear, () => 0, (i) => 2 * linear(i) * (i % 7 ? 1 : Number.NaN)]);
  const regions = [inside, straddling, odd];
  const table = regionTable(series, inverse, regions);
  expect(table.volumes).toBe(3);
  expect(table.spread).toBeNull();
  for (const [r, points] of regions.entries()) {
    const course = regionCourse(series, inverse, points);
    const cells = table.means.subarray(3 * r, 3 * r + 3);
    // The course keeps float32: the same sums, rounded.
    expect(Array.from(cells, Math.fround)).toEqual([...course.means]);
    expect([...table.counts.subarray(3 * r, 3 * r + 3)]).toEqual([...course.counts]);
  }
  // An all-zero volume has no value anywhere.
  expect(table.counts[1]).toBe(0);
  expect(table.means[1]).toBeNaN();
});
