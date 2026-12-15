import { multiply, type Affine, type LabelGrid } from './lines.ts';

/** Where a fit starts its rotation about the left–right axis, in degrees: heads are pitched in a scanner. */
const PITCH_STARTS = [-30, -15, 0, 15, 30];
/** The first simplex's reach on each parameter: degrees, then millimetres. */
const REACH = [5, 5, 5, 5, 5, 5];
const TOLERANCE = 1e-5;
const MAX_STEPS = 2000;
/** How far a fitted parameter is moved, each way, to see the cost rise: degrees, then millimetres. */
const PROBE = 2;

/** Rotations about x, y and z in turn (degrees) around `centre`, then a translation (mm). */
export function rigid(p: readonly number[], centre: readonly number[]): number[] {
  const [cx, sx] = [Math.cos((p[0]! * Math.PI) / 180), Math.sin((p[0]! * Math.PI) / 180)];
  const [cy, sy] = [Math.cos((p[1]! * Math.PI) / 180), Math.sin((p[1]! * Math.PI) / 180)];
  const [cz, sz] = [Math.cos((p[2]! * Math.PI) / 180), Math.sin((p[2]! * Math.PI) / 180)];
  // Rz · Ry · Rx.
  const r = [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
  const out = Array.from<number>({ length: 16 }).fill(0);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) out[row * 4 + column] = r[row]![column]!;
    out[row * 4 + 3] =
      centre[row]! +
      p[3 + row]! -
      (r[row]![0]! * centre[0]! + r[row]![1]! * centre[1]! + r[row]![2]! * centre[2]!);
  }
  out[15] = 1;
  return out;
}

/** The mean of `distance`, read trilinearly, at `points` moved by `m`; `outside` beyond the grid. */
export function meanDistance(
  points: Float32Array,
  m: Affine,
  distance: Float32Array,
  shape: readonly [number, number, number],
  outside: number,
): number {
  const [nx, ny, nz] = shape;
  let sum = 0;
  for (let at = 0; at < points.length; at += 3) {
    const [x, y, z] = [points[at]!, points[at + 1]!, points[at + 2]!];
    const i = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
    const j = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
    const k = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
    if (!(i >= 0 && j >= 0 && k >= 0 && i <= nx - 1 && j <= ny - 1 && k <= nz - 1)) {
      sum += outside;
      continue;
    }
    const [i0, j0, k0] = [
      Math.min(nx - 2, i | 0),
      Math.min(ny - 2, j | 0),
      Math.min(nz - 2, k | 0),
    ];
    const [u, v, w] = [i - i0, j - j0, k - k0];
    const base = i0 + nx * (j0 + ny * k0);
    const at2 = (di: number, dj: number, dk: number) => distance[base + di + nx * (dj + ny * dk)]!;
    sum +=
      (1 - w) *
        ((1 - v) * ((1 - u) * at2(0, 0, 0) + u * at2(1, 0, 0)) +
          v * ((1 - u) * at2(0, 1, 0) + u * at2(1, 1, 0))) +
      w *
        ((1 - v) * ((1 - u) * at2(0, 0, 1) + u * at2(1, 0, 1)) +
          v * ((1 - u) * at2(0, 1, 1) + u * at2(1, 1, 1)));
  }
  return sum / (points.length / 3);
}

/** Nelder and Mead's simplex descent (Comput. J. 7, 1965), with the usual coefficients 1, 2, ½, ½. */
export function descend(
  cost: (p: number[]) => number,
  start: readonly number[],
): { p: number[]; cost: number } {
  const n = start.length;
  const simplex = [
    start,
    ...start.map((_, axis) => start.map((value, k) => value + (k === axis ? REACH[k]! : 0))),
  ].map((p) => ({ p: [...p], cost: cost([...p]) }));
  for (let step = 0; step < MAX_STEPS; step++) {
    simplex.sort((a, b) => a.cost - b.cost);
    const [best, worst, second] = [simplex[0]!, simplex[n]!, simplex[n - 1]!];
    if (worst.cost - best.cost < TOLERANCE) break;
    const centroid = start.map(
      (_, k) => simplex.slice(0, n).reduce((sum, { p }) => sum + p[k]!, 0) / n,
    );
    const along = (t: number) => {
      const p = centroid.map((value, k) => value + t * (worst.p[k]! - value));
      return { p, cost: cost(p) };
    };
    const reflected = along(-1);
    if (reflected.cost < best.cost) {
      const expanded = along(-2);
      simplex[n] = expanded.cost < reflected.cost ? expanded : reflected;
    } else if (reflected.cost < second.cost) {
      simplex[n] = reflected;
    } else {
      const contracted = along(reflected.cost < worst.cost ? -0.5 : 0.5);
      if (contracted.cost < Math.min(reflected.cost, worst.cost)) simplex[n] = contracted;
      else
        for (let index = 1; index <= n; index++) {
          const p = simplex[index]!.p.map((value, k) => best.p[k]! + 0.5 * (value - best.p[k]!));
          simplex[index] = { p, cost: cost(p) };
        }
    }
  }
  simplex.sort((a, b) => a.cost - b.cost);
  return simplex[0]!;
}

export interface Fit {
  /** `points`' frame to the grid's millimetres, row-major. */
  matrix: number[];
  /** Mean distance of the moved points to the target, mm. */
  cost: number;
  /** The cost each start reached. */
  starts: { pitch: number; cost: number }[];
  /**
   * The smallest rise of the cost, mm, over a move of `PROBE` on one parameter, either way. The
   * cost counts only points off the target, so points that sit loosely inside it barely raise it,
   * and their placement is then not determined.
   */
  rise: number;
}

/**
 * The rigid placement of `points` (mm, any frame) on a target: `distance` holds, per voxel of `grid`
 * (1 mm voxels), the distance to the target capped at `cap`. The points' centroid starts on
 * `target`'s; each start is descended and the lowest mean distance kept.
 */
export function fitRigid(
  points: Float32Array,
  distance: Float32Array,
  grid: LabelGrid,
  target: readonly number[],
  cap: number,
): Fit {
  const centre = [0, 0, 0];
  for (let at = 0; at < points.length; at++) centre[at % 3]! += points[at]! / (points.length / 3);
  const cost = (p: number[]) =>
    meanDistance(points, multiply(grid.toVoxel, rigid(p, centre)), distance, grid.shape, cap);
  const runs = PITCH_STARTS.map((pitch) => {
    // A second descent from where the first ended leaves a simplex that shrank onto a ridge.
    const first = descend(cost, [
      pitch,
      0,
      0,
      ...target.map((value, axis) => value - centre[axis]!),
    ]);
    return { pitch, ...descend(cost, first.p) };
  });
  const best = runs.reduce((a, b) => (b.cost < a.cost ? b : a));
  const rises = best.p.flatMap((_, k) =>
    [-PROBE, PROBE].map(
      (move) =>
        cost(best.p.map((value, index) => (index === k ? value + move : value))) - best.cost,
    ),
  );
  return {
    matrix: rigid(best.p, centre),
    cost: best.cost,
    starts: runs.map(({ pitch, cost }) => ({ pitch, cost })),
    rise: Math.min(...rises),
  };
}
