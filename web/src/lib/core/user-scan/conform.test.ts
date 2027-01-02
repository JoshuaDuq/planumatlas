import { describe, expect, it } from 'vitest';
import {
  FLOOR_SHARE,
  resample,
  scanBytes,
  scanFloor,
  toBytes,
  WHITE_MATTER_BYTE,
} from './conform.ts';
import { ScanError } from './scan-error.ts';
import type { Dims } from './mesh.ts';

const DIMS: Dims = [4, 4, 4];
const IDENTITY = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];
// A field linear in each axis, which trilinear interpolation reproduces exactly between voxels.
const field = (x: number, y: number, z: number) => 1 + x + 10 * y + 100 * z;
const source = Float32Array.from({ length: 64 }, (_, n) => field(n % 4, (n >> 2) % 4, n >> 4));
const value = (data: Float32Array, i: number, j: number, k: number) => data[i + 4 * (j + 4 * k)];

describe('resample', () => {
  it('samples the source at each target voxel centre, in world millimetres', () => {
    const shifted = [
      [1, 0, 0, 0.5],
      [0, 1, 0, 0.25],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    const out = resample(
      source,
      { dims: DIMS, voxelToWorld: IDENTITY },
      { dims: DIMS, voxelToWorld: shifted },
    );
    expect(value(out, 1, 1, 2)).toBeCloseTo(field(1.5, 1.25, 2), 4);
    // A corner beyond the source weighs as 0, as scipy's mode='grid-constant' does.
    expect(value(out, 3, 1, 2)).toBeCloseTo(field(3, 1.25, 2) * 0.5, 4);
  });

  it('follows each grid’s orientation: a flipped, permuted target reads the mirrored voxel', () => {
    // Target i runs down source x, j along source z, k along source y.
    const lia = [
      [-1, 0, 0, 3],
      [0, 0, 1, 0],
      [0, 1, 0, 0],
      [0, 0, 0, 1],
    ];
    const out = resample(
      source,
      { dims: DIMS, voxelToWorld: IDENTITY },
      { dims: DIMS, voxelToWorld: lia },
    );
    expect(value(out, 0, 1, 2)).toBe(field(3, 2, 1));
    expect(value(out, 3, 0, 3)).toBe(field(0, 3, 0));
  });
});

describe('resample, of a volume whose background is not a number', () => {
  it('counts a corner without a value as 0, as one outside the volume', () => {
    const dims: Dims = [4, 1, 1];
    const millimetre = (x: number) => ({
      dims,
      voxelToWorld: [
        [1, 0, 0, x],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
      ],
    });
    const masked = Float32Array.of(NaN, 100, 100, NaN);
    const zeroed = Float32Array.of(0, 100, 100, 0);
    // Half a voxel over: each sample lies between two voxels.
    const shifted = resample(masked, millimetre(0), millimetre(0.5));
    expect([...shifted]).toEqual([...resample(zeroed, millimetre(0), millimetre(0.5))]);
    expect([...shifted]).toEqual([50, 100, 50, 0]);
  });
});

describe('toBytes', () => {
  it('scales the white voxels’ median to the white-matter byte, clipping and zeroing the rest', () => {
    const values = Float32Array.of(100, 200, 300, 2000, -5, Number.NaN, 150);
    const white = (voxel: number) => voxel < 3 || voxel === 4;
    expect([...toBytes(values, white)]).toEqual([
      WHITE_MATTER_BYTE / 2,
      WHITE_MATTER_BYTE,
      (WHITE_MATTER_BYTE * 3) / 2,
      255,
      0,
      0,
      Math.round((WHITE_MATTER_BYTE * 3) / 4),
    ]);
  });
});

describe('scanBytes', () => {
  // Four voxels of a scan, on labels' grid one voxel wider at each end; the last two are white matter.
  const grid = (dims: Dims, x: number) => ({
    dims,
    voxelToWorld: [
      [1, 0, 0, x],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
    ],
  });
  const read = (scan: Float32Array) =>
    scanBytes(scan, grid([4, 1, 1], 0), grid([6, 1, 1], -1), (voxel) => voxel >= 3);
  const bytes = (scan: Float32Array) => [...read(scan).bytes];
  const scan = Float32Array.of(0, 100, 200, 200);

  it('reads the scan on the labels’ grid, outside it as no signal', () => {
    expect(bytes(scan)).toEqual([
      0,
      0,
      WHITE_MATTER_BYTE / 2,
      WHITE_MATTER_BYTE,
      WHITE_MATTER_BYTE,
      0,
    ]);
  });

  it('reads a scan offset above 0 as the scan: its minimum is no signal', () => {
    expect(bytes(scan.map((value) => value + 1000))).toEqual(bytes(scan));
    expect(read(scan.map((value) => value + 1000)).zero).toBe(1000);
    expect(read(scan).zero).toBe(0);
  });

  it('reads a scan whose white matter lies below 0 as the scan, outside it as no signal', () => {
    expect(bytes(scan.map((value) => value - 1000))).toEqual(bytes(scan));
  });

  it('reads a scan offset below 0 whose white matter lies above it as the scan', () => {
    expect(bytes(scan.map((value) => value - 150))).toEqual(bytes(scan));
    expect(read(scan.map((value) => value - 150)).zero).toBe(-150);
  });

  it('counts a voxel without a value as 0, as resample does: a NaN background is no offset', () => {
    expect(bytes(Float32Array.of(Number.NaN, 100, 200, 200))).toEqual(bytes(scan));
  });

  it('reads a scan with a NaN background offset above 0 from its floor, and says the background may be hidden', () => {
    const masked = Float32Array.of(Number.NaN, 0, 200, 200);
    const offset = masked.map((value) => value + 1000);
    expect(bytes(offset)).toEqual(bytes(masked));
    expect(read(offset).backgroundHidden).toBe(true);
    expect(read(masked).backgroundHidden).toBe(false);
    // Without NaN, the floor is the scan's own.
    expect(read(scan.map((value) => value + 1000)).backgroundHidden).toBe(false);
  });

  it('says the background may be hidden where a standardised scan leaves it at 0', () => {
    // A brain of 8 voxels standardised to mean 0, in 12 of background.
    const brain = [-2, -1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    const wide = (scan: number[]) => {
      const dims: Dims = [scan.length, 1, 1];
      return scanBytes(
        Float32Array.from(scan),
        grid(dims, 0),
        grid(dims, 0),
        (v) => v > 1 && v < 8,
      );
    };
    const standardised = wide([...brain, ...Array<number>(12).fill(0)]);
    // 0 lies between the darkest tissue and the white matter.
    expect(standardised.bytes[10]).toBeGreaterThan(standardised.bytes[1]!);
    expect(standardised.backgroundHidden).toBe(true);
    // Zeros are a background above a fifth of the voxels.
    const filled = [...brain, ...Array<number>(9).fill(0.5)];
    const of = (zeros: number) =>
      wide([...filled.slice(0, 20 - zeros), ...Array<number>(zeros).fill(0)]).backgroundHidden;
    expect([of(3), of(5)]).toEqual([false, true]);
    // A brain cut out of 0 and resampled rings below it by a few percent of the white matter.
    expect(
      wide([-3, 50, 100, 100, 100, 100, 100, 100, ...Array<number>(12).fill(0)]).backgroundHidden,
    ).toBe(false);
    // A few voxels at 0 are tissue, and a scan whose background holds its least value hides none.
    expect(wide([...brain, 0, ...Array<number>(11).fill(-2)]).backgroundHidden).toBe(false);
    expect(wide([...brain.map((v) => v + 2), ...Array<number>(12).fill(0)]).backgroundHidden).toBe(
      false,
    );
  });

  it('keeps 0 as no signal where the scan reaches below it by no more than 1% of the white matter', () => {
    // Ringing below 0, as in CDMD sub_013 as acquired.
    expect(bytes(Float32Array.of(-1, 100, 200, 200))).toEqual(bytes(scan));
  });

  it('refuses a scan whose white matter is no brighter than its floor', () => {
    expect(() => read(Float32Array.of(200, 200, 0, 0))).toThrow(
      expect.objectContaining({ constructor: ScanError, code: 'input' }),
    );
    expect(() => read(Float32Array.of(Number.NaN, Number.NaN, Number.NaN, Number.NaN))).toThrow(
      expect.objectContaining({ constructor: ScanError, code: 'input' }),
    );
  });
});

describe('scanFloor', () => {
  // A fixed sequence of values of both signs and NaN, as a scan's voxels might hold.
  const values = Float32Array.from({ length: 4000 }, (_, n) =>
    n % 97 === 0 ? Number.NaN : ((n * 7919) % 4001) * 0.37 - 300,
  );
  const sorted = [...values].filter((value) => value === value).sort((a, b) => a - b);

  it('is the value FLOOR_SHARE of the values lie below, NaN left out', () => {
    expect(scanFloor(values)).toBe(sorted[Math.floor(FLOOR_SHARE * sorted.length)]);
    expect(scanFloor(Float32Array.of(-0, 0, 5))).toBe(-0);
  });

  it('moves with a constant added to every value', () => {
    expect(scanFloor(values.map((value) => value + 1024))).toBe(scanFloor(values) + 1024);
  });
});
