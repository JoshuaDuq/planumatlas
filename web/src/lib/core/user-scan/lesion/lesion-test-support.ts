// What the lesion's tests share: boxes on the conformed grid, and a brain whose paired structures
// mirror each other across a known plane.
import { SIDE } from './outline.ts';
import type { MidPlane } from './fill.ts';

export const N = 256;
export type Point = [number, number, number];

/** A conformed voxel's index: i runs left, j inferior and k anterior, i fastest. */
export const voxel = (i: number, j: number, k: number) => i + N * (j + N * k);

/** Voxels to scanner RAS on a scan whose centre lies at (3, −4, 5) mm. */
export const CONFORMED = [
  [-1, 0, 0, 131],
  [0, 0, 1, -132],
  [0, -1, 0, 133],
  [0, 0, 0, 1],
];

/** Every voxel from `lower` to `upper`, both included. */
export function* boxVoxels(lower: Point, upper: Point): Generator<Point> {
  for (let k = lower[2]; k <= upper[2]; k++)
    for (let j = lower[1]; j <= upper[1]; j++)
      for (let i = lower[0]; i <= upper[0]; i++) yield [i, j, k];
}

export function fillBox<T extends Uint8Array | Uint16Array>(
  volume: T,
  lower: Point,
  upper: Point,
  value = 1,
): T {
  for (let k = lower[2]; k <= upper[2]; k++)
    for (let j = lower[1]; j <= upper[1]; j++)
      volume.fill(value, voxel(lower[0], j, k), voxel(upper[0], j, k) + 1);
  return volume;
}

export const maskOf = (lower: Point, upper: Point) => fillBox(new Uint8Array(N ** 3), lower, upper);

export function count(volume: Uint8Array | Uint16Array, value = 1) {
  let found = 0;
  for (const v of volume) if (v === value) found++;
  return found;
}

/** The place in the network's box of a conformed voxel: C order over right, anterior and superior. */
export const placeInBox = ([i, j, k]: Point, [right, anterior, superior]: Point) =>
  ((N - 1 - i - right) * SIDE + (k - anterior)) * SIDE + (N - 1 - j - superior);

/** A structure as a cube of `radius` voxels about its centroid. */
export const place = (codes: Uint16Array, code: number, [i, j, k]: Point, radius = 3) =>
  fillBox(codes, [i - radius, j - radius, k - radius], [i + radius, j + radius, k + radius], code);

const PIVOT = 128;
const STRUCTURES: readonly [left: number, right: number, from: Point][] = [
  [10, 49, [27, 0, 0]],
  [11, 50, [27, 18, 0]],
  [12, 51, [27, -18, 0]],
  [13, 52, [27, 0, 18]],
  [17, 53, [27, 0, -18]],
  [18, 54, [45, 0, 0]],
  [26, 58, [45, 18, 0]],
  [28, 60, [45, 0, 18]],
];

/** The labelled box of `pairedBrain`. */
export const BRAIN: readonly [Point, Point] = [
  [60, 80, 80],
  [195, 175, 175],
];

/**
 * A box of white matter around eight pairs of deep structures, each right one the mirror image of
 * its left one across the plane through voxel (128, 128, 128) with `normal`. The default plane is
 * tilted by 19.5°, and takes multiples of 9 to whole voxels.
 */
export function pairedBrain(normal: Point = [-4, 1, 1]) {
  const codes = fillBox(new Uint16Array(N ** 3), ...BRAIN, 41);
  fillBox(codes, [PIVOT, BRAIN[0][1], BRAIN[0][2]], BRAIN[1], 2);
  const squared = normal.reduce((sum, n) => sum + n * n, 0);
  const centres = new Map<number, Point>();
  for (const [left, right, from] of STRUCTURES) {
    const across = normal.reduce((sum, n, a) => sum + n * from[a]!, 0);
    centres.set(left, from.map((x) => PIVOT + x) as Point);
    centres.set(
      right,
      from.map((x, a) => PIVOT + x - (2 * across * normal[a]!) / squared) as Point,
    );
  }
  for (const [code, centre] of centres) place(codes, code, centre);
  const length = Math.sqrt(squared);
  const plane: MidPlane = {
    normal: normal.map((n) => n / length) as Point,
    offset: (PIVOT * normal.reduce((sum, n) => sum + n, 0)) / length,
  };
  return { codes, plane, centres };
}
