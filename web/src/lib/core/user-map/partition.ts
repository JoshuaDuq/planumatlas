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
  /** Each vertex's native parents: one for a native vertex, two for a point on an edge, three for one in a triangle. */
  groups: number[][];
  /** How much of each parent the point takes: its place along the edge or in the triangle. */
  shares: number[][];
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
  const mixed: number[] = [];
  for (let f = 0; f < faces.length; f += 3) {
    const a = labels[faces[f]!]!;
    if (labels[faces[f + 1]!] !== a || labels[faces[f + 2]!] !== a) mixed.push(f);
  }
  const keys: number[] = [];
  for (const f of mixed) {
    for (let corner = 0; corner < 3; corner++) {
      const a = faces[f + corner]!,
        b = faces[f + ((corner + 1) % 3)]!;
      keys.push(Math.min(a, b) * count + Math.max(a, b));
    }
  }
  const edges = [...new Set(keys)].sort((x, y) => x - y);

  const natives = new Map<number, number[]>();
  for (let vertex = 0; vertex < count; vertex++) {
    const label = labels[vertex]!;
    if (!parcels.has(label)) continue;
    let list = natives.get(label);
    if (!list) natives.set(label, (list = []));
    list.push(vertex);
  }
  const edgesOf = new Map<number, number[]>();
  for (const key of edges) {
    const a = Math.floor(key / count),
      b = key % count;
    for (const label of new Set([labels[a]!, labels[b]!])) {
      if (parcels.has(label)) (edgesOf.get(label) ?? edgesOf.set(label, []).get(label)!).push(key);
    }
  }
  const centresOf = new Map<number, number[]>();
  for (const f of mixed) {
    const corners = new Set([labels[faces[f]!]!, labels[faces[f + 1]!]!, labels[faces[f + 2]!]!]);
    for (const label of corners) {
      if (parcels.has(label))
        (centresOf.get(label) ?? centresOf.set(label, []).get(label)!).push(f);
    }
  }

  const result: Parents = new Map();
  for (const [label, position] of parcels) {
    const groups = [
      ...(natives.get(label) ?? []).map((vertex) => [vertex]),
      ...(edgesOf.get(label) ?? []).map((key) => [Math.floor(key / count), key % count]),
      ...(centresOf.get(label) ?? []).map((f) => [faces[f]!, faces[f + 1]!, faces[f + 2]!]),
    ];
    result.set(label, { groups, shares: parentShares(label, groups, position, pial) });
  }
  return result;
}

/** Each parcel vertex's place among its parents' pial positions, which it must lie on, along or within. */
function parentShares(
  label: number,
  groups: readonly number[][],
  position: ArrayLike<number>,
  pial: ArrayLike<number>,
): number[][] {
  if (groups.length * 3 !== position.length) {
    throw new Error(
      `Parcel ${label} has ${position.length / 3} vertices; its native surface gives ${groups.length}.`,
    );
  }
  const from = (vertex: number, origin: number) =>
    [0, 1, 2].map((axis) => pial[3 * vertex + axis]! - pial[3 * origin + axis]!);
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  return groups.map((group, at) => {
    const [a, b, c] = group;
    const point = [0, 1, 2].map((axis) => position[3 * at + axis]! - pial[3 * a! + axis]!);
    let shares = [1];
    if (c !== undefined) {
      const u = from(b!, a!);
      const v = from(c, a!);
      const [uu, uv, vv, pu, pv] = [dot(u, u), dot(u, v), dot(v, v), dot(point, u), dot(point, v)];
      const area = uu * vv - uv * uv;
      const [toB, toC] = [(vv * pu - uv * pv) / area, (uu * pv - uv * pu) / area];
      shares = [1 - toB - toC, toB, toC];
    } else if (b !== undefined) {
      const edge = from(b, a!);
      const toB = dot(point, edge) / dot(edge, edge);
      shares = [1 - toB, toB];
    }
    const lies = [0, 1, 2].every((axis) => {
      let sum = 0;
      group.forEach((vertex, k) => (sum += shares[k]! * pial[3 * vertex + axis]!));
      return Math.abs(sum - position[3 * at + axis]!) <= POSITION_TOLERANCE;
    });
    if (!lies || !shares.every((share) => share >= 0)) {
      throw new Error(`Parcel ${label}'s vertex ${at} is not where its native surface puts it.`);
    }
    return shares;
  });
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
  for (const [label, { position, vertices }] of parcels) {
    const groups = Array.from(vertices, (vertex) => [vertex]);
    result.set(label, { groups, shares: parentShares(label, groups, position, pial) });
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
  for (const [label, { groups, shares }] of parents) {
    const field = new Float32Array(groups.length * 2);
    for (const [at, group] of groups.entries()) {
      let sum = 0;
      let valid = 0;
      for (const [k, vertex] of group.entries()) {
        const value = values[vertex]!;
        if (Number.isNaN(value)) continue;
        const share = shares[at]![k]!;
        sum += share * value;
        valid += share;
      }
      field[2 * at] = sum;
      field[2 * at + 1] = valid;
    }
    result.set(label, field);
  }
  return result;
}

/** Native vectors (xyz interleaved) on each parcel from its parents' by their shares, made unit length for normals. */
export function partitionPoints(
  parents: Parents,
  native: ArrayLike<number>,
  unit = false,
): Map<number, Float32Array> {
  const result = new Map<number, Float32Array>();
  for (const [label, { groups, shares }] of parents) {
    const points = new Float32Array(groups.length * 3);
    for (let at = 0; at < groups.length; at++) {
      const group = groups[at]!;
      let x = 0,
        y = 0,
        z = 0;
      for (let k = 0; k < group.length; k++) {
        const vertex = group[k]!;
        const share = shares[at]![k]!;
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
