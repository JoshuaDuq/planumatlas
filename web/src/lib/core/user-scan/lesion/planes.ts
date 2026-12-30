// The planes on which the reader checks a lesion's outline, drawn as view.ts draws the scan's.
import { VIEW_PLANES, VIEW_SIZE as N, voxelOn, type ViewPlane } from '../view.ts';
import type { Dims } from '../mesh.ts';

/** Each plane's voxel axis, and whether its slider runs against it: rightward, forward and upward. */
const AXIS: Record<ViewPlane, { axis: 0 | 1 | 2; reversed: boolean }> = {
  sagittal: { axis: 0, reversed: true },
  coronal: { axis: 2, reversed: false },
  axial: { axis: 1, reversed: true },
};

/** The slice of a conformed volume a plane shows at slider position `slice`: bytes, rows from the top. */
export function planeOf(volume: Uint8Array, plane: ViewPlane, slice: number): Uint8Array {
  const { reversed } = AXIS[plane];
  const index = reversed ? N - 1 - slice : slice;
  // Each plane reads its own axis alone.
  const at: Dims = [index, index, index];
  const out = new Uint8Array(N * N);
  for (let row = 0, pixel = 0; row < N; row++)
    for (let col = 0; col < N; col++, pixel++) {
      const [i, j, k] = voxelOn(plane, col, row, at);
      out[pixel] = volume[i + N * (j + N * k)]!;
    }
  return out;
}

/** The slider position of each plane where the outline is largest. */
export function largestSlices(outline: Uint8Array): Record<ViewPlane, number> {
  const counts = [0, 1, 2].map(() => new Uint32Array(N));
  outline.forEach((inside, v) => {
    if (!inside) return;
    const at = [v % N, Math.floor(v / N) % N, Math.floor(v / (N * N))];
    at.forEach((index, axis) => counts[axis]![index]!++);
  });
  return Object.fromEntries(
    VIEW_PLANES.map((plane) => {
      const { axis, reversed } = AXIS[plane];
      const index = counts[axis]!.indexOf(Math.max(...counts[axis]!));
      return [plane, reversed ? N - 1 - index : index];
    }),
  ) as Record<ViewPlane, number>;
}

/** The slider positions through the conformed voxel `at`. */
export const slicesThrough = (at: Dims): Record<ViewPlane, number> =>
  Object.fromEntries(
    VIEW_PLANES.map((plane) => {
      const { axis, reversed } = AXIS[plane];
      return [plane, reversed ? N - 1 - at[axis] : at[axis]];
    }),
  ) as Record<ViewPlane, number>;

/** The pixel edges between the outline's inside and outside on a slice of it: x0 y0 x1 y1 each. */
export function outlineEdges(slice: Uint8Array): Float32Array {
  const edges: number[] = [];
  const inside = (col: number, row: number) =>
    col >= 0 && row >= 0 && col < N && row < N && slice[col + N * row]! > 0;
  for (let row = 0; row <= N; row++)
    for (let col = 0; col <= N; col++) {
      const here = inside(col, row);
      if (here !== inside(col - 1, row)) edges.push(col, row, col, row + 1);
      if (here !== inside(col, row - 1)) edges.push(col, row, col + 1, row);
    }
  return Float32Array.from(edges);
}
