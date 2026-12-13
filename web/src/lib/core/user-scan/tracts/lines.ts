/** Streamlines as flat arrays: each line's points in millimetres, and where each line starts. */
export interface Lines {
  points: Float32Array<ArrayBuffer>;
  /** One more entry than lines: the last is the number of points. */
  offsets: Uint32Array<ArrayBuffer>;
}

/** A row-major 4 × 4 matrix, as nibabel prints an affine. */
export type Affine = readonly number[];

export function multiply(a: Affine, b: Affine): number[] {
  const out = Array.from<number>({ length: 16 }).fill(0);
  for (let row = 0; row < 4; row++)
    for (let column = 0; column < 4; column++)
      for (let k = 0; k < 4; k++) out[row * 4 + column]! += a[row * 4 + k]! * b[k * 4 + column]!;
  return out;
}

/** The inverse of a rigid matrix: the rotation transposed, the translation carried back through it. */
export function invertRigid(m: Affine): number[] {
  const out = Array.from<number>({ length: 16 }).fill(0);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) out[row * 4 + column] = m[column * 4 + row]!;
    out[row * 4 + 3] = -(m[row]! * m[3]! + m[4 + row]! * m[7]! + m[8 + row]! * m[11]!);
  }
  out[15] = 1;
  return out;
}

/** `points` (xyz triplets) moved by `m`, in float64 until stored. */
export function moved(points: Float32Array, m: Affine): Float32Array<ArrayBuffer> {
  const out = new Float32Array(points.length);
  for (let at = 0; at < points.length; at += 3) {
    const [x, y, z] = [points[at]!, points[at + 1]!, points[at + 2]!];
    out[at] = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
    out[at + 1] = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
    out[at + 2] = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
  }
  return out;
}

/** A label volume in Fortran order with the matrix from millimetres to its voxels. */
export interface LabelGrid {
  shape: readonly [number, number, number];
  toVoxel: Affine;
}

/** Each point's nearest voxel index in `grid`, or −1 outside it. */
export function voxelOf(grid: LabelGrid, x: number, y: number, z: number): number {
  const m = grid.toVoxel;
  const i = Math.round(m[0]! * x + m[1]! * y + m[2]! * z + m[3]!);
  const j = Math.round(m[4]! * x + m[5]! * y + m[6]! * z + m[7]!);
  const k = Math.round(m[8]! * x + m[9]! * y + m[10]! * z + m[11]!);
  const [nx, ny, nz] = grid.shape;
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
  return i + nx * (j + ny * k);
}

/**
 * Each streamline without the runs of points outside `inside` at either end, then at equal steps
 * along its length as close to `step` as the length allows: `trim` and `resample` of
 * scripts/prepare_diffusion_cdmd.py. A line with fewer than two points inside is dropped.
 */
export function trimmed(
  lines: Lines,
  inside: Uint8Array,
  grid: LabelGrid,
  step: number,
): { lines: Lines; dropped: number } {
  const kept: Float32Array[] = [];
  let dropped = 0;
  for (let line = 0; line < lines.offsets.length - 1; line++) {
    const start = lines.offsets[line]!;
    const end = lines.offsets[line + 1]!;
    let first = -1;
    let last = -1;
    let count = 0;
    for (let point = start; point < end; point++) {
      const voxel = voxelOf(
        grid,
        lines.points[point * 3]!,
        lines.points[point * 3 + 1]!,
        lines.points[point * 3 + 2]!,
      );
      if (voxel < 0 || !inside[voxel]) continue;
      if (first < 0) first = point;
      last = point;
      count++;
    }
    if (count < 2) {
      dropped++;
      continue;
    }
    kept.push(resampled(lines.points.subarray(first * 3, (last + 1) * 3), step));
  }
  const offsets = new Uint32Array(kept.length + 1);
  kept.forEach((line, index) => (offsets[index + 1] = offsets[index]! + line.length / 3));
  const points = new Float32Array(offsets[kept.length]! * 3);
  kept.forEach((line, index) => points.set(line, offsets[index]! * 3));
  return { lines: { points, offsets }, dropped };
}

function resampled(points: Float32Array, step: number): Float32Array {
  const n = points.length / 3;
  const arc = new Float64Array(n);
  for (let point = 1; point < n; point++) {
    arc[point] =
      arc[point - 1]! +
      Math.hypot(
        points[point * 3]! - points[point * 3 - 3]!,
        points[point * 3 + 1]! - points[point * 3 - 2]!,
        points[point * 3 + 2]! - points[point * 3 - 1]!,
      );
  }
  const length = arc[n - 1]!;
  const count = Math.max(2, Math.round(length / step) + 1);
  const out = new Float32Array(count * 3);
  let segment = 0;
  for (let index = 0; index < count; index++) {
    const target = (length * index) / (count - 1);
    while (segment < n - 2 && arc[segment + 1]! < target) segment++;
    const span = arc[segment + 1]! - arc[segment]!;
    const t = span > 0 ? (target - arc[segment]!) / span : 0;
    for (let axis = 0; axis < 3; axis++) {
      const a = points[segment * 3 + axis]!;
      out[index * 3 + axis] = a + t * (points[segment * 3 + 3 + axis]! - a);
    }
  }
  return out;
}

/** The share of `lines`' points whose nearest voxel is in `mask`: of their length, at equal steps. */
export function shareIn(lines: Lines, mask: Uint8Array, grid: LabelGrid): number {
  let hits = 0;
  const n = lines.points.length / 3;
  for (let point = 0; point < n; point++) {
    const voxel = voxelOf(
      grid,
      lines.points[point * 3]!,
      lines.points[point * 3 + 1]!,
      lines.points[point * 3 + 2]!,
    );
    if (voxel >= 0 && mask[voxel]) hits++;
  }
  return n ? hits / n : 0;
}
