// TopoFit's template topology, rebuilt from its 120 base triangles. Level r+1 is the midpoint
// subdivision of level r; the midpoint of unique edge i is vertex nv + i. Unique edges are sorted by
// (min, max) and keep the direction of their first face occurrence. The model's graph inputs per
// level (neighbor_table, edge_count and, below the top, edges and pool_table) follow deepsurfer's
// template tables.

export const LEVELS = 7;

export interface GraphInput {
  data: Int32Array | Float32Array;
  dims: number[];
}

export interface Topology {
  inputs: Record<string, GraphInput>;
  levels: { nv: number; faces: Int32Array }[];
}

interface UniqueEdges {
  edges: Int32Array;
  start: Int32Array;
  other: Int32Array;
}

const next = (faces: Int32Array, i: number) => faces[i - (i % 3) + (((i % 3) + 1) % 3)]!;

function uniqueEdges(faces: Int32Array, nv: number): UniqueEdges {
  const n = faces.length;
  const count = new Int32Array(nv + 1);
  for (let i = 0; i < n; i++) count[Math.min(faces[i]!, next(faces, i)) + 1]!++;
  for (let v = 0; v < nv; v++) count[v + 1]! += count[v]!;
  const bucket = new Int32Array(n);
  const fill = count.slice(0, nv);
  for (let i = 0; i < n; i++) bucket[fill[Math.min(faces[i]!, next(faces, i))]!++] = i;
  const edges: number[] = [];
  const start = new Int32Array(nv + 1);
  const other: number[] = [];
  for (let v = 0; v < nv; v++) {
    start[v] = other.length;
    const items: [number, number, number, number][] = [];
    for (let k = count[v]!; k < count[v + 1]!; k++) {
      const i = bucket[k]!;
      const a = faces[i]!,
        b = next(faces, i);
      items.push([Math.max(a, b), i, a, b]);
    }
    items.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (let k = 0; k < items.length; k++) {
      if (k > 0 && items[k]![0] === items[k - 1]![0]) continue;
      other.push(items[k]![0]);
      edges.push(items[k]![2], items[k]![3]);
    }
  }
  start[nv] = other.length;
  return { edges: Int32Array.from(edges), start, other: Int32Array.from(other) };
}

function subdivide(faces: Int32Array, nv: number, { start, other }: UniqueEdges): Int32Array {
  const mid = (a: number, b: number) => {
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    for (let k = start[lo]!; k < start[lo + 1]!; k++) if (other[k] === hi) return nv + k;
    throw new Error(`TopoFit template edge ${lo}-${hi} missing`);
  };
  const f = faces.length / 3;
  const out = new Int32Array(faces.length * 4);
  for (let t = 0; t < f; t++) {
    const a = faces[3 * t]!,
      b = faces[3 * t + 1]!,
      c = faces[3 * t + 2]!;
    const ab = mid(a, b),
      bc = mid(b, c),
      ca = mid(c, a);
    out.set([ab, bc, ca], 3 * t);
    out.set([ab, ca, a], 3 * (f + t));
    out.set([bc, ab, b], 3 * (2 * f + t));
    out.set([ca, bc, c], 3 * (3 * f + t));
  }
  return out;
}

/** Rows of `target` grouped by value (stable), padded with each group's first row. */
function padded(target: Int32Array, n: number) {
  const counts = new Int32Array(n);
  for (const v of target) counts[v]!++;
  let width = 0;
  for (let v = 0; v < n; v++) {
    if (counts[v] === 0) throw new Error(`TopoFit template vertex ${v} has no rows`);
    width = Math.max(width, counts[v]!);
  }
  const table = new Int32Array(n * width);
  const slot = new Int32Array(n);
  for (let i = 0; i < target.length; i++) {
    const v = target[i]!;
    table[v * width + slot[v]!++] = i;
  }
  for (let v = 0; v < n; v++) {
    for (let k = counts[v]!; k < width; k++) table[v * width + k] = table[v * width]!;
  }
  return { table, counts, width };
}

export function templateTopology(baseFaces: number[][]): Topology {
  let faces: Int32Array = Int32Array.from(baseFaces.flat());
  let nv = 1 + Math.max(...faces);
  const inputs: Record<string, GraphInput> = {};
  const levels: Topology['levels'] = [];
  for (let r = 0; r < LEVELS; r++) {
    const unique = uniqueEdges(faces, nv);
    const { edges } = unique;
    const e = edges.length / 2;
    const target = new Int32Array(2 * e);
    const source = new Int32Array(2 * e);
    for (let i = 0; i < e; i++) {
      target[i] = source[e + i] = edges[2 * i]!;
      target[e + i] = source[i] = edges[2 * i + 1]!;
    }
    const edge = padded(target, nv);
    inputs[`neighbor_table_${r}`] = {
      data: edge.table.map((row) => source[row]!),
      dims: [nv, edge.width],
    };
    inputs[`edge_count_${r}`] = { data: Float32Array.from(edge.counts), dims: [nv, 1] };
    levels.push({ nv, faces });
    if (r < LEVELS - 1) {
      inputs[`edges_${r}`] = { data: edges, dims: [e, 2] };
      const pooled = new Int32Array(nv + 2 * e);
      const poolSource = new Int32Array(nv + 2 * e);
      for (let v = 0; v < nv; v++) pooled[v] = poolSource[v] = v;
      for (let i = 0; i < e; i++) {
        pooled[nv + i] = edges[2 * i]!;
        pooled[nv + e + i] = edges[2 * i + 1]!;
        poolSource[nv + i] = poolSource[nv + e + i] = nv + i;
      }
      const pool = padded(pooled, nv);
      inputs[`pool_table_${r}`] = {
        data: pool.table.map((row) => poolSource[row]!),
        dims: [nv, pool.width],
      };
      faces = subdivide(faces, nv, unique);
      nv += e;
    }
  }
  return { inputs, levels };
}
