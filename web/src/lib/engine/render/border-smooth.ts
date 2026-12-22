import type { Mesh } from 'three';
import { sharedVertices } from './border-feather.ts';

/** How near a border may come to the surface vertices at the ends of an edge it cuts, as a share of the edge. */
const EDGE_MARGIN = 0.1;

/**
 * Taubin smoothing: each pass steps along the border's curvature, then a little further back, which
 * takes out the zig-zag at the vertex spacing and leaves the parcels their area.
 */
const SMOOTHING = { passes: 10, shrink: 0.5, inflate: -0.53 };

/** How far (glTF metres) an edge midpoint may sit from the mean of the edge's ends: float32 rounding. */
const MIDPOINT_TOLERANCE = 1e-7;

type Shared = ReturnType<typeof sharedVertices>;

/** Where the borders cut the surface's edges and triangles; vertices are global ids of `sharedVertices`. */
interface Cuts {
  /** The points on edges, and the surface vertex at each end of the edge, one per parcel. */
  points: number[];
  ends: number[];
  /** The points in triangles, and the two or three edge points around each (-1 for no third). */
  centres: number[];
  around: Int32Array;
  /** The two triangle points beside each edge point, -1 on a surface's rim. */
  beside: Int32Array;
}

/** Put `value` in the first free place of `list` from `at`, unless it is there. */
function place(list: Int32Array, at: number, size: number, value: number): void {
  for (let k = at; k < at + size; k++) {
    if (list[k] === value) return;
    if (list[k] === -1) {
      list[k] = value;
      return;
    }
  }
  throw new Error('A border meets more points than one cut triangle holds.');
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
  // Positions of the edge points, then of the triangle points.
  const at = new Float64Array((count + centres.length) * 3);
  const share = new Float64Array(count).fill(0.5);
  const lay = () => {
    for (let i = 0; i < count * 3; i++) at[i] = origin[i]! + share[(i / 3) | 0]! * edge[i]!;
    for (let c = 0; c < centres.length; c++) {
      const [p, q, r] = [around[c * 3]!, around[c * 3 + 1]!, around[c * 3 + 2]!];
      for (let axis = 0; axis < 3; axis++) {
        const sum = at[p * 3 + axis]! + at[q * 3 + axis]!;
        at[(count + c) * 3 + axis] = r === -1 ? sum / 2 : (sum + at[r * 3 + axis]!) / 3;
      }
    }
  };
  // Along the border from each edge point: the next edge point, or the triangle point three parcels share.
  const next = beside.map((centre, i) => {
    if (centre === -1) return -1;
    const [p, q, r] = [around[centre * 3]!, around[centre * 3 + 1]!, around[centre * 3 + 2]!];
    if (r !== -1) return count + centre;
    return p === i >> 1 ? q : p;
  });
  const step = (size: number) => {
    for (let i = 0; i < count; i++) {
      const [p, q] = [next[i * 2]! * 3, next[i * 2 + 1]! * 3];
      if (p < 0 || q < 0) continue;
      const own = i * 3;
      const [px, py, pz] = [
        at[p]! - at[own]!,
        at[p + 1]! - at[own + 1]!,
        at[p + 2]! - at[own + 2]!,
      ];
      const [qx, qy, qz] = [
        at[q]! - at[own]!,
        at[q + 1]! - at[own + 1]!,
        at[q + 2]! - at[own + 2]!,
      ];
      const [toP, toQ] = [Math.hypot(px, py, pz), Math.hypot(qx, qy, qz)];
      const [ex, ey, ez] = [edge[own]!, edge[own + 1]!, edge[own + 2]!];
      // The neighbours' mean by nearness, as far as the edge can follow it.
      const along =
        ((px * toQ + qx * toP) * ex + (py * toQ + qy * toP) * ey + (pz * toQ + qz * toP) * ez) /
        ((toP + toQ) * (ex * ex + ey * ey + ez * ez));
      share[i] = Math.min(1 - EDGE_MARGIN, Math.max(EDGE_MARGIN, share[i]! + size * along));
    }
    lay();
  };
  lay();
  for (let pass = 0; pass < SMOOTHING.passes; pass++) {
    step(SMOOTHING.shrink);
    step(SMOOTHING.inflate);
  }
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
