import { MapFileError } from './map-file-error.ts';
import type { InverseField } from './inverse-field.ts';

/**
 * Samples per vertex between the pial and white surfaces, pial first, as nilearn's `vol_to_surf` takes
 * them with an inner mesh (its default of 10, at `linspace(0, 1, 10)` of the way to white).
 */
export const DEPTH_SAMPLES = 10;

/** The cut faces read the map resampled onto this brain at the spacing of its 1 mm segmentation. */
export const VOLUME_SPACING_MM = 1;

/** Voxels a point may lie beyond the outermost centres and still read them: affine rounding, not data. */
const EDGE = 1e-6;

/**
 * A map read trilinearly at the first `count` of some template points (mm, xyz interleaved), writing
 * into `out` for each the weighted sum of the voxels with a value and their share of the weight; both 0
 * where it has none, and at a point that is NaN. A carry reads millions, so they are read together.
 */
export type Sampler = (points: Float64Array, count: number, out: Float64Array) => void;

/** One row of an affine. */
type Row = [number, number, number, number];

/** A voxel without a value: zero (outside a mask or a thresholded map) or NaN. */
const valued = (value: number) => value !== 0 && !Number.isNaN(value);

function invert(m: readonly (readonly number[])[]): number[][] {
  const [a, b, c] = [m[0]!, m[1]!, m[2]!];
  const det =
    a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
    a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
    a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
  const r = [
    [b[1]! * c[2]! - b[2]! * c[1]!, a[2]! * c[1]! - a[1]! * c[2]!, a[1]! * b[2]! - a[2]! * b[1]!],
    [b[2]! * c[0]! - b[0]! * c[2]!, a[0]! * c[2]! - a[2]! * c[0]!, a[2]! * b[0]! - a[0]! * b[2]!],
    [b[0]! * c[1]! - b[1]! * c[0]!, a[1]! * c[0]! - a[0]! * c[1]!, a[0]! * b[1]! - a[1]! * b[0]!],
  ].map((row) => row.map((value) => value / det));
  return r.map((row) => [...row, -(row[0]! * a[3]! + row[1]! * b[3]! + row[2]! * c[3]!)]);
}

/**
 * Trilinear interpolation between the map's voxel centres over the voxels with a value. A point beyond
 * the outermost centres has none (nilearn extrapolates the last half voxel past the far edge; a map in
 * template space never needs it).
 */
export function createSampler({
  shape,
  voxelToWorld,
  data,
}: {
  shape: readonly [number, number, number];
  voxelToWorld: readonly (readonly number[])[];
  data: ArrayLike<number>;
}): Sampler {
  const [nx, ny, nz] = shape;
  if (nx < 2 || ny < 2 || nz < 2) {
    throw new MapFileError('slice');
  }
  const m = invert(voxelToWorld);
  const [a0, a1, a2, a3] = m[0] as Row;
  const [b0, b1, b2, b3] = m[1] as Row;
  const [c0, c1, c2, c3] = m[2] as Row;
  return (points, count, out) => {
    for (let n = 0; n < count; n++) {
      const x = points[3 * n]!,
        y = points[3 * n + 1]!,
        z = points[3 * n + 2]!;
      const u = a0 * x + a1 * y + a2 * z + a3;
      const v = b0 * x + b1 * y + b2 * z + b3;
      const w = c0 * x + c1 * y + c2 * z + c3;
      let sum = 0;
      let share = 0;
      if (
        u >= -EDGE &&
        v >= -EDGE &&
        w >= -EDGE &&
        u <= nx - 1 + EDGE &&
        v <= ny - 1 + EDGE &&
        w <= nz - 1 + EDGE
      ) {
        const bx = Math.max(0, Math.min(Math.floor(u), nx - 2)),
          by = Math.max(0, Math.min(Math.floor(v), ny - 2)),
          bz = Math.max(0, Math.min(Math.floor(w), nz - 2));
        const fx = u - bx,
          fy = v - by,
          fz = w - bz;
        const at = bx + nx * (by + ny * bz);
        for (let corner = 0; corner < 4; corner++) {
          const dy = corner & 1,
            dz = corner >> 1;
          const row = at + nx * (dy + ny * dz);
          const wy = dy ? fy : 1 - fy,
            wz = dz ? fz : 1 - fz;
          const near = data[row]!,
            far = data[row + 1]!;
          if (valued(near)) {
            const weight = (1 - fx) * wy * wz;
            sum += weight * near;
            share += weight;
          }
          if (valued(far)) {
            const weight = fx * wy * wz;
            sum += weight * far;
            share += weight;
          }
        }
      }
      out[2 * n] = sum;
      out[2 * n + 1] = share;
    }
  };
}

/**
 * The value from a sum and share: where the voxels with a value hold at least half the weight, their
 * weighted mean; elsewhere none. The edge of a map's support lies halfway between voxel centres, as the
 * parcel meshes draw a vertex's parents.
 */
export function valueOf(sum: number, share: number): number {
  return share >= 0.5 ? sum / share : NaN;
}

/** A map read at points of this brain (surface RAS mm) through the inverted field. */
export function sampleThrough(inverse: InverseField, sample: Sampler): Sampler {
  let template = new Float64Array();
  return (points, count, out) => {
    if (template.length < 3 * count) template = new Float64Array(3 * count);
    inverse.map(points, count, template);
    sample(template, count, out);
  };
}

/** A sampler's value at a point, NaN where it has none. */
export function valueAt(sample: Sampler) {
  const point = new Float64Array(3);
  const out = new Float64Array(2);
  return (x: number, y: number, z: number): number => {
    point[0] = x;
    point[1] = y;
    point[2] = z;
    sample(point, 1, out);
    return valueOf(out[0]!, out[1]!);
  };
}

/** Vertices sampled together: enough to read in one loop, few enough to stay in the cache. */
const VERTEX_BATCH = 64;

/**
 * Each vertex's value: the mean of the samples between its pial and white positions (surface RAS mm,
 * xyz interleaved) that have one, NaN where none has, as nilearn's `vol_to_surf` with `inner_mesh`.
 */
export function sampleCortex(
  pial: Float32Array,
  white: Float32Array,
  sample: Sampler,
): Float32Array {
  if (pial.length !== white.length || pial.length % 3) {
    throw new Error('The pial and white surfaces need corresponding vertices.');
  }
  const values = new Float32Array(pial.length / 3);
  const points = new Float64Array(3 * DEPTH_SAMPLES * VERTEX_BATCH);
  const out = new Float64Array(2 * DEPTH_SAMPLES * VERTEX_BATCH);
  for (let first = 0; first < values.length; first += VERTEX_BATCH) {
    const vertices = Math.min(VERTEX_BATCH, values.length - first);
    for (let v = 0, n = 0; v < vertices; v++) {
      const i = 3 * (first + v);
      const x = pial[i]!,
        y = pial[i + 1]!,
        z = pial[i + 2]!;
      const dx = white[i]! - x,
        dy = white[i + 1]! - y,
        dz = white[i + 2]! - z;
      for (let step = 0; step < DEPTH_SAMPLES; step++, n += 3) {
        const depth = step / (DEPTH_SAMPLES - 1);
        points[n] = x + depth * dx;
        points[n + 1] = y + depth * dy;
        points[n + 2] = z + depth * dz;
      }
    }
    sample(points, vertices * DEPTH_SAMPLES, out);
    for (let v = 0, n = 0; v < vertices; v++) {
      let sum = 0;
      let count = 0;
      for (let step = 0; step < DEPTH_SAMPLES; step++, n += 2) {
        const value = valueOf(out[n]!, out[n + 1]!);
        if (Number.isNaN(value)) continue;
        sum += value;
        count++;
      }
      values[first + v] = count ? sum / count : NaN;
    }
  }
  return values;
}

/** An axis-aligned grid of this brain: voxel (i, j, k) centred at origin + spacing·(i, j, k), surface RAS mm. */
export interface Grid {
  shape: [number, number, number];
  origin: [number, number, number];
  spacing: number;
}

/** The 1 mm grid over the inverted field, its centres on whole millimetres as the segmentation's are. */
export function volumeGrid({ origin, shape, spacing }: InverseField): Grid {
  const start = origin.map(Math.ceil) as [number, number, number];
  const end = origin.map((value, axis) => value + spacing * (shape[axis]! - 1));
  return {
    origin: start,
    shape: start.map(
      (value, axis) => Math.floor((end[axis]! - value) / VOLUME_SPACING_MM) + 1,
    ) as Grid['shape'],
    spacing: VOLUME_SPACING_MM,
  };
}

/** Read a map along each row of `grid` in turn, x fastest, until `row` takes one and returns true. */
function eachRow(
  { shape: [nx, ny, nz], origin, spacing }: Grid,
  sample: Sampler,
  row: (values: Float64Array, at: number) => boolean | void,
): boolean {
  const points = new Float64Array(3 * nx);
  const out = new Float64Array(2 * nx);
  for (let i = 0; i < nx; i++) points[3 * i] = origin[0] + spacing * i;
  for (let n = 0; n < ny * nz; n++) {
    const y = origin[1] + spacing * (n % ny),
      z = origin[2] + spacing * Math.floor(n / ny);
    for (let i = 0; i < nx; i++) {
      points[3 * i + 1] = y;
      points[3 * i + 2] = z;
    }
    sample(points, nx, out);
    if (row(out, 2 * nx * n)) return true;
  }
  return false;
}

/**
 * The map at every voxel centre of `grid`, x fastest, two values per voxel: the weighted sum over the
 * voxels with a value and their share of the weight, so they are interpolated again as one.
 */
export function resample(grid: Grid, sample: Sampler): Float32Array {
  const [nx, ny, nz] = grid.shape;
  const values = new Float32Array(2 * nx * ny * nz);
  eachRow(grid, sample, (row, at) => values.set(row, at));
  return values;
}

/** Whether the resampled grid would contain a voxel with at least half its weight in the map. */
export function hasGridSupport(grid: Grid, sample: Sampler): boolean {
  // The cut reads a Float32 grid, including at the half-weight threshold.
  return eachRow(grid, sample, (row) =>
    row.some((share, n) => n % 2 === 1 && Math.fround(share) >= 0.5),
  );
}

/**
 * The map on a grid of this brain as a cut face reads it: sum and share trilinear between the centres,
 * then `valueOf`; NaN beyond the grid.
 */
export function gridSampler({ shape, origin, spacing }: Grid, values: Float32Array) {
  const [nx, ny, nz] = shape;
  if (values.length !== 2 * nx * ny * nz) throw new Error('The map volume does not fill its grid.');
  return (x: number, y: number, z: number): number => {
    const u = (x - origin[0]) / spacing,
      v = (y - origin[1]) / spacing,
      w = (z - origin[2]) / spacing;
    if (!(u >= 0 && v >= 0 && w >= 0 && u <= nx - 1 && v <= ny - 1 && w <= nz - 1)) return NaN;
    const bx = Math.min(Math.floor(u), nx - 2),
      by = Math.min(Math.floor(v), ny - 2),
      bz = Math.min(Math.floor(w), nz - 2);
    const fx = u - bx,
      fy = v - by,
      fz = w - bz;
    let sum = 0;
    let share = 0;
    for (let corner = 0; corner < 8; corner++) {
      const dx = corner & 1,
        dy = (corner >> 1) & 1,
        dz = corner >> 2;
      const at = 2 * (bx + dx + nx * (by + dy + ny * (bz + dz)));
      const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
      sum += weight * values[at]!;
      share += weight * values[at + 1]!;
    }
    return valueOf(sum, share);
  };
}
