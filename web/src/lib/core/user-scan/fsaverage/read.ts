// fsaverage's cortical atlases, language atlas and body map on the reader's surfaces, read through their
// registered sphere: the forward nearest-neighbour sphere.reg transfer scripts/prepare_subject.py gives CDMD.
// Its files come from scripts/prepare_scan_fsaverage.py (register/register.ts loads them).
import type { Surface } from '../register/surface-file.ts';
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
  /** LanA by hemisphere by vertex: round(255 p), p the share of its group whose language network holds the vertex. */
  language: Uint8Array;
  /**
   * The body map by hemisphere by vertex: in the low two bits the part whose group z is largest where
   * it reaches the floor (0 none), then a bit per part whose own z reaches it.
   */
  body: Uint8Array;
}

export const FSAVERAGE_ATLASES = layers.atlases as readonly AtlasId[];
/** The Destrieux labels of the body map's central strip (config/body-map.yaml). */
export const BODY_STRIP: readonly string[] = layers.strip;

/** The weights of the point of triangle (a, b, c) closest to p (Ericson, Real-Time Collision Detection 5.1.5), and its squared distance. */
function closestOnTriangle(p: number[], a: number[], b: number[], c: number[]): number[] {
  const sub = (u: number[], v: number[]) => [u[0]! - v[0]!, u[1]! - v[1]!, u[2]! - v[2]!];
  const dot = (u: number[], v: number[]) => u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  const ab = sub(b, a),
    ac = sub(c, a);
  const at = (u: number, v: number, w: number) => {
    const q = [0, 1, 2].map((k) => u * a[k]! + v * b[k]! + w * c[k]! - p[k]!);
    return [u, v, w, dot(q, q)];
  };
  const ap = sub(p, a);
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return at(1, 0, 0);
  const bp = sub(p, b);
  const d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(0, 1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(1 - d1 / (d1 - d3), d1 / (d1 - d3), 0);
  const cp = sub(p, c);
  const d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(0, 0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(1 - d2 / (d2 - d6), 0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(0, 1 - w, w);
  }
  const sum = va + vb + vc;
  return at(va / sum, vb / sum, vc / sum);
}

/**
 * Each of `points` on a surface: the triangle that holds its closest point, among those around its
 * nearest vertex, as its offset in `faces`, and that point's weight at each of the triangle's corners.
 */
function closestPoints(points: Float32Array, { vertices, faces }: Surface) {
  const count = vertices.length / 3;
  // Each vertex's triangles.
  const starts = new Int32Array(count + 1);
  for (const v of faces) starts[v + 1]!++;
  for (let v = 0; v < count; v++) starts[v + 1]! += starts[v]!;
  const around = new Int32Array(faces.length);
  const fill = starts.slice(0, -1);
  for (let i = 0; i < faces.length; i++) around[fill[faces[i]!]!++] = i - (i % 3);
  const xyz = (from: Float32Array, v: number) => [from[v * 3]!, from[v * 3 + 1]!, from[v * 3 + 2]!];
  // The remeshed vertices sit about 1 mm apart.
  const nearest = nearestPoints(points, vertices, 2);
  const held = new Int32Array(nearest.length);
  const weights = new Float64Array(nearest.length * 3);
  for (let p = 0; p < nearest.length; p++) {
    const point = xyz(points, p);
    const v = nearest[p]!;
    let best = [0, 0, 0, Infinity];
    for (let k = starts[v]!; k < starts[v + 1]!; k++) {
      const f = around[k]!;
      const found = closestOnTriangle(
        point,
        xyz(vertices, faces[f]!),
        xyz(vertices, faces[f + 1]!),
        xyz(vertices, faces[f + 2]!),
      );
      if (found[3]! < best[3]!) [best, held[p]] = [found, f];
    }
    weights.set(best.slice(0, 3), p * 3);
  }
  return { held, weights };
}

/**
 * The registered sphere of the remeshed white surface at each of `points`, the fitted surface's
 * vertices: a point takes the registered position of its closest point on the triangles around its
 * nearest remeshed vertex, scaled to the sphere's mean radius.
 */
export function carrySphere(
  points: Float32Array,
  surface: Surface,
  sphere: Float32Array,
): Float32Array {
  const { faces } = surface;
  const count = surface.vertices.length / 3;
  let radius = 0;
  for (let v = 0; v < count; v++)
    radius += Math.hypot(sphere[v * 3]!, sphere[v * 3 + 1]!, sphere[v * 3 + 2]!);
  radius /= count;
  const { held, weights } = closestPoints(points, surface);
  const out = new Float32Array(points.length);
  for (let p = 0; p < held.length; p++) {
    const f = held[p]!;
    const at = [0, 1, 2].map(
      (k) =>
        weights[p * 3]! * sphere[faces[f]! * 3 + k]! +
        weights[p * 3 + 1]! * sphere[faces[f + 1]! * 3 + k]! +
        weights[p * 3 + 2]! * sphere[faces[f + 2]! * 3 + k]!,
    );
    const scale = radius / Math.hypot(at[0]!, at[1]!, at[2]!);
    out.set(
      at.map((value) => value * scale),
      p * 3,
    );
  }
  return out;
}

/** A value of each vertex of a surface at each of `points`, read at the point's closest point on it. */
export function carryValues(
  points: Float32Array,
  surface: Surface,
  values: Float32Array,
): Float32Array {
  const { faces } = surface;
  if (values.length !== surface.vertices.length / 3)
    throw new Error('The surface does not hold a value per vertex');
  const { held, weights } = closestPoints(points, surface);
  return Float32Array.from(
    held,
    (f, p) =>
      weights[p * 3]! * values[faces[f]!]! +
      weights[p * 3 + 1]! * values[faces[f + 1]!]! +
      weights[p * 3 + 2]! * values[faces[f + 2]!]!,
  );
}

/**
 * The index of each point's nearest target (x y z each), found on a uniform grid of `cell` mm; with
 * `accept`, the nearest target it accepts, -1 where it accepts none.
 */
export function nearestPoints(
  points: Float32Array,
  targets: Float32Array,
  cell: number,
  accept?: (point: number, target: number) => boolean,
): Int32Array {
  const count = targets.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < count; t++)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, targets[t * 3 + a]!);
      hi[a] = Math.max(hi[a]!, targets[t * 3 + a]!);
    }
  const [lx, ly, lz] = lo as [number, number, number];
  const size = (a: number) => Math.floor((hi[a]! - lo[a]!) / cell) + 1;
  const [dx, dy, dz] = [size(0), size(1), size(2)];
  const cellOf = (value: number, l: number, d: number) =>
    Math.min(d - 1, Math.max(0, Math.floor((value - l) / cell)));
  const key = (x: number, y: number, z: number) => x + dx * (y + dy * z);
  const starts = new Int32Array(dx * dy * dz + 1);
  const home = new Int32Array(count);
  for (let t = 0; t < count; t++) {
    home[t] = key(
      cellOf(targets[t * 3]!, lx, dx),
      cellOf(targets[t * 3 + 1]!, ly, dy),
      cellOf(targets[t * 3 + 2]!, lz, dz),
    );
    starts[home[t]! + 1]!++;
  }
  for (let c = 0; c < starts.length - 1; c++) starts[c + 1]! += starts[c]!;
  const members = new Int32Array(count);
  const fill = starts.slice(0, -1);
  for (let t = 0; t < count; t++) members[fill[home[t]!]!++] = t;

  // Scalar coordinates throughout: this runs for every ribbon voxel and every vertex.
  const nearest = new Int32Array(points.length / 3);
  const widest = Math.max(dx, dy, dz);
  for (let p = 0; p < nearest.length; p++) {
    const qx = points[p * 3]!;
    const qy = points[p * 3 + 1]!;
    const qz = points[p * 3 + 2]!;
    const cx = cellOf(qx, lx, dx);
    const cy = cellOf(qy, ly, dy);
    const cz = cellOf(qz, lz, dz);
    let best = Infinity;
    let found = -1;
    for (let r = 0; ; r++) {
      // Only the shell of cells at Chebyshev distance r from (cx, cy, cz) is new.
      for (let z = cz - r; z <= cz + r; z++) {
        if (z < 0 || z >= dz) continue;
        for (let y = cy - r; y <= cy + r; y++) {
          if (y < 0 || y >= dy) continue;
          const edge = Math.abs(z - cz) === r || Math.abs(y - cy) === r;
          for (let x = cx - r; x <= cx + r; x += edge || r === 0 ? 1 : 2 * r) {
            if (x < 0 || x >= dx) continue;
            const k = key(x, y, z);
            for (let m = starts[k]!; m < starts[k + 1]!; m++) {
              const t = members[m]! * 3;
              const d =
                (targets[t]! - qx) ** 2 + (targets[t + 1]! - qy) ** 2 + (targets[t + 2]! - qz) ** 2;
              if (d < best && (!accept || accept(p, members[m]!))) {
                best = d;
                found = members[m]!;
              }
            }
          }
        }
      }
      // Every target outside the searched cube lies farther than the cube's nearest face.
      const margin = Math.min(
        qx - (lx + (cx - r) * cell),
        lx + (cx + r + 1) * cell - qx,
        qy - (ly + (cy - r) * cell),
        ly + (cy + r + 1) * cell - qy,
        qz - (lz + (cz - r) * cell),
        lz + (cz + r + 1) * cell - qz,
      );
      if ((found >= 0 && margin > 0 && best <= margin * margin) || r > widest) break;
    }
    nearest[p] = found;
  }
  return nearest;
}

/**
 * Every vertex of one hemisphere reads its nearest fsaverage vertex on its sphere.reg: each atlas's
 * source_label_id there, the language atlas's byte and the body map's.
 */
export function readLayers(
  fsaverage: Fsaverage,
  hemi: Hemisphere,
  sphereReg: Float32Array,
): { labels: AtlasLabels; language: Uint8Array; body: Uint8Array } {
  const count = layers.vertices;
  // fsaverage's vertices sit about 0.9 mm apart on its 100 mm sphere.
  const nearest = nearestPoints(sphereReg, fsaverage.sphere, 2);
  const h = layers.hemispheres.indexOf(hemi);
  const carried = (bytes: Uint8Array) => {
    const own = bytes.subarray(h * count, (h + 1) * count);
    return Uint8Array.from(nearest, (vertex) => own[vertex]!);
  };
  return {
    labels: Object.fromEntries(
      FSAVERAGE_ATLASES.map((atlas, a) => {
        const layer = fsaverage.labels.subarray((a * 2 + h) * count, (a * 2 + h + 1) * count);
        return [atlas, Int16Array.from(nearest, (vertex) => layer[vertex]!)];
      }),
    ) as AtlasLabels,
    language: carried(fsaverage.language),
    body: carried(fsaverage.body),
  };
}
