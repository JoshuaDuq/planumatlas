import type { Mesh } from 'three';
import { sharedVertices } from './border-feather.ts';
import { place, placePoints, smoothShares } from './border-slide.ts';
import type { BorderPoints } from './border-slide.ts';

/** How far (glTF metres) an edge midpoint may sit from the mean of the edge's ends: float32 rounding. */
const MIDPOINT_TOLERANCE = 1e-7;

type Shared = ReturnType<typeof sharedVertices>;

/** Where the borders cut the surface's edges and triangles; vertices are global ids of `sharedVertices`. */
interface Cuts extends BorderPoints {
  /** The points on edges, and the surface vertex at each end of the edge, one per parcel. */
  points: number[];
  ends: number[];
  /** The points in triangles. */
  centres: number[];
}

/**
 * The partition cuts each triangle whose corners lie in different parcels at its edge midpoints and
 * its centre. A cut edge's midpoint is the shared vertex with one surface vertex beside it in each of
 * two parcels, halfway between them; the shared vertices it joins are triangle centres.
 */
function findCuts(meshes: readonly Mesh[], { offsets, first, meeting }: Shared): Cuts {
  const shared = (vertex: number) => meeting[first[vertex]! * 3 + 1] !== -1;
  // The surface vertex beside each shared one in its first two parcels, -2 where a parcel has more.
  const own = new Int32Array(first.length * 2).fill(-1);
  const joined: number[] = [];
  meshes.forEach((mesh, slot) => {
    const index = mesh.geometry.index!.array;
    const offset = offsets[slot]!;
    for (let corner = 0; corner < index.length; corner++) {
      const a = offset + index[corner]!;
      const b = offset + index[corner - (corner % 3) + ((corner + 1) % 3)]!;
      if (shared(a) === shared(b)) {
        if (shared(a)) joined.push(first[a]!, first[b]!);
        continue;
      }
      const [point, beside] = shared(a) ? [first[a]!, b] : [first[b]!, a];
      const side = point * 2 + (meeting[point * 3] === slot ? 0 : 1);
      own[side] = own[side] === -1 || own[side] === beside ? beside : -2;
    }
  });
  const at = (vertex: number, axis: number) => {
    const slot = slotOf(offsets, vertex);
    return meshes[slot]!.geometry.attributes.position!.getComponent(vertex - offsets[slot]!, axis);
  };
  const points: number[] = [];
  const ends: number[] = [];
  const pointAt = new Int32Array(first.length).fill(-1);
  for (let root = 0; root < first.length; root++) {
    const [a, b] = [own[root * 2]!, own[root * 2 + 1]!];
    if (a < 0 || b < 0 || meeting[root * 3 + 2] !== -1) continue;
    const halfway = [0, 1, 2].every(
      (axis) => Math.abs((at(a, axis) + at(b, axis)) / 2 - at(root, axis)) <= MIDPOINT_TOLERANCE,
    );
    if (!halfway) continue;
    pointAt[root] = points.length;
    points.push(root);
    ends.push(a, b);
  }
  const centres: number[] = [];
  const centreAt = new Int32Array(first.length).fill(-1);
  for (let i = 0; i < joined.length; i++) {
    const [root, other] = [joined[i]!, joined[i ^ 1]!];
    if (pointAt[root] !== -1 || pointAt[other] === -1 || centreAt[root] !== -1) continue;
    centreAt[root] = centres.length;
    centres.push(root);
  }
  const around = new Int32Array(centres.length * 3).fill(-1);
  const beside = new Int32Array(points.length * 2).fill(-1);
  for (let i = 0; i < joined.length; i++) {
    const point = pointAt[joined[i]!]!;
    const centre = centreAt[joined[i ^ 1]!]!;
    if (point === -1 || centre === -1) continue;
    place(around, centre * 3, 3, point);
    place(beside, point * 2, 2, centre);
  }
  for (let centre = 0; centre < centres.length; centre++) {
    if (around[centre * 3 + 1] === -1) throw new Error('A cut triangle has only one cut edge.');
  }
  return { points, ends, centres, around, beside };
}

/** The mesh a global vertex id belongs to. */
function slotOf(offsets: readonly number[], vertex: number): number {
  let low = 0;
  let high = offsets.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (offsets[middle]! <= vertex) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * Smooth the borders between parcels, in place.
 *
 * Cut through midpoints, a border zig-zags at the ~0.8 mm vertex spacing. Each point slides along the
 * edge it cuts and never reaches either end, so every surface vertex keeps its parcel and the surface
 * its shape; a point in a triangle follows the points on its edges. Parcels of whole triangles have
 * no such point and stay as they are.
 */
export function smoothBorders(meshes: readonly Mesh[]): void {
  const shared = sharedVertices(meshes);
  const { offsets, first } = shared;
  const { points, ends, centres, around, beside } = findCuts(meshes, shared);
  const count = points.length;
  const origin = new Float64Array(count * 3);
  const edge = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [a, b] = [ends[i * 2]!, ends[i * 2 + 1]!];
    const [slotA, slotB] = [slotOf(offsets, a), slotOf(offsets, b)];
    for (let axis = 0; axis < 3; axis++) {
      const start = meshes[slotA]!.geometry.attributes.position!.getComponent(
        a - offsets[slotA]!,
        axis,
      );
      const end = meshes[slotB]!.geometry.attributes.position!.getComponent(
        b - offsets[slotB]!,
        axis,
      );
      origin[i * 3 + axis] = start;
      edge[i * 3 + axis] = end - start;
    }
  }
  const at = placePoints(
    { origin, edge },
    around,
    smoothShares({ around, beside }, { origin, edge }),
  );
  const moved = new Int32Array(first.length).fill(-1);
  points.forEach((root, i) => (moved[root] = i));
  centres.forEach((root, c) => (moved[root] = count + c));
  meshes.forEach((mesh, slot) => {
    const position = mesh.geometry.attributes.position!;
    for (let vertex = 0; vertex < position.count; vertex++) {
      const from = moved[first[offsets[slot]! + vertex]!]! * 3;
      if (from >= 0) position.setXYZ(vertex, at[from]!, at[from + 1]!, at[from + 2]!);
    }
  });
}
