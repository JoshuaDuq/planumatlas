// A lesion filled with the other hemisphere's tissue, mirrored, so that MindSnap and TopoFit read a
// brain without it; and the side of the lesion's voxels.
import { GRID } from '../anatomy.ts';
import { DESIKAN_LABELS, LESION_CODES } from '../mindsnap.ts';
import { distanceTo } from '../tracts/edt.ts';
import { eachPiece } from './pieces.ts';

const [N] = GRID;
/** The fill is full inside the lesion and fades into the scan over this distance outside it, mm. */
export const FEATHER = 4;
/**
 * The most of the mirrored tissue that may itself lie in the lesion. The 12 strokes the fill was
 * tested on reach 7%.
 */
export const MOST_MIRRORED = 0.1;
/** A piece with this share of its voxels on one side belongs to that side whole. */
const ONE_SIDED = 0.9;
/** The left and right codes whose centroids fix the plane between the hemispheres. */
const PAIRS: readonly (readonly [number, number])[] = [
  [10, 49],
  [11, 50],
  [12, 51],
  [13, 52],
  [17, 53],
  [18, 54],
  [26, 58],
  [28, 60],
  [4, 43],
  [7, 46],
  [8, 47],
  ...[...DESIKAN_LABELS.keys()].map((label) => [1000 + label, 2000 + label] as const),
];
const FEWEST_VOXELS = 200;
const FEWEST_PAIRS = 6;

type Point = [number, number, number];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The plane between the hemispheres, in voxels: a point's `normal` component over `offset` is right of it. */
export interface MidPlane {
  normal: Point;
  offset: number;
}

/** Marks the codes with a voxel within `steps` faces of the mask. */
function codesNear(codes: Uint16Array, mask: Uint8Array, steps: number): Uint8Array {
  const near = new Uint8Array(0x10000);
  let edge: number[] = [];
  const seen = mask.slice();
  for (let v = 0; v < mask.length; v++) if (mask[v]) edge.push(v);
  for (let step = 0; step <= steps; step++) {
    const next: number[] = [];
    for (const v of edge) {
      near[codes[v]!] = 1;
      if (step === steps) continue;
      const x = v % N;
      const y = Math.floor(v / N) % N;
      const z = Math.floor(v / (N * N));
      const take = (u: number) => {
        if (seen[u]) return;
        seen[u] = 1;
        next.push(u);
      };
      if (x > 0) take(v - 1);
      if (x < N - 1) take(v + 1);
      if (y > 0) take(v - N);
      if (y < N - 1) take(v + N);
      if (z > 0) take(v - N * N);
      if (z < N - 1) take(v + N * N);
    }
    edge = next;
  }
  return near;
}

/**
 * The plane that best mirrors each left structure's centroid onto its right one (soft L1, by
 * iteratively reweighted Gauss–Newton steps). A pair with a structure within 4 voxels of the lesion,
 * or under 200 voxels, is left out. Null where fewer than 6 pairs remain.
 */
export function midPlane(codes: Uint16Array, mask: Uint8Array): MidPlane | null {
  const near = codesNear(codes, mask, 4);
  const sums = new Map<number, [number, number, number, number]>(
    PAIRS.flat().map((code) => [code, [0, 0, 0, 0]]),
  );
  for (let v = 0; v < codes.length; v++) {
    const sum = codes[v] ? sums.get(codes[v]!) : undefined;
    if (!sum) continue;
    sum[0] += v % N;
    sum[1] += Math.floor(v / N) % N;
    sum[2] += Math.floor(v / (N * N));
    sum[3]++;
  }
  const centre = (code: number): Point | null => {
    const [x, y, z, n] = sums.get(code)!;
    return n >= FEWEST_VOXELS && !near[code] ? [x / n, y / n, z / n] : null;
  };
  const pairs = PAIRS.flatMap(([left, right]) => {
    const [l, r] = [centre(left), centre(right)];
    return l && r ? [[l, r] as const] : [];
  });
  if (pairs.length < FEWEST_PAIRS) return null;
  const unit = (v: Point): Point => {
    const length = Math.hypot(...v);
    return [v[0] / length, v[1] / length, v[2] / length];
  };
  let normal = unit(
    [0, 1, 2].map((a) => pairs.reduce((sum, [l, r]) => sum + r[a]! - l[a]!, 0)) as Point,
  );
  let offset =
    pairs.reduce((sum, [l, r]) => sum + (dot(l, normal) + dot(r, normal)) / 2, 0) / pairs.length;
  for (let step = 0; step < 100; step++) {
    // Two directions across the normal and the offset.
    const least = normal.map(Math.abs).indexOf(Math.min(...normal.map(Math.abs)));
    const axis = [0, 1, 2].map((a) => +(a === least)) as Point;
    const u = unit(axis.map((value, a) => value - dot(axis, normal) * normal[a]!) as Point);
    const w: Point = [
      normal[1] * u[2] - normal[2] * u[1],
      normal[2] * u[0] - normal[0] * u[2],
      normal[0] * u[1] - normal[1] * u[0],
    ];
    const normalEquations = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
    for (const [l, r] of pairs) {
      const across = dot(l, normal) - offset;
      for (let a = 0; a < 3; a++) {
        const residual = l[a]! - 2 * across * normal[a]! - r[a]!;
        const slopes = [
          -2 * (dot(l, u) * normal[a]! + across * u[a]!),
          -2 * (dot(l, w) * normal[a]! + across * w[a]!),
          2 * normal[a]!,
        ];
        const weight = 1 / Math.sqrt(1 + residual * residual);
        for (let p = 0; p < 3; p++) {
          for (let q = 0; q < 3; q++) normalEquations[p]![q]! += weight * slopes[p]! * slopes[q]!;
          normalEquations[p]![3]! -= weight * slopes[p]! * residual;
        }
      }
    }
    const [du, dw, shift] = solve(normalEquations);
    normal = unit(normal.map((value, a) => value + du! * u[a]! + dw! * w[a]!) as Point);
    offset += shift!;
    if (Math.abs(du!) + Math.abs(dw!) < 1e-10 && Math.abs(shift!) < 1e-8) break;
  }
  return { normal, offset };
}

/** Three equations' solution, each a row of coefficients and its right side. */
function solve(rows: number[][]): number[] {
  for (let p = 0; p < 3; p++) {
    const best = [0, 1, 2]
      .slice(p)
      .reduce((a, b) => (Math.abs(rows[b]![p]!) > Math.abs(rows[a]![p]!) ? b : a));
    [rows[p], rows[best]] = [rows[best]!, rows[p]!];
    if (!rows[p]![p]) throw new Error('The structures’ centroids fix no plane');
    for (let r = 0; r < 3; r++) {
      if (r === p) continue;
      const factor = rows[r]![p]! / rows[p]![p]!;
      for (let c = p; c < 4; c++) rows[r]![c]! -= factor * rows[p]![c]!;
    }
  }
  return rows.map((row, r) => row[3]! / row[r]!);
}

/** A voxel position's mirror image across the plane. */
function mirrored({ normal, offset }: MidPlane, x: number, y: number, z: number): Point {
  const twice = 2 * (x * normal[0] + y * normal[1] + z * normal[2] - offset);
  return [x - twice * normal[0], y - twice * normal[1], z - twice * normal[2]];
}

/** The share of the lesion's mirror image that lies in the lesion. */
export function mirroredShare(mask: Uint8Array, plane: MidPlane): number {
  let voxels = 0;
  let within = 0;
  for (let v = 0; v < mask.length; v++) {
    if (!mask[v]) continue;
    voxels++;
    const [x, y, z] = mirrored(plane, v % N, Math.floor(v / N) % N, Math.floor(v / (N * N))).map(
      Math.round,
    ) as Point;
    if (Math.min(x, y, z) >= 0 && Math.max(x, y, z) < N && mask[x + N * (y + N * z)]) within++;
  }
  return within / voxels;
}

/** The scan with the lesion's tissue replaced by its mirror image, faded into the scan over `FEATHER`. */
export function filledScan(
  t1: Uint8Array,
  mask: Uint8Array,
  plane: MidPlane,
): Uint8Array<ArrayBuffer> {
  const out = Uint8Array.from(t1);
  const distance = distanceTo(mask, [N, N, N], FEATHER);
  const last = N - 1;
  for (let v = 0; v < t1.length; v++) {
    const weight = 1 - distance[v]! / FEATHER;
    if (weight <= 0) continue;
    const [x, y, z] = mirrored(plane, v % N, Math.floor(v / N) % N, Math.floor(v / (N * N)));
    let value = 0;
    if (Math.min(x, y, z) >= 0 && Math.max(x, y, z) <= last) {
      const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
      const [fx, fy, fz] = [x - i, y - j, z - k];
      for (let c = 0; c < 8; c++) {
        const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
        const share = (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (d ? fz : 1 - fz);
        if (share) value += share * t1[i + a + N * (j + b + N * (k + d))]!;
      }
    }
    out[v] = Math.round(weight * value + (1 - weight) * t1[v]!);
  }
  return out;
}

/**
 * The codes with the lesion's voxels as FreeSurfer's lesion of their side. A face-connected piece at
 * least 90% on one side of the plane is of that side; another is divided at the plane.
 */
export function withLesion(
  codes: Uint16Array,
  mask: Uint8Array,
  { normal, offset }: MidPlane,
): Uint16Array<ArrayBuffer> {
  const out = Uint16Array.from(codes);
  const isRight = (v: number) =>
    +(
      (v % N) * normal[0] +
        (Math.floor(v / N) % N) * normal[1] +
        Math.floor(v / (N * N)) * normal[2] >
      offset
    );
  eachPiece(mask, GRID, (piece) => {
    const right = piece.reduce((sum, v) => sum + isRight(v), 0) / piece.length;
    const whole = right >= ONE_SIDED ? 1 : 1 - right >= ONE_SIDED ? 0 : null;
    for (const v of piece) out[v] = (whole ?? isRight(v)) ? LESION_CODES.right : LESION_CODES.left;
  });
  return out;
}
