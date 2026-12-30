// The planes on which the reader checks a lesion's outline, drawn as view.ts draws the scan's.
import { VIEW_PLANES, VIEW_SIZE as N, voxelOn, type Planes, type ViewPlane } from '../view.ts';
import type { Dims } from '../mesh.ts';

/** Each plane's voxel axis, and whether its slider runs against it: rightward, forward and upward. */
const AXIS: Planes<{ axis: 0 | 1 | 2; reversed: boolean }> = {
  sagittal: { axis: 0, reversed: true },
  coronal: { axis: 2, reversed: false },
  axial: { axis: 1, reversed: true },
};

const eachPlane = <T>(make: (plane: ViewPlane) => T): Planes<T> => ({
  sagittal: make('sagittal'),
  coronal: make('coronal'),
  axial: make('axial'),
});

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

/** The outline's slider positions on each plane: its first and last, and where it is largest. */
export function outlineSlices(
  outline: Uint8Array,
): Planes<{ first: number; last: number; largest: number }> {
  const counts = [0, 1, 2].map(() => new Uint32Array(N));
  outline.forEach((inside, v) => {
    if (!inside) return;
    const at = [v % N, Math.floor(v / N) % N, Math.floor(v / (N * N))];
    at.forEach((index, axis) => counts[axis]![index]!++);
  });
  return eachPlane((plane) => {
    const { axis, reversed } = AXIS[plane];
    const along = [...counts[axis]!];
    if (reversed) along.reverse();
    return {
      first: along.findIndex((count) => count > 0),
      last: along.findLastIndex((count) => count > 0),
      largest: along.indexOf(Math.max(...along)),
    };
  });
}

/** The slider positions through the conformed voxel `at`. */
export const slicesThrough = (at: Dims): Planes<number> =>
  eachPlane((plane) => {
    const { axis, reversed } = AXIS[plane];
    return reversed ? N - 1 - at[axis] : at[axis];
  });

/** The side of the square each plane shows, mm. The middle of a brain lies behind the middle of its length. */
const FIELD = 220;

/**
 * The part of the grid the planes show: a square of `side` voxels about the brain's middle, wider
 * where the outline passes it. `from` is its first slider position on each plane's axis, and `corner`
 * its first column and row.
 */
export function fieldAbout(
  centre: Dims,
  outline: ReturnType<typeof outlineSlices> | null,
): { side: number; from: Planes<number>; corner: Planes<readonly [number, number]> } {
  const middle = slicesThrough(centre);
  const reach = outline
    ? VIEW_PLANES.flatMap((plane) => [
        middle[plane] - outline[plane].first,
        outline[plane].last - middle[plane],
      ])
    : [];
  const side = Math.min(N, Math.max(FIELD, 2 * (Math.max(0, ...reach) + 1)));
  const from = (position: number) => Math.min(N - side, Math.max(0, position - side / 2));
  const [i, j, k] = centre;
  const pixels = { sagittal: [N - 1 - k, j], coronal: [i, j], axial: [i, N - 1 - k] } as const;
  return {
    side,
    from: eachPlane((plane) => from(middle[plane])),
    corner: eachPlane((plane) => [from(pixels[plane][0]), from(pixels[plane][1])]),
  };
}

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
