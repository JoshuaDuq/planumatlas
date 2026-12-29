/** How far (glTF metres) a parcel's vertex may sit from the point its native parents give: float32 rounding. */
const POSITION_TOLERANCE = 1e-6;

/** One hemisphere's native surface: its triangles, its pial positions and each vertex's parcel index. */
export interface NativeSurface {
  faces: ArrayLike<number>;
  pial: ArrayLike<number>;
  labels: ArrayLike<number>;
}

/** A parcel's vertices on the native surface. */
export interface ParcelParents {
  /** Where each vertex's parents begin in `vertices` and `shares`, then where the last one's end. */
  starts: Uint32Array;
  /** Each vertex's native parents: one for a native vertex, two for a point on an edge, three for one in a triangle. */
  vertices: Uint32Array;
  /** How much of each parent the point takes: its place along the edge or in the triangle. */
  shares: Float64Array;
}

export type Parents = Map<number, ParcelParents>;

/**
 * Where each parcel mesh of a cortical atlas comes from on the native surface.
 *
 * The build tiles the surface into parcels by splitting every triangle whose corners disagree at its edge
 * midpoints and centre (`partition_surface`). A parcel mesh keeps its native vertices, then its edge
 * points in sorted edge order, then its triangle points in triangle order (`compact_region`). Smoothing
 * the borders slides those points along their edges and triangles (`smoothBorders`). This repeats that
 * order and finds each point on its edge or triangle, so a mismatch throws rather than mis-paints.
 */
export function partitionParents(
  { faces, pial, labels }: NativeSurface,
  parcels: ReadonlyMap<number, ArrayLike<number>>,
): Parents {
  const count = labels.length;
  if (pial.length !== 3 * count || faces.length % 3) {
    throw new Error('A native surface needs one position per vertex and whole triangles.');
  }
  const ids = [...parcels.keys()];
  const places = new Int32Array(Math.max(-1, ...ids) + 1).fill(-1);
  for (const [place, label] of ids.entries()) places[label] = place;
  /** The parcel a native vertex belongs to, by its place among `parcels`; -1 outside them. */
  const parcelOf = (vertex: number) => places[labels[vertex]!] ?? -1;

  const mixed: number[] = [];
  for (let f = 0; f < faces.length; f += 3) {
    const a = labels[faces[f]!]!;
    if (labels[faces[f + 1]!] !== a || labels[faces[f + 2]!] !== a) mixed.push(f);
  }
  const edges = new Float64Array(3 * mixed.length);
  for (const [m, f] of mixed.entries()) {
    for (let corner = 0; corner < 3; corner++) {
      const a = faces[f + corner]!,
        b = faces[f + ((corner + 1) % 3)]!;
      edges[3 * m + corner] = Math.min(a, b) * count + Math.max(a, b);
    }
  }
  edges.sort();

  /** Every parcel's points in the build's order, each with its one, two or three parents. */
  const visit = (
    add: (parcel: number, parents: 1 | 2 | 3, a: number, b: number, c: number) => void,
  ) => {
    for (let vertex = 0; vertex < count; vertex++) {
      const parcel = parcelOf(vertex);
      if (parcel >= 0) add(parcel, 1, vertex, 0, 0);
    }
    for (let e = 0; e < edges.length; e++) {
      const key = edges[e]!;
      if (e && key === edges[e - 1]) continue;
      const a = Math.floor(key / count),
        b = key - a * count;
      const [p, q] = [parcelOf(a), parcelOf(b)];
      if (p >= 0) add(p, 2, a, b, 0);
      if (q >= 0 && q !== p) add(q, 2, a, b, 0);
    }
    for (const f of mixed) {
      const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      const [p, q, r] = [parcelOf(a), parcelOf(b), parcelOf(c)];
      if (p >= 0) add(p, 3, a, b, c);
      if (q >= 0 && q !== p) add(q, 3, a, b, c);
      if (r >= 0 && r !== p && r !== q) add(r, 3, a, b, c);
    }
  };

  const points = new Uint32Array(ids.length);
  const entries = new Uint32Array(ids.length);
  visit((parcel, parents) => {
    points[parcel]!++;
    entries[parcel]! += parents;
  });
  const layouts = ids.map((_, parcel) => ({
    starts: new Uint32Array(points[parcel]! + 1),
    vertices: new Uint32Array(entries[parcel]!),
  }));
  points.fill(0);
  visit((parcel, parents, a, b, c) => {
    const { starts, vertices } = layouts[parcel]!;
    const at = points[parcel]!++;
    const start = starts[at]!;
    vertices[start] = a;
    if (parents > 1) vertices[start + 1] = b;
    if (parents > 2) vertices[start + 2] = c;
    starts[at + 1] = start + parents;
  });

  const result: Parents = new Map();
  for (const [parcel, { starts, vertices }] of layouts.entries()) {
    const label = ids[parcel]!;
    const shares = parentShares(label, starts, vertices, parcels.get(label)!, pial);
    result.set(label, { starts, vertices, shares });
  }
  return result;
}

/** Each parcel vertex's place among its parents' pial positions, which it must lie on, along or within. */
function parentShares(
  label: number,
  starts: Uint32Array,
  vertices: Uint32Array,
  position: ArrayLike<number>,
  pial: ArrayLike<number>,
): Float64Array {
  const count = starts.length - 1;
  if (count * 3 !== position.length) {
    throw new Error(
      `Parcel ${label} has ${position.length / 3} vertices; its native surface gives ${count}.`,
    );
  }
  const shares = new Float64Array(vertices.length);
  for (let at = 0; at < count; at++) {
    const start = starts[at]!;
    const parents = starts[at + 1]! - start;
    const a = 3 * vertices[start]!;
    // With fewer parents, the rest repeat the first and take nothing.
    const b = parents > 1 ? 3 * vertices[start + 1]! : a;
    const c = parents > 2 ? 3 * vertices[start + 2]! : a;
    const ax = pial[a]!,
      ay = pial[a + 1]!,
      az = pial[a + 2]!;
    const px = position[3 * at]! - ax,
      py = position[3 * at + 1]! - ay,
      pz = position[3 * at + 2]! - az;
    const ux = pial[b]! - ax,
      uy = pial[b + 1]! - ay,
      uz = pial[b + 2]! - az;
    let toB = 0,
      toC = 0;
    if (parents === 2) {
      toB = (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz);
    } else if (parents === 3) {
      const vx = pial[c]! - ax,
        vy = pial[c + 1]! - ay,
        vz = pial[c + 2]! - az;
      const uu = ux * ux + uy * uy + uz * uz,
        uv = ux * vx + uy * vy + uz * vz,
        vv = vx * vx + vy * vy + vz * vz,
        pu = px * ux + py * uy + pz * uz,
        pv = px * vx + py * vy + pz * vz;
      const area = uu * vv - uv * uv;
      toB = (vv * pu - uv * pv) / area;
      toC = (uu * pv - uv * pu) / area;
    }
    const toA = 1 - toB - toC;
    let lies = toA >= 0 && toB >= 0 && toC >= 0;
    for (let axis = 0; axis < 3; axis++) {
      const sum = toA * pial[a + axis]! + toB * pial[b + axis]! + toC * pial[c + axis]!;
      lies &&= Math.abs(sum - position[3 * at + axis]!) <= POSITION_TOLERANCE;
    }
    if (!lies) {
      throw new Error(`Parcel ${label}'s vertex ${at} is not where its native surface puts it.`);
    }
    shares[start] = toA;
    if (parents > 1) shares[start + 1] = toB;
    if (parents > 2) shares[start + 2] = toC;
  }
  return shares;
}

/**
 * Where each parcel mesh of the reader's scan comes from: a scan's parcels keep whole triangles, so
 * every parcel vertex is one vertex of its hemisphere's surface, which the scan lists
 * (`native_vertices`). Each is checked against the pial as `partitionParents` checks.
 */
export function listedParents(
  pial: ArrayLike<number>,
  parcels: ReadonlyMap<number, { position: ArrayLike<number>; vertices: ArrayLike<number> }>,
): Parents {
  const result: Parents = new Map();
  for (const [label, { position, vertices: listed }] of parcels) {
    const starts = Uint32Array.from({ length: listed.length + 1 }, (_, at) => at);
    const vertices = Uint32Array.from(listed);
    const shares = parentShares(label, starts, vertices, position, pial);
    result.set(label, { starts, vertices, shares });
  }
  return result;
}

/**
 * A native per-vertex field (NaN where it has none) on each parcel: (sum, weight), the parents' values
 * by their shares counting a parent without one as 0, and the shares of the parents with one. The fragment
 * divides one by the other where the weight is ≥ ½.
 */
export function partitionField(
  parents: Parents,
  values: ArrayLike<number>,
): Map<number, Float32Array> {
  const result = new Map<number, Float32Array>();
  for (const [label, { starts, vertices, shares }] of parents) {
    const count = starts.length - 1;
    const field = new Float32Array(count * 2);
    for (let at = 0; at < count; at++) {
      let sum = 0;
      let valid = 0;
      for (let k = starts[at]!; k < starts[at + 1]!; k++) {
        const value = values[vertices[k]!]!;
        if (Number.isNaN(value)) continue;
        sum += shares[k]! * value;
        valid += shares[k]!;
      }
      field[2 * at] = sum;
      field[2 * at + 1] = valid;
    }
    result.set(label, field);
  }
  return result;
}

/** The largest magnitude in a parcel's (sum, weight) field, or null where no vertex has a value. */
export function largestMagnitude(field: Float32Array): number | null {
  let largest = -1;
  for (let at = 0; at < field.length; at += 2) {
    if (field[at + 1]! > 0) largest = Math.max(largest, Math.abs(field[at]! / field[at + 1]!));
  }
  return largest < 0 ? null : largest;
}

/** Native vectors (xyz interleaved) on each parcel from its parents' by their shares, made unit length for normals. */
export function partitionPoints(
  parents: Parents,
  native: ArrayLike<number>,
  unit = false,
): Map<number, Float32Array> {
  const result = new Map<number, Float32Array>();
  for (const [label, { starts, vertices, shares }] of parents) {
    const count = starts.length - 1;
    const points = new Float32Array(count * 3);
    for (let at = 0; at < count; at++) {
      let x = 0,
        y = 0,
        z = 0;
      for (let k = starts[at]!; k < starts[at + 1]!; k++) {
        const vertex = vertices[k]!;
        const share = shares[k]!;
        x += share * native[3 * vertex]!;
        y += share * native[3 * vertex + 1]!;
        z += share * native[3 * vertex + 2]!;
      }
      const scale = unit ? 1 / Math.hypot(x, y, z) : 1;
      points[3 * at] = x * scale;
      points[3 * at + 1] = y * scale;
      points[3 * at + 2] = z * scale;
    }
    result.set(label, points);
  }
  return result;
}
