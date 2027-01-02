// The reader's T1 on the labels' grid, as the bytes the MRI texture takes.
import type { Dims } from './mesh.ts';
import { ScanError } from './scan-error.ts';

export interface Grid {
  dims: Dims;
  /** Voxel indices to world millimetres, row-major 4×4. */
  voxelToWorld: readonly (readonly number[])[];
}

/** Whether two volumes share a grid: shape, and voxels to world within a header's precision. */
export const sameGrid = (
  a: { shape: readonly number[]; voxelToWorld: readonly (readonly number[])[] },
  b: { shape: readonly number[]; voxelToWorld: readonly (readonly number[])[] },
) =>
  a.shape.join() === b.shape.join() &&
  a.voxelToWorld.every((row, r) =>
    row.every((value, c) => Math.abs(value - b.voxelToWorld[r]![c]!) < 1e-4),
  );

export function invert(m: readonly (readonly number[])[]): number[][] {
  const [a, b, c] = m as number[][];
  const det =
    a![0]! * (b![1]! * c![2]! - b![2]! * c![1]!) -
    a![1]! * (b![0]! * c![2]! - b![2]! * c![0]!) +
    a![2]! * (b![0]! * c![1]! - b![1]! * c![0]!);
  if (!det || !Number.isFinite(det)) throw new Error('The affine is singular');
  const r = [
    [
      b![1]! * c![2]! - b![2]! * c![1]!,
      a![2]! * c![1]! - a![1]! * c![2]!,
      a![1]! * b![2]! - a![2]! * b![1]!,
    ],
    [
      b![2]! * c![0]! - b![0]! * c![2]!,
      a![0]! * c![2]! - a![2]! * c![0]!,
      a![2]! * b![0]! - a![0]! * b![2]!,
    ],
    [
      b![0]! * c![1]! - b![1]! * c![0]!,
      a![1]! * c![0]! - a![0]! * c![1]!,
      a![0]! * b![1]! - a![1]! * b![0]!,
    ],
  ].map((row) => row.map((v) => v / det));
  const t = [a![3]!, b![3]!, c![3]!];
  return r.map((row) => [...row, -(row[0]! * t[0]! + row[1]! * t[1]! + row[2]! * t[2]!)]);
}

/** Target voxel indices to source voxel indices, the first three rows of the 4×4. */
export function targetToSource(source: Grid, target: Grid): number[][] {
  const inv = invert(source.voxelToWorld);
  const t = target.voxelToWorld;
  return [0, 1, 2].map((r) =>
    [0, 1, 2, 3].map(
      (c) =>
        inv[r]![0]! * t[0]![c]! +
        inv[r]![1]! * t[1]![c]! +
        inv[r]![2]! * t[2]![c]! +
        (c === 3 ? inv[r]![3]! : 0),
    ),
  );
}

/**
 * The source sampled at each target voxel centre by trilinear interpolation, as scipy's
 * map_coordinates(order=1, mode='grid-constant', cval=0): corners outside the source count as 0. So does a
 * corner without a value, so a background of NaN does not take the brain's outermost voxels.
 */
export function resample(data: ArrayLike<number>, source: Grid, target: Grid): Float32Array {
  const [sx, sy, sz] = source.dims;
  const [tx, ty, tz] = target.dims;
  const m = targetToSource(source, target);
  const at = (x: number, y: number, z: number) => {
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return 0;
    const value = data[x + sx * (y + sy * z)]!;
    return value === value ? value : 0;
  };
  const out = new Float32Array(tx * ty * tz);
  let n = 0;
  for (let k = 0; k < tz; k++)
    for (let j = 0; j < ty; j++)
      for (let i = 0; i < tx; i++, n++) {
        const x = m[0]![0]! * i + m[0]![1]! * j + m[0]![2]! * k + m[0]![3]!;
        const y = m[1]![0]! * i + m[1]![1]! * j + m[1]![2]! * k + m[1]![3]!;
        const z = m[2]![0]! * i + m[2]![1]! * j + m[2]![2]! * k + m[2]![3]!;
        if (x <= -1 || y <= -1 || z <= -1 || x >= sx || y >= sy || z >= sz) continue;
        const x0 = Math.floor(x),
          y0 = Math.floor(y),
          z0 = Math.floor(z);
        const fx = x - x0,
          fy = y - y0,
          fz = z - z0;
        const c00 = at(x0, y0, z0) * (1 - fx) + at(x0 + 1, y0, z0) * fx;
        const c10 = at(x0, y0 + 1, z0) * (1 - fx) + at(x0 + 1, y0 + 1, z0) * fx;
        const c01 = at(x0, y0, z0 + 1) * (1 - fx) + at(x0 + 1, y0, z0 + 1) * fx;
        const c11 = at(x0, y0 + 1, z0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1, z0 + 1) * fx;
        out[n] = (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz;
      }
  return out;
}

/**
 * What white matter reads in CDMD sub_013's orig.mgz (its median under aseg's cerebral white matter),
 * the scan the cortex intensity range and the MRI window are set on.
 */
export const WHITE_MATTER_BYTE = 144;

/**
 * The share of a scan's values below its floor (`scanFloor`). Background, the zero a mask or
 * defacing leaves, or noise about either fills far more of a head scan; ringing or an outlier, less.
 */
export const FLOOR_SHARE = 0.01;

/** The share of a scan's voxels at exactly 0 that is a background and no tissue crossing 0. */
const ZERO_SHARE = 0.2;
/** How far below 0 such a scan's floor lies, in its white matter's signal: resampling a cut-out brain rings by less. */
const RINGING_SHARE = 0.1;

/**
 * The value `FLOOR_SHARE` of the scan's values lie below, NaN left out: one voxel's value, so a
 * scan offset by a constant has its floor offset by the same constant. Selected exactly on the
 * float32 bits, ordered as their values, 16 bits at a time.
 */
export function scanFloor(scan: Float32Array): number {
  const bits = new Uint32Array(scan.buffer, scan.byteOffset, scan.length);
  const key = (b: number) => (b & 0x80000000 ? ~b : b | 0x80000000) >>> 0;
  const counts = new Uint32Array(0x10000);
  let finite = 0;
  for (let i = 0; i < scan.length; i++)
    if (scan[i] === scan[i]) {
      counts[key(bits[i]!) >>> 16]!++;
      finite++;
    }
  if (!finite) throw new ScanError('input');
  let rank = Math.floor(FLOOR_SHARE * finite);
  const select = () => {
    let at = 0;
    while (rank >= counts[at]!) rank -= counts[at++]!;
    return at;
  };
  const high = select();
  counts.fill(0);
  for (let i = 0; i < scan.length; i++)
    if (scan[i] === scan[i] && key(bits[i]!) >>> 16 === high) counts[key(bits[i]!) & 0xffff]!++;
  const floor = ((high << 16) | select()) >>> 0;
  return new Float32Array(
    Uint32Array.of(floor & 0x80000000 ? floor & 0x7fffffff : ~floor).buffer,
  )[0]!;
}

/**
 * The reader's scan on the labels' grid as bytes (`toBytes`), in proportion to the signal above the
 * scan's background. A magnitude image's background is 0. The scan is read as one where its floor
 * lies at 0: no further below it than 1% of the white matter's signal above the floor, as noise or
 * ringing reach, and no brighter than half the white matter, as a masked background's cerebrospinal
 * fluid reads. Then 0 is no signal, or the minimum where the scan never reaches 0, a voxel without a
 * value counting as 0. Otherwise the floor is no signal, so a scan offset by a constant reads as the
 * scan. A scan whose white matter is not brighter than its floor is refused (`input`).
 *
 * `zero` is the value read as no signal. `backgroundHidden`: the floor is no signal, and some voxels
 * hold no value or over `ZERO_SHARE` hold 0. Where those are the background, the floor is the dimmest
 * tissue's, and a background of 0 reads above it.
 */
export function scanBytes(
  scan: Float32Array,
  source: Grid,
  target: Grid,
  white: (voxel: number) => boolean,
): { bytes: Uint8Array; zero: number; backgroundHidden: boolean } {
  const values = resample(scan, source, target);
  const lowered = (by: number) =>
    resample(
      scan.map((value) => value - by),
      source,
      target,
    );
  const inWhite: number[] = [];
  for (let i = 0; i < values.length; i++) if (white(i)) inWhite.push(values[i]!);
  inWhite.sort((a, b) => a - b);
  const floor = scanFloor(scan);
  const signal = inWhite[inWhite.length >> 1]! - floor;
  if (!(signal > 0)) throw new ScanError('input');
  let minimum = Infinity;
  for (const value of scan) minimum = Math.min(minimum, value === value ? value : 0);
  if (floor < -signal / 100 || floor > signal)
    return {
      bytes: toBytes(lowered(floor), white),
      zero: floor,
      backgroundHidden:
        scan.some((v) => v !== v) ||
        (floor < -signal * RINGING_SHARE &&
          scan.reduce((zeros, v) => zeros + Number(v === 0), 0) > ZERO_SHARE * scan.length),
    };
  return {
    bytes: toBytes(minimum > 0 ? lowered(minimum) : values, white),
    zero: Math.max(minimum, 0),
    backgroundHidden: false,
  };
}

/**
 * Bytes proportional to signal, scaled so the median of the `white` voxels reads WHITE_MATTER_BYTE;
 * brighter than 255 is clipped, and NaN and negative values become 0.
 */
export function toBytes(values: Float32Array, white: (voxel: number) => boolean): Uint8Array {
  const inWhite: number[] = [];
  for (let i = 0; i < values.length; i++) if (white(i) && values[i]! > 0) inWhite.push(values[i]!);
  if (!inWhite.length) throw new Error('The scan has no signal in its white matter');
  inWhite.sort((a, b) => a - b);
  const scale = WHITE_MATTER_BYTE / inWhite[inWhite.length >> 1]!;
  const bytes = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v > 0) bytes[i] = Math.min(255, Math.round(v * scale));
  }
  return bytes;
}
