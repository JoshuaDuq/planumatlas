import type { Dims } from '../mesh.ts';

/** Every voxel `mask` reaches through its faces, a piece at a time; `queue` holds a piece's voxels. */
export function eachPiece(
  mask: Uint8Array,
  [nx, ny, nz]: Dims,
  visit: (piece: Int32Array) => void,
): void {
  const seen = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    for (let head = 0; head < tail; head++) {
      const v = queue[head]!;
      const x = v % nx;
      const y = Math.floor(v / nx) % ny;
      const z = Math.floor(v / (nx * ny));
      const take = (u: number) => {
        if (!mask[u] || seen[u]) return;
        seen[u] = 1;
        queue[tail++] = u;
      };
      if (x > 0) take(v - 1);
      if (x < nx - 1) take(v + 1);
      if (y > 0) take(v - nx);
      if (y < ny - 1) take(v + nx);
      if (z > 0) take(v - nx * ny);
      if (z < nz - 1) take(v + nx * ny);
    }
    visit(queue.subarray(0, tail));
  }
}
