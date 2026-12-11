// The reader's T1 on the labels' grid, as the bytes the MRI texture takes.
import type { Dims } from './mesh.ts';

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

function invert(m: readonly (readonly number[])[]): number[][] {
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
 * map_coordinates(order=1, mode='constant'): corners outside the source count as 0. So does a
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
 * The reader's scan on the labels' grid as bytes (`toBytes`). Zero is no signal, as in a magnitude
 * image, unless the scan never reaches it or none of its white matter lies above it: then its
 * minimum is, so a scan offset by a constant reads as the scan.
 */
export function scanBytes(
  scan: Float32Array,
  source: Grid,
  target: Grid,
  white: (voxel: number) => boolean,
): Uint8Array {
  // A voxel without a value counts as 0, as `resample` reads it.
  let minimum = Infinity;
  for (const value of scan) minimum = Math.min(minimum, value === value ? value : 0);
  const lowered = () =>
    resample(
      scan.map((value) => value - minimum),
      source,
      target,
    );
  let values = minimum > 0 ? lowered() : resample(scan, source, target);
  if (minimum < 0 && !values.some((value, voxel) => value > 0 && white(voxel))) values = lowered();
  return toBytes(values, white);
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
