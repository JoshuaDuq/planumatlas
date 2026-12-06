// fsaverage's cortical atlases on the reader's TopoFit surfaces, read through their registered
// sphere: the forward nearest-neighbour sphere.reg transfer scripts/prepare_subject.py gives CDMD.
// Its files come from scripts/prepare_scan_fsaverage.py (register/register.ts loads them).
import type { Hemisphere } from '../topofit/preprocess.ts';
import layers from './layers.json';

export type AtlasId = (typeof layers.atlases)[number];

/** Per atlas, the default anatomy's source_label_id at each surface vertex. */
export type AtlasLabels = Record<AtlasId, Int16Array>;

export interface Fsaverage {
  /** fsaverage's sphere.reg, x y z per vertex (both hemispheres'). */
  sphere: Float32Array;
  /** Atlas by hemisphere by vertex, in layers.json's order. */
  labels: Int16Array;
}

export const FSAVERAGE_ATLASES = layers.atlases as readonly AtlasId[];

/**
 * A resolution-5 registered sphere at TopoFit's full resolution: each finer vertex is the midpoint of
 * its parent edge, scaled to the coarse sphere's mean radius (template_register.py `carry`).
 * `edges` are resolution 5's unique edges, whose order numbers the new vertices.
 */
export function carrySphere(coarse: Float32Array, edges: Int32Array): Float32Array {
  const n = coarse.length / 3;
  let radius = 0;
  for (let v = 0; v < n; v++)
    radius += Math.hypot(coarse[v * 3]!, coarse[v * 3 + 1]!, coarse[v * 3 + 2]!);
  radius /= n;
  const out = new Float32Array(coarse.length + (edges.length / 2) * 3);
  out.set(coarse);
  for (let e = 0; e < edges.length / 2; e++) {
    const a = edges[2 * e]! * 3,
      b = edges[2 * e + 1]! * 3;
    const mid = [0, 1, 2].map((k) => (coarse[a + k]! + coarse[b + k]!) / 2);
    const scale = radius / Math.hypot(mid[0]!, mid[1]!, mid[2]!);
    out.set(
      mid.map((value) => value * scale),
      (n + e) * 3,
    );
  }
  return out;
}

/** The index of each point's nearest target (x y z each), found on a uniform grid of `cell` mm. */
export function nearestPoints(
  points: Float32Array,
  targets: Float32Array,
  cell: number,
): Int32Array {
  const count = targets.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < count; t++)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, targets[t * 3 + a]!);
      hi[a] = Math.max(hi[a]!, targets[t * 3 + a]!);
    }
  const dims = lo.map((l, a) => Math.floor((hi[a]! - l) / cell) + 1) as [number, number, number];
  const cellOf = (value: number, a: number) =>
    Math.min(dims[a]! - 1, Math.max(0, Math.floor((value - lo[a]!) / cell)));
  const key = (x: number, y: number, z: number) => x + dims[0] * (y + dims[1] * z);
  const starts = new Int32Array(dims[0] * dims[1] * dims[2] + 1);
  const home = new Int32Array(count);
  for (let t = 0; t < count; t++) {
    home[t] = key(
      ...([0, 1, 2].map((a) => cellOf(targets[t * 3 + a]!, a)) as [number, number, number]),
    );
    starts[home[t]! + 1]!++;
  }
  for (let c = 0; c < starts.length - 1; c++) starts[c + 1]! += starts[c]!;
  const members = new Int32Array(count);
  const fill = starts.slice(0, -1);
  for (let t = 0; t < count; t++) members[fill[home[t]!]!++] = t;

  const nearest = new Int32Array(points.length / 3);
  const widest = Math.max(...dims);
  for (let p = 0; p < nearest.length; p++) {
    const q = [points[p * 3]!, points[p * 3 + 1]!, points[p * 3 + 2]!];
    const c = q.map(cellOf) as [number, number, number];
    let best = Infinity;
    let found = -1;
    for (let r = 0; ; r++) {
      // Only the shell of cells at Chebyshev distance r from c is new.
      for (let z = c[2] - r; z <= c[2] + r; z++) {
        if (z < 0 || z >= dims[2]) continue;
        for (let y = c[1] - r; y <= c[1] + r; y++) {
          if (y < 0 || y >= dims[1]) continue;
          const edge = Math.abs(z - c[2]) === r || Math.abs(y - c[1]) === r;
          for (let x = c[0] - r; x <= c[0] + r; x += edge || r === 0 ? 1 : 2 * r) {
            if (x < 0 || x >= dims[0]) continue;
            const k = key(x, y, z);
            for (let m = starts[k]!; m < starts[k + 1]!; m++) {
              const t = members[m]! * 3;
              const d =
                (targets[t]! - q[0]!) ** 2 +
                (targets[t + 1]! - q[1]!) ** 2 +
                (targets[t + 2]! - q[2]!) ** 2;
              if (d < best) {
                best = d;
                found = members[m]!;
              }
            }
          }
        }
      }
      // Every target outside the searched cube lies farther than the cube's nearest face.
      const margin = Math.min(
        ...[0, 1, 2].flatMap((a) => [
          q[a]! - (lo[a]! + (c[a]! - r) * cell),
          lo[a]! + (c[a]! + r + 1) * cell - q[a]!,
        ]),
      );
      if ((found >= 0 && margin > 0 && best <= margin * margin) || r > widest) break;
    }
    nearest[p] = found;
  }
  return nearest;
}

/** Each atlas's source_label_id at every vertex of one hemisphere, from its full-resolution sphere.reg. */
export function readAtlases(
  fsaverage: Fsaverage,
  hemi: Hemisphere,
  sphereReg: Float32Array,
): AtlasLabels {
  const count = layers.vertices;
  // fsaverage's vertices sit about 0.9 mm apart on its 100 mm sphere.
  const nearest = nearestPoints(sphereReg, fsaverage.sphere, 2);
  const h = layers.hemispheres.indexOf(hemi);
  return Object.fromEntries(
    FSAVERAGE_ATLASES.map((atlas, a) => {
      const layer = fsaverage.labels.subarray((a * 2 + h) * count, (a * 2 + h + 1) * count);
      return [atlas, Int16Array.from(nearest, (vertex) => layer[vertex]!)];
    }),
  ) as AtlasLabels;
}
