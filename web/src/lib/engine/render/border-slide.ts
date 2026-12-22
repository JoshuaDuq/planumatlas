// How a border between parcels is smoothed, on the surface (border-smooth.ts) and through the ribbon a cut
// opens (tissues/ribbon-wedges.ts): the two meet because both slide the same points by the same shares.

/** How near a border may come to the surface vertices at the ends of an edge it cuts, as a share of the edge. */
const EDGE_MARGIN = 0.1;

/**
 * Taubin smoothing: each pass steps along the border's curvature, then a little further back, which
 * takes out the zig-zag at the vertex spacing and leaves the parcels their area.
 */
const SMOOTHING = { passes: 10, shrink: 0.5, inflate: -0.53 };

/** Borders as points on the edges they cut, joined through a point in each cut triangle. */
export interface BorderPoints {
  /** The two or three edge points around each triangle point, -1 for no third. */
  around: Int32Array;
  /** The two triangle points beside each edge point, -1 on a surface's rim. */
  beside: Int32Array;
}

/** The edges the points are on (xyz): where each starts, and the way to its end. */
export interface BorderEdges {
  origin: Float64Array;
  edge: Float64Array;
}

/** Where the edge points are at their `share` of the way along, then each triangle point, amid its own. */
export function placePoints(
  { origin, edge }: BorderEdges,
  around: Int32Array,
  share: Float64Array,
  at: Float64Array = new Float64Array(origin.length + around.length),
): Float64Array {
  const count = share.length;
  for (let i = 0; i < count; i++) {
    for (let k = i * 3; k < i * 3 + 3; k++) at[k] = origin[k]! + share[i]! * edge[k]!;
  }
  for (let c = 0; c * 3 < around.length; c++) {
    const p = around[c * 3]! * 3;
    const q = around[c * 3 + 1]! * 3;
    const r = around[c * 3 + 2]! * 3;
    for (let axis = 0; axis < 3; axis++) {
      const sum = at[p + axis]! + at[q + axis]!;
      at[(count + c) * 3 + axis] = r < 0 ? sum / 2 : (sum + at[r + axis]!) / 3;
    }
  }
  return at;
}

/**
 * How far along its edge each point of a smoothed border is, from the midpoints. A point never reaches
 * either end, so every surface vertex keeps its parcel.
 */
export function smoothShares({ around, beside }: BorderPoints, edges: BorderEdges): Float64Array {
  const { edge } = edges;
  const count = beside.length / 2;
  const share = new Float64Array(count).fill(0.5);
  const at = placePoints(edges, around, share);
  // Along the border from each edge point: the next edge point, or the triangle point three parcels share.
  const next = beside.map((centre, i) => {
    if (centre === -1) return -1;
    const [p, q, r] = [around[centre * 3]!, around[centre * 3 + 1]!, around[centre * 3 + 2]!];
    if (r !== -1) return count + centre;
    return p === i >> 1 ? q : p;
  });
  const step = (size: number) => {
    for (let i = 0; i < count; i++) {
      const p = next[i * 2]! * 3;
      const q = next[i * 2 + 1]! * 3;
      if (p < 0 || q < 0) continue;
      const own = i * 3;
      const px = at[p]! - at[own]!;
      const py = at[p + 1]! - at[own + 1]!;
      const pz = at[p + 2]! - at[own + 2]!;
      const qx = at[q]! - at[own]!;
      const qy = at[q + 1]! - at[own + 1]!;
      const qz = at[q + 2]! - at[own + 2]!;
      // Not Math.hypot, which is several times slower here.
      const toP = Math.sqrt(px * px + py * py + pz * pz);
      const toQ = Math.sqrt(qx * qx + qy * qy + qz * qz);
      const ex = edge[own]!;
      const ey = edge[own + 1]!;
      const ez = edge[own + 2]!;
      // The neighbours' mean by nearness, as far as the edge can follow it.
      const along =
        ((px * toQ + qx * toP) * ex + (py * toQ + qy * toP) * ey + (pz * toQ + qz * toP) * ez) /
        ((toP + toQ) * (ex * ex + ey * ey + ez * ez));
      share[i] = Math.min(1 - EDGE_MARGIN, Math.max(EDGE_MARGIN, share[i]! + size * along));
    }
    placePoints(edges, around, share, at);
  };
  for (let pass = 0; pass < SMOOTHING.passes; pass++) {
    step(SMOOTHING.shrink);
    step(SMOOTHING.inflate);
  }
  return share;
}

/** Put `value` in the first free place of `list` from `at`, unless it is there. */
export function place(list: Int32Array, at: number, size: number, value: number): void {
  for (let k = at; k < at + size; k++) {
    if (list[k] === value) return;
    if (list[k] === -1) {
      list[k] = value;
      return;
    }
  }
  throw new Error('A border meets more points than one cut triangle holds.');
}
