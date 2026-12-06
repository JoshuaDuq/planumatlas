// deepsurfer's TopoFit preprocessing (align.estimate, topofit.estimate and surfa's shape_normalize)
// for a FreeSurfer-conformed T1: 256³, 1 mm, LIA. Volumes are Float32Arrays with i fastest; model
// tensors are (1, X, Y, Z) with z fastest.

export type Mat4 = number[][];

export interface Volume {
  data: Float32Array;
  dims: readonly number[];
  /** Voxel indices to scanner RAS millimetres. */
  vox2world: Mat4;
}

export interface Template {
  template_vox2world: Mat4;
  left_to_right: Mat4;
  template_hull: number[][];
  base_faces: number[][];
  align_source: number[][];
}

export type Hemisphere = 'lh' | 'rh';

const N = 256;
const ALIGN_QUANTILE = 0.99;
const POINTS_PER_HEMI = 12;
const TOPOFIT_LEVELS = 5;
const BBOX_MARGIN = [14, 14, 12];

export const mat = {
  mul(a: Mat4, b: Mat4): Mat4 {
    const c = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) c[i]![j]! += a[i]![k]! * b[k]![j]!;
    return c;
  },
  inv(m: Mat4): Mat4 {
    const a = m.map((row, i) => [...row, ...[0, 1, 2, 3].map((j) => +(i === j))]);
    for (let c = 0; c < 4; c++) {
      let p = c;
      for (let r = c + 1; r < 4; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
      [a[c], a[p]] = [a[p]!, a[c]!];
      const d = a[c]![c]!;
      for (let j = 0; j < 8; j++) a[c]![j]! /= d;
      for (let r = 0; r < 4; r++) {
        if (r === c) continue;
        const f = a[r]![c]!;
        for (let j = 0; j < 8; j++) a[r]![j]! -= f * a[c]![j]!;
      }
    }
    return a.map((row) => row.slice(4));
  },
  apply(m: Mat4, p: ArrayLike<number>): [number, number, number] {
    const row = (i: number) =>
      m[i]![0]! * p[0]! + m[i]![1]! * p[1]! + m[i]![2]! * p[2]! + m[i]![3]!;
    return [row(0), row(1), row(2)];
  },
  translate(t: readonly number[]): Mat4 {
    return [
      [1, 0, 0, t[0]!],
      [0, 1, 0, t[1]!],
      [0, 0, 1, t[2]!],
      [0, 0, 0, 1],
    ];
  },
  flat32(m: Mat4): Float32Array {
    return Float32Array.from(m.flat());
  },
};

export function checkConformed({ dims, vox2world }: Volume): void {
  if (dims.join() !== `${N},${N},${N}`)
    throw new Error(`TopoFit expects a ${N}³ conformed volume, got ${dims}`);
  const lia = [
    [-1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
  ];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      if (Math.abs(vox2world[i]![j]! - lia[i]![j]!) > 1e-4)
        throw new Error('TopoFit expects 1 mm LIA voxels');
    }
}

/** Subtract the minimum, then divide by the maximum or by the quantile (surfa's topk rule) and clip. */
export function intensityNormalize(data: Float32Array, quantile: number | null): Float32Array {
  let lo = Infinity;
  for (const x of data) lo = Math.min(lo, x);
  for (let i = 0; i < data.length; i++) data[i]! -= lo;
  let scale: number;
  if (quantile === null) {
    scale = -Infinity;
    for (const x of data) scale = Math.max(scale, x);
  } else {
    const k = Math.trunc(data.length * (1 - quantile)) + 1;
    scale = Float32Array.from(data).sort()[data.length - k]!;
  }
  for (let i = 0; i < data.length; i++) {
    data[i]! /= scale;
    if (quantile !== null) data[i] = Math.min(1, Math.max(0, data[i]!));
  }
  return data;
}

/**
 * RAS at 2 mm: RAS[i,j,k] = LIA[255-i, 255-k, j], then every second voxel (surfa's resize keeps the
 * centre voxel, so target voxel v samples source voxel 2v exactly).
 */
export function alignInput(volume: Volume) {
  checkConformed(volume);
  const m = N / 2;
  const image = new Float32Array(m * m * m);
  for (let i = 0; i < m; i++)
    for (let j = 0; j < m; j++)
      for (let k = 0; k < m; k++) {
        const x = N - 1 - 2 * i,
          y = N - 1 - 2 * k,
          z = 2 * j;
        image[(i * m + j) * m + k] = volume.data[x + N * (y + N * z)]!;
      }
  const toLIA = [
    [-2, 0, 0, N - 1],
    [0, 0, -2, N - 1],
    [0, 2, 0, 0],
    [0, 0, 0, 1],
  ];
  return {
    image: intensityNormalize(image, ALIGN_QUANTILE),
    dims: [1, m, m, m],
    vox2world: mat.mul(volume.vox2world, toLIA),
  };
}

/** Weighted least squares from align.onnx's outputs: the world transform template -> image. */
export function fitAffine(
  source: ArrayLike<number>,
  target: ArrayLike<number>,
  mass: ArrayLike<number>,
  hemi: Hemisphere,
): Mat4 {
  const rows = hemi === 'lh' ? [0, POINTS_PER_HEMI] : [POINTS_PER_HEMI, 2 * POINTS_PER_HEMI];
  let total = 0;
  for (let n = rows[0]!; n < rows[1]!; n++) total += mass[n]!;
  const xtx = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  const xty = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  for (let n = rows[0]!; n < rows[1]!; n++) {
    const w = mass[n]! / total;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        xtx[i]![j]! += w * source[4 * n + i]! * source[4 * n + j]!;
        xty[i]![j]! += w * source[4 * n + i]! * target[4 * n + j]!;
      }
  }
  const b = mat.mul(mat.inv(xtx), xty);
  return b[0]!.map((_, i) => b.map((row) => row[i]!));
}

/**
 * The hemisphere crop: the template hull through the affine, expanded, fitted to a multiple of 16
 * voxels; the right hemisphere is flipped to RIA first.
 */
export function topofitInput(volume: Volume, affine: Mat4, hemi: Hemisphere, template: Template) {
  checkConformed(volume);
  const world = hemi === 'rh' ? mat.mul(affine, template.left_to_right) : affine;
  const toVoxel = mat.mul(mat.mul(mat.inv(volume.vox2world), world), template.template_vox2world);
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of template.template_hull) {
    const q = mat.apply(toVoxel, p);
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, q[a]!);
      hi[a] = Math.max(hi[a]!, q[a]!);
    }
  }
  let low = lo.map((x, a) => Math.min(N, Math.max(0, Math.floor(x) - BBOX_MARGIN[a]!)));
  let high = hi.map((x, a) => Math.min(N, Math.max(0, Math.ceil(x) + BBOX_MARGIN[a]!)));
  const flip = hemi === 'rh';
  if (flip) [low[0], high[0]] = [Math.max(0, N - 1 - high[0]!), Math.min(N, N - 1 - low[0]!)];
  const step = 2 ** (TOPOFIT_LEVELS - 1);
  const shape = low.map((l, a) => Math.ceil((high[a]! - l) / step) * step);
  const delta = shape.map((s, a) => (s - (high[a]! - low[a]!)) / 2);
  low = low.map((l, a) => Math.max(0, l - Math.floor(delta[a]!)));
  high = high.map((h, a) => Math.min(N, h + Math.ceil(delta[a]!)));
  const pad = shape.map((s, a) => Math.floor((s - (high[a]! - low[a]!)) / 2));
  const offset = low.map((l, a) => l - pad[a]!);

  const [X, Y, Z] = shape as [number, number, number];
  const image = new Float32Array(X * Y * Z);
  for (let x = 0; x < X; x++) {
    const ox = x + offset[0]!;
    if (ox < low[0]! || ox >= high[0]!) continue;
    const ix = flip ? N - 1 - ox : ox;
    for (let y = 0; y < Y; y++) {
      const oy = y + offset[1]!;
      if (oy < low[1]! || oy >= high[1]!) continue;
      for (let z = 0; z < Z; z++) {
        const oz = z + offset[2]!;
        if (oz < low[2]! || oz >= high[2]!) continue;
        image[(x * Y + y) * Z + z] = volume.data[ix + N * (oy + N * oz)]!;
      }
    }
  }
  const oriented = flip
    ? mat.mul(volume.vox2world, [
        [-1, 0, 0, N - 1],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ])
    : volume.vox2world;
  const conformed = mat.mul(oriented, mat.translate(offset));
  const tkr = [
    [-1, 0, 0, N / 2],
    [0, 0, 1, -N / 2],
    [0, -1, 0, N / 2],
    [0, 0, 0, 1],
  ];
  return {
    image: intensityNormalize(image, null),
    dims: [1, X, Y, Z],
    affine: mat.mul(mat.mul(mat.inv(conformed), world), template.template_vox2world),
    toSurface: mat.mul(mat.mul(tkr, mat.inv(volume.vox2world)), conformed),
  };
}

/** Model vertices to surface RAS (tkregister) millimetres. */
export function toSurface(vertices: Float32Array, matrix: Mat4): Float32Array {
  const out = new Float32Array(vertices.length);
  for (let v = 0; v < vertices.length; v += 3)
    out.set(mat.apply(matrix, vertices.subarray(v, v + 3)), v);
  return out;
}
