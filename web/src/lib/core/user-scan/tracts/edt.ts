/**
 * The Euclidean distance, in voxels, from every voxel to the nearest voxel of `mask` (Fortran
 * order), capped at `cap`: Felzenszwalb and Huttenlocher's lower envelope of parabolas, one axis at
 * a time (Theory of Computing 8, 2012). Exact, as scipy.ndimage.distance_transform_edt is.
 */
export function distanceTo(
  mask: Uint8Array,
  shape: readonly [number, number, number],
  cap: number,
): Float32Array<ArrayBuffer> {
  const [nx, ny, nz] = shape;
  const far = 1e20;
  const squared = new Float64Array(mask.length);
  for (let voxel = 0; voxel < mask.length; voxel++) squared[voxel] = mask[voxel] ? 0 : far;
  const longest = Math.max(nx, ny, nz);
  const f = new Float64Array(longest);
  const d = new Float64Array(longest);
  const v = new Int32Array(longest);
  const z = new Float64Array(longest + 1);
  const pass = (n: number, start: number, stride: number) => {
    for (let q = 0; q < n; q++) f[q] = squared[start + q * stride]!;
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s: number;
      do {
        const p = v[k]!;
        s = (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p);
      } while (s <= z[k]! && --k >= 0);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1]! < q) k++;
      const p = v[k]!;
      d[q] = (q - p) * (q - p) + f[p]!;
    }
    for (let q = 0; q < n; q++) squared[start + q * stride] = d[q]!;
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) pass(nx, nx * (j + ny * k), 1);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) pass(ny, i + nx * ny * k, nx);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pass(nz, i + nx * j, nx * ny);
  const out = new Float32Array(mask.length);
  for (let voxel = 0; voxel < mask.length; voxel++)
    out[voxel] = Math.min(cap, Math.sqrt(squared[voxel]!));
  return out;
}
