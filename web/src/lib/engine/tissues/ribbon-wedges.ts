import { BufferAttribute, BufferGeometry } from 'three';
import { place, placePoints, smoothShares } from '../render/border-slide.ts';
import type { BorderEdges } from '../render/border-slide.ts';
import { boundVertices } from './vertex-box.ts';

/** A hemisphere's pial and white surfaces, which share triangles and vertex indexing, and a label per vertex. */
export interface RibbonSurfaces {
  faces: ArrayLike<number>;
  pial: Float32Array;
  white: Float32Array;
  labels: Uint16Array;
}

/** The two surfaces with a parcel per triangle, which the solids are closed from. */
export interface RibbonPatches {
  faces: ArrayLike<number>;
  pial: Float32Array;
  white: Float32Array;
  owners: Uint16Array;
}

/** The most common label on a triangle; the lowest wins a tie, as the build does. */
function owner(labels: Uint16Array, a: number, b: number, c: number): number {
  if (labels[a] === labels[b] || labels[a] === labels[c]) return labels[a]!;
  if (labels[b] === labels[c]) return labels[b]!;
  return Math.min(labels[a]!, labels[b]!, labels[c]!);
}

/**
 * One closed solid per parcel: its pial patch, its white patch reversed, and a
 * wall joining the two along the patch boundary.
 *
 * A wall triangle has to traverse its shared edge opposite to the patch that
 * owns it. Mirror the two wall triangles and every wedge comes out winding
 * inconsistent, which the stencil counts as a hole rather than a solid.
 *
 * `local` maps a surface vertex to its index in the patch. It holds -1 for
 * every vertex on entry and again on return, so parcels can share it.
 */
function wedge(
  triangles: Uint32Array,
  pial: Float32Array,
  white: Float32Array,
  local: Int32Array,
): BufferGeometry {
  const patch = new Uint32Array(triangles.length);
  const sources = new Uint32Array(triangles.length);
  let count = 0;
  for (let at = 0; at < triangles.length; at++) {
    const source = triangles[at]!;
    let index = local[source]!;
    if (index < 0) {
      index = local[source] = count;
      sources[count++] = source;
    }
    patch[at] = index;
  }

  const position = new Float32Array(count * 6);
  for (let index = 0; index < count; index++) {
    const source = sources[index]!;
    local[source] = -1;
    for (let axis = 0; axis < 3; axis++) {
      position[index * 3 + axis] = pial[source * 3 + axis]!;
      position[(count + index) * 3 + axis] = white[source * 3 + axis]!;
    }
  }

  // Each corner starts a directed edge to the next corner of its triangle,
  // listed by start vertex. An edge no triangle runs backwards is on the boundary.
  const next = (corner: number) => patch[corner - (corner % 3) + ((corner + 1) % 3)]!;
  const first = new Uint32Array(count + 1);
  for (let corner = 0; corner < patch.length; corner++) first[patch[corner]! + 1]!++;
  for (let index = 0; index < count; index++) first[index + 1]! += first[index]!;
  const filled = first.slice(0, count);
  const ends = new Uint32Array(patch.length);
  for (let corner = 0; corner < patch.length; corner++) {
    ends[filled[patch[corner]!]!++] = next(corner);
  }
  const boundary = new Uint8Array(patch.length);
  let walls = 0;
  for (let corner = 0; corner < patch.length; corner++) {
    const start = patch[corner]!;
    const end = next(corner);
    let at = first[end]!;
    const stop = first[end + 1]!;
    while (at < stop && ends[at] !== start) at++;
    if (at === stop) {
      boundary[corner] = 1;
      walls++;
    }
  }

  // The 16-bit type `setIndex` picks for a plain array unless an index reaches 65535.
  const index = new (2 * count - 1 >= 65535 ? Uint32Array : Uint16Array)(
    2 * patch.length + 6 * walls,
  );
  let length = 0;
  for (let i = 0; i < patch.length; i += 3) {
    const [a, b, c] = [patch[i]!, patch[i + 1]!, patch[i + 2]!];
    index[length++] = a;
    index[length++] = b;
    index[length++] = c;
    index[length++] = c + count;
    index[length++] = b + count;
    index[length++] = a + count;
    for (let corner = i; corner < i + 3; corner++) {
      if (!boundary[corner]) continue;
      const start = patch[corner]!;
      const end = next(corner);
      index[length++] = end;
      index[length++] = start;
      index[length++] = start + count;
      index[length++] = end;
      index[length++] = start + count;
      index[length++] = end + count;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  boundVertices(geometry);
  return geometry;
}

/** Whole triangles, each its most common label's: how a scan's surface parcels are cut. */
function wholeTriangles({ faces, pial, white, labels }: RibbonSurfaces): RibbonPatches {
  const owners = new Uint16Array(faces.length / 3);
  for (let triangle = 0; triangle < owners.length; triangle++) {
    const at = triangle * 3;
    owners[triangle] = owner(labels, faces[at]!, faces[at + 1]!, faces[at + 2]!);
  }
  return { faces, pial, white, owners };
}

/**
 * Triangles whose corners lie in different parcels, cut where the smoothed borders on the pial surface
 * cross them (`smoothBorders`), so a cut face meets the surface at the border drawn there. The white
 * surface is cut at the same share of the same edges.
 */
function cutAtBorders({ faces, pial, white, labels }: RibbonSurfaces): RibbonPatches {
  const vertices = labels.length;
  // Each cut edge's point, by its lower and higher vertex.
  const pointOf = new Map<number, number>();
  const ends: number[] = [];
  // Each cut triangle's three edge points from its first corner on, -1 where an edge is whole.
  const crossed: number[] = [];
  const cross = (a: number, b: number) => {
    if (labels[a] === labels[b]) return void crossed.push(-1);
    const key = a < b ? a * vertices + b : b * vertices + a;
    let point = pointOf.get(key);
    if (point === undefined) {
      pointOf.set(key, (point = ends.length / 2));
      ends.push(Math.min(a, b), Math.max(a, b));
    }
    crossed.push(point);
  };
  for (let at = 0; at < faces.length; at += 3) {
    const a = faces[at]!;
    const b = faces[at + 1]!;
    const c = faces[at + 2]!;
    if (labels[a] === labels[b] && labels[b] === labels[c]) continue;
    cross(a, b);
    cross(b, c);
    cross(c, a);
  }
  const count = ends.length / 2;
  const cuts = crossed.length / 3;
  const around = new Int32Array(crossed.length).fill(-1);
  const beside = new Int32Array(count * 2).fill(-1);
  for (let i = 0; i < crossed.length; i++) {
    const point = crossed[i]!;
    if (point === -1) continue;
    const triangle = (i / 3) | 0;
    place(around, triangle * 3, 3, point);
    place(beside, point * 2, 2, triangle);
  }
  const edgesOf = (surface: Float32Array): BorderEdges => {
    const origin = new Float64Array(count * 3);
    const edge = new Float64Array(count * 3);
    for (let point = 0; point < count; point++) {
      const start = ends[point * 2]! * 3;
      const end = ends[point * 2 + 1]! * 3;
      for (let axis = 0; axis < 3; axis++) {
        origin[point * 3 + axis] = surface[start + axis]!;
        edge[point * 3 + axis] = surface[end + axis]! - surface[start + axis]!;
      }
    }
    return { origin, edge };
  };
  const pialEdges = edgesOf(pial);
  const share = smoothShares({ around, beside }, pialEdges);
  // The surface's vertices, then each edge's point, then each cut triangle's: only one where three
  // parcels meet is used, as the border between two runs straight across.
  const extended = (surface: Float32Array, edges: BorderEdges) => {
    const all = new Float32Array(surface.length + (count + cuts) * 3);
    all.set(surface);
    all.set(placePoints(edges, around, share), surface.length);
    return all;
  };

  let junctions = 0;
  for (let triangle = 0; triangle < cuts; triangle++) {
    if (around[triangle * 3 + 2] !== -1) junctions++;
  }
  const owners = new Uint16Array(faces.length / 3 + 2 * cuts + 3 * junctions);
  const triangles = new Uint32Array(owners.length * 3);
  let written = 0;
  const add = (label: number, a: number, b: number, c: number) => {
    triangles[written * 3] = a;
    triangles[written * 3 + 1] = b;
    triangles[written * 3 + 2] = c;
    owners[written++] = label;
  };
  let triangle = 0;
  for (let at = 0; at < faces.length; at += 3) {
    let a = faces[at]!;
    let b = faces[at + 1]!;
    let c = faces[at + 2]!;
    if (labels[a] === labels[b] && labels[b] === labels[c]) {
      add(labels[a]!, a, b, c);
      continue;
    }
    let ab = vertices + crossed[triangle * 3]!;
    let bc = vertices + crossed[triangle * 3 + 1]!;
    let ca = vertices + crossed[triangle * 3 + 2]!;
    if (around[triangle * 3 + 2] !== -1) {
      const centre = vertices + count + triangle;
      add(labels[a]!, a, ab, centre);
      add(labels[a]!, a, centre, ca);
      add(labels[b]!, b, bc, centre);
      add(labels[b]!, b, centre, ab);
      add(labels[c]!, c, ca, centre);
      add(labels[c]!, c, centre, bc);
    } else {
      // Turned until the corner alone in its parcel comes first.
      while (labels[b] !== labels[c]) {
        [a, b, c] = [b, c, a];
        [ab, bc, ca] = [bc, ca, ab];
      }
      add(labels[a]!, a, ab, ca);
      add(labels[b]!, ab, b, c);
      add(labels[b]!, ab, c, ca);
    }
    triangle++;
  }
  return {
    faces: triangles,
    pial: extended(pial, pialEdges),
    white: extended(white, edgesOf(white)),
    owners,
  };
}

/** Each parcel's triangles in face order; parcels in the order they first appear. */
function parcelTriangles({ faces, owners }: RibbonPatches): Map<number, Uint32Array> {
  const sizes = new Uint32Array(1 << 16);
  const order: number[] = [];
  for (const label of owners) if (sizes[label]!++ === 0) order.push(label);
  const parcels = new Map(order.map((label) => [label, new Uint32Array(sizes[label]! * 3)]));
  const filled = new Uint32Array(1 << 16);
  for (let triangle = 0; triangle < owners.length; triangle++) {
    const label = owners[triangle]!;
    const triangles = parcels.get(label)!;
    for (let corner = triangle * 3; corner < triangle * 3 + 3; corner++) {
      triangles[filled[label]!++] = faces[corner]!;
    }
  }
  return parcels;
}

/**
 * A parcel per triangle of the ribbon's surfaces. Parcels follow the smoothed borders, or with `whole`
 * the triangles' edges, as the parcels on the surface do.
 */
export function ribbonPatches(surfaces: RibbonSurfaces, whole: boolean): RibbonPatches {
  const { pial, white, labels } = surfaces;
  if (pial.length !== white.length || pial.length !== labels.length * 3) {
    throw new Error('Ribbon surfaces must share one labelled vertex set.');
  }
  return whole ? wholeTriangles(surfaces) : cutAtBorders(surfaces);
}

/**
 * Close the cortical ribbon into one solid per parcel, a parcel at a time.
 *
 * Pial and white share triangles and vertex indexing, so a patch taken from one
 * is the same patch on the other and the wall is a quad per boundary edge. The
 * parcel boundary is therefore geometry, not a sampled 1 mm grid.
 */
export function* ribbonWedges(patches: RibbonPatches): Generator<[number, BufferGeometry]> {
  const local = new Int32Array(patches.pial.length / 3).fill(-1);
  for (const [label, triangles] of parcelTriangles(patches)) {
    yield [label, wedge(triangles, patches.pial, patches.white, local)];
  }
}
