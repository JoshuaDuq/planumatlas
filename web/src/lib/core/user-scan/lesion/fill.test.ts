import { describe, expect, it } from 'vitest';
import { filledScan, midPlane, mirroredShare, withLesion, type MidPlane } from './fill.ts';
import {
  boxVoxels,
  count,
  fillBox,
  maskOf,
  N,
  pairedBrain,
  place,
  voxel,
  type Point,
} from './lesion-test-support.ts';

const RIGHT_WHITE = 41;
const [RIGHT_ACCUMBENS, LEFT_THALAMUS, LEFT_CAUDATE, LEFT_PUTAMEN] = [58, 10, 11, 12];

/** The largest difference between the planes' normals and offsets. */
const apart = (a: MidPlane, b: MidPlane) =>
  Math.max(
    Math.abs(a.offset - b.offset),
    ...a.normal.map((n, axis) => Math.abs(n - b.normal[axis]!)),
  );

/** The mean plane of the grid's columns: right of it is i < 127.5. */
const MIDDLE: MidPlane = { normal: [-1, 0, 0], offset: -127.5 };

describe('midPlane', () => {
  const away = maskOf([190, 85, 85], [192, 87, 87]);

  it('finds a tilted plane that mirrors each left structure onto its right one, right above it', () => {
    const { codes, plane } = pairedBrain();
    expect(apart(midPlane(codes, away)!, plane)).toBeLessThan(1e-6);
  });

  it('is little moved by one displaced structure', () => {
    const { codes, plane, centres } = pairedBrain();
    const [i, j, k] = centres.get(RIGHT_ACCUMBENS)!;
    place(codes, RIGHT_WHITE, [i, j, k]);
    place(codes, RIGHT_ACCUMBENS, [i - 20, j, k]);
    const moved = midPlane(codes, away)!;
    // Least squares would move it by about 20 / 2 / 8 = 1.25 voxels at the structures' middle.
    const across = ({ normal, offset }: MidPlane) =>
      normal.reduce((sum, n) => sum + 128 * n, 0) - offset;
    expect(Math.abs(across(moved) - across(plane))).toBeLessThan(0.3);
    expect(apart(moved, plane)).toBeGreaterThan(1e-4);
  });

  it('leaves out a pair with a structure 4 voxels from the lesion, and keeps one 5 voxels from it', () => {
    const { codes, plane, centres } = pairedBrain();
    const [i, j, k] = centres.get(RIGHT_ACCUMBENS)!;
    place(codes, RIGHT_WHITE, [i, j, k]);
    const at: Point = [i, j, k - 12];
    place(codes, RIGHT_ACCUMBENS, at);
    // The structure's last voxel along k lies 3 from its centroid.
    const lesion = (gap: number) =>
      maskOf([at[0], at[1], at[2] - 3 - gap], [at[0], at[1], at[2] - 3 - gap]);
    expect(apart(midPlane(codes, lesion(4))!, plane)).toBeLessThan(1e-6);
    expect(apart(midPlane(codes, lesion(5))!, plane)).toBeGreaterThan(1e-4);
  });

  it('leaves out a pair with a structure under 200 voxels', () => {
    const { codes, plane, centres } = pairedBrain();
    const [i, j, k] = centres.get(RIGHT_ACCUMBENS)!;
    place(codes, RIGHT_WHITE, [i, j, k]);
    // 5³ = 125 voxels.
    place(codes, RIGHT_ACCUMBENS, [i, j, k - 12], 2);
    expect(apart(midPlane(codes, away)!, plane)).toBeLessThan(1e-6);
  });

  it('needs six pairs', () => {
    const { codes, plane, centres } = pairedBrain();
    const mask = new Uint8Array(N ** 3);
    for (const code of [LEFT_THALAMUS, LEFT_CAUDATE]) mask[voxel(...centres.get(code)!)] = 1;
    expect(apart(midPlane(codes, mask)!, plane)).toBeLessThan(1e-6);
    mask[voxel(...centres.get(LEFT_PUTAMEN)!)] = 1;
    expect(midPlane(codes, mask)).toBeNull();
  });
});

describe('mirroredShare', () => {
  it('is the share of the lesion’s voxels whose mirror image is lesion', () => {
    // 1,000 voxels on the left, and 200 on the right that mirror its columns 130 and 131.
    const mask = maskOf([130, 100, 100], [139, 109, 109]);
    expect(mirroredShare(mask, MIDDLE)).toBe(0);
    fillBox(mask, [124, 100, 100], [125, 109, 109]);
    expect(mirroredShare(mask, MIDDLE)).toBeCloseTo(400 / 1200, 12);
  });

  it('counts an image beyond the grid as outside the lesion', () => {
    // Mirrored across column 250, column 249 lands on 251 and column 240 on 260.
    const mask = maskOf([240, 100, 100], [251, 100, 100]);
    // Column 260 is no voxel of the next row, whose first columns are lesion.
    fillBox(mask, [0, 101, 100], [8, 101, 100]);
    expect(mirroredShare(mask, { normal: [-1, 0, 0], offset: -250 })).toBeCloseTo(3 / 21, 12);
  });
});

describe('filledScan', () => {
  // A scan linear in each axis, which trilinear interpolation reproduces between voxels. A voxel's
  // mirror image across a tilted plane through voxel (128, 128, 128) is v − n (n · v) / 15 for v from
  // there and n = (−5, 1, 2), so the scan reads there as at the voxel plus (n · v) / 3.
  const own = ([i, j, k]: Point) => i + 2 * j - k - 100;
  const opposite = ([i, j, k]: Point) =>
    own([i, j, k]) + (-5 * (i - 128) + (j - 128) + 2 * (k - 128)) / 3;
  const t1 = new Uint8Array(N ** 3);
  for (let k = 0; k < N; k++)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) t1[voxel(i, j, k)] = Math.max(0, Math.min(255, own([i, j, k])));
  const [lower, upper]: [Point, Point] = [
    [160, 124, 122],
    [168, 130, 131],
  ];
  const length = Math.sqrt(30);
  const plane: MidPlane = {
    normal: [-5 / length, 1 / length, 2 / length],
    offset: (-2 * 128) / length,
  };
  const filled = filledScan(t1, maskOf(lower, upper), plane);
  const distance = (at: Point) =>
    Math.hypot(...at.map((x, a) => Math.max(lower[a]! - x, 0, x - upper[a]!)));

  it('gives each voxel of the lesion the tissue at its mirror image', () => {
    for (const at of boxVoxels(lower, upper))
      expect(Math.abs(filled[voxel(...at)]! - opposite(at)), at.join()).toBeLessThanOrEqual(0.501);
  });

  it('fades into the scan over 4 mm outside the lesion, and changes nothing beyond', () => {
    let faded = 0;
    const around = (by: number) =>
      boxVoxels(lower.map((x) => x - by) as Point, upper.map((x) => x + by) as Point);
    for (const at of around(5)) {
      const mm = distance(at);
      if (!mm) continue;
      const share = Math.max(0, 1 - mm / 4);
      const expected = share * opposite(at) + (1 - share) * own(at);
      expect(Math.abs(filled[voxel(...at)]! - expected), at.join()).toBeLessThanOrEqual(0.501);
      if (share) faded++;
    }
    expect(faded).toBeGreaterThan(0);
    const rest = filled.slice();
    for (const at of around(5)) rest[voxel(...at)] = t1[voxel(...at)]!;
    expect(Buffer.compare(rest, t1)).toBe(0);
  });
});

describe('withLesion', () => {
  // FreeSurferColorLUT's Left-Lesion and Right-Lesion.
  const [LEFT, RIGHT] = [25, 57];
  const codes = new Uint16Array(N ** 3).fill(2);
  const labelled = (mask: Uint8Array) => withLesion(codes, mask, MIDDLE);

  it('labels each piece as a lesion of its side, and no other voxel', () => {
    const mask = maskOf([150, 100, 100], [154, 104, 104]);
    fillBox(mask, [90, 100, 100], [93, 103, 103]);
    const out = labelled(mask);
    expect([count(out, LEFT), count(out, RIGHT)]).toEqual([125, 64]);
    expect([out[voxel(150, 100, 100)], out[voxel(93, 103, 103)]]).toEqual([LEFT, RIGHT]);
    expect(count(out, 2)).toBe(N ** 3 - 125 - 64);
    expect(count(codes, 2)).toBe(N ** 3);
  });

  it('gives a piece at least 90% on one side to that side whole', () => {
    // Nine columns of ten on the right, then on the left, each row three times.
    const right = labelled(maskOf([119, 100, 100], [128, 102, 100]));
    expect([count(right, LEFT), count(right, RIGHT)]).toEqual([0, 30]);
    const left = labelled(maskOf([127, 100, 100], [136, 102, 100]));
    expect([count(left, LEFT), count(left, RIGHT)]).toEqual([30, 0]);
  });

  it('divides another piece at the plane', () => {
    // Eight columns on the right, two on the left.
    const out = labelled(maskOf([120, 100, 100], [129, 100, 100]));
    expect([...out.subarray(voxel(119, 100, 100), voxel(131, 100, 100))]).toEqual([
      2,
      ...Array.from({ length: 8 }, () => RIGHT),
      LEFT,
      LEFT,
      2,
    ]);
  });

  it('takes voxels that share an edge and no face as two pieces', () => {
    // Joined, the two columns on the left would be 2 of 20 and go to the right.
    const mask = maskOf([110, 100, 100], [127, 100, 100]);
    fillBox(mask, [128, 101, 100], [129, 101, 100]);
    const out = labelled(mask);
    expect([count(out, LEFT), count(out, RIGHT)]).toEqual([2, 18]);
  });
});
