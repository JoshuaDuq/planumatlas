// FreeSurfer 8.2's curvature of a surface (utils/mrisurf_metricProperties.cpp
// MRIScomputeSecondFundamentalForm, on the 2-connected neighbourhood) and the columns of aparc.stats
// that mris_anatomical_stats measures on the white surface with it.

/** Each vertex's curvature as FreeSurfer stores it, single precision. */
export interface SurfaceCurvature {
  /** Mean curvature (k1 + k2) / 2, mm⁻¹: positive where the surface folds inward, in a sulcus. */
  mean: Float32Array;
  /** Gaussian curvature k1 k2, mm⁻². */
  gaussian: Float32Array;
  /** The principal curvatures, k1 the larger in magnitude where the fit is well conditioned. */
  k1: Float32Array;
  k2: Float32Array;
  /** A third of the area of the vertex's triangles, mm². */
  area: Float32Array;
}

/**
 * The columns of aparc.stats besides GrayVol and the thickness, by FreeSurfer's names, with the units
 * aparc.stats states and the decimals the CSV keeps.
 */
export const SURFACE_COLUMNS = {
  NumVert: { unit: 'unitless', decimals: 0 },
  SurfArea: { unit: 'mm2', decimals: 2 },
  MeanCurv: { unit: 'mm-1', decimals: 4 },
  GausCurv: { unit: 'mm-2', decimals: 4 },
  FoldInd: { unit: 'unitless', decimals: 2 },
  CurvInd: { unit: 'unitless', decimals: 2 },
} as const;

export type SurfaceColumn = keyof typeof SURFACE_COLUMNS;

/**
 * The columns a scan segmented and fitted in the browser gives: those whose median regional difference
 * from FreeSurfer's was 10% or less on each of three test heads (docs/features/your-scan.md ›
 * Curvature). TopoFit's mesh is about twice as dense as FreeSurfer's, so NumVert, MeanCurv and
 * GausCurv, which count vertices or weigh each by its area, fell 45–83% off; FoldInd and CurvInd 9–17%.
 */
export const SCAN_SURFACE_COLUMNS: readonly SurfaceColumn[] = ['SurfArea'];

/** The columns a subject folder FreeSurfer 8 or later wrote gives: all of them. */
export const SUBJECT_SURFACE_COLUMNS = Object.keys(SURFACE_COLUMNS) as readonly SurfaceColumn[];

/**
 * The columns a subject folder of an earlier FreeSurfer gives (statistics.ts `olderFolder`). On
 * FreeSurfer 5.2's bert, FreeSurfer 8.2 gave MeanCurv, GausCurv, FoldInd and CurvInd a median 10–44%
 * apart from the folder's own aparc.stats, NumVert and SurfArea equal to it.
 */
export const OLDER_FOLDER_COLUMNS: readonly SurfaceColumn[] = ['NumVert', 'SurfArea'];

/** A region's `given` columns as the statistics file keeps them: at the CSV's decimals. */
export function givenSurface(
  columns: Partial<Record<SurfaceColumn, number>>,
  given: readonly SurfaceColumn[],
): Partial<Record<SurfaceColumn, number>> {
  return Object.fromEntries(
    given.map((column) => {
      const value = columns[column];
      if (value === undefined) throw new Error(`${column} was not measured`);
      return [column, +value.toFixed(SURFACE_COLUMNS[column].decimals)];
    }),
  );
}

const FLT_EPSILON = 1.1920929e-7;
// mrisurf_base.h: a fit whose normal matrix is this ill-conditioned takes the extreme ratios instead.
const ILL_CONDITIONED = 500000;
// matrix.cpp MatrixSVDInverse: singular values below this share of the largest are dropped.
const TOO_SMALL = 1e-4;

/** Each vertex's neighbours one edge away, as offsets into `list`. */
function edgeNeighbours(faces: Uint32Array, count: number) {
  const degree = new Uint32Array(count + 1);
  for (const vertex of faces) degree[vertex + 1]! += 2;
  for (let v = 0; v < count; v++) degree[v + 1]! += degree[v]!;
  const filled = degree.slice(0, count);
  const all = new Uint32Array(degree[count]!);
  for (let f = 0; f < faces.length; f += 3) {
    for (let k = 0; k < 3; k++) {
      const v = faces[f + k]!;
      all[filled[v]!++] = faces[f + ((k + 1) % 3)]!;
      all[filled[v]!++] = faces[f + ((k + 2) % 3)]!;
    }
  }
  // Each neighbour once.
  const start = new Uint32Array(count + 1);
  const list = new Uint32Array(all.length / 2 + count);
  const seen = new Int32Array(count).fill(-1);
  let at = 0;
  for (let v = 0; v < count; v++) {
    start[v] = at;
    for (let i = degree[v]!; i < degree[v + 1]!; i++) {
      const n = all[i]!;
      if (seen[n] === v) continue;
      seen[n] = v;
      list[at++] = n;
    }
  }
  start[count] = at;
  return { start, list: list.subarray(0, at) };
}

/**
 * Each vertex's unit normal, the normalised sum of its triangles' unit normals, and its area, a
 * third of its triangles' (MRIScomputeMetricProperties, with UnitizeNormalFace and fix_vertex_area).
 */
function normalsAndAreas(positions: Float32Array, faces: Uint32Array) {
  const count = positions.length / 3;
  const normals = new Float64Array(count * 3);
  const area = new Float32Array(count);
  const thirds = new Float64Array(count);
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]! * 3, faces[f + 1]! * 3, faces[f + 2]! * 3];
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    for (const corner of [a, b, c]) {
      thirds[corner / 3]! += length / 6;
      if (length > 0) {
        normals[corner]! += nx / length;
        normals[corner + 1]! += ny / length;
        normals[corner + 2]! += nz / length;
      }
    }
  }
  for (let v = 0; v < count; v++) {
    const length = Math.hypot(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!);
    if (length > 0) for (let k = 0; k < 3; k++) normals[v * 3 + k]! /= length;
    area[v] = thirds[v]!;
  }
  return { normals, area };
}

/** A third of the area of each vertex's triangles, mm². */
export const vertexAreas = (positions: Float32Array, faces: Uint32Array): Float32Array =>
  normalsAndAreas(positions, faces).area;

/** The eigenvalues and unit eigenvectors (rows of `vectors`) of a symmetric 3 × 3 matrix, by Jacobi rotations. */
function symmetricEigen(m: Float64Array, values: Float64Array, vectors: Float64Array): void {
  const a = Float64Array.from(m);
  vectors.fill(0);
  vectors[0] = vectors[4] = vectors[8] = 1;
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = Math.abs(a[1]!) + Math.abs(a[2]!) + Math.abs(a[5]!);
    if (off <= 1e-300 || off <= 1e-15 * (Math.abs(a[0]!) + Math.abs(a[4]!) + Math.abs(a[8]!)))
      break;
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      const apq = a[p * 3 + q]!;
      if (apq === 0) continue;
      const theta = (a[q * 3 + q]! - a[p * 3 + p]!) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = a[k * 3 + p]!;
        const akq = a[k * 3 + q]!;
        a[k * 3 + p] = c * akp - s * akq;
        a[k * 3 + q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p * 3 + k]!;
        const aqk = a[q * 3 + k]!;
        a[p * 3 + k] = c * apk - s * aqk;
        a[q * 3 + k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vpk = vectors[p * 3 + k]!;
        const vqk = vectors[q * 3 + k]!;
        vectors[p * 3 + k] = c * vpk - s * vqk;
        vectors[q * 3 + k] = s * vpk + c * vqk;
      }
    }
  }
  values[0] = a[0]!;
  values[1] = a[4]!;
  values[2] = a[8]!;
}

/**
 * FreeSurfer's curvature at each vertex of a surface wound outward, mm (MRIScomputeSecondFundamentalForm
 * after MRISsetNeighborhoodSizeAndDist(2), as mris_anatomical_stats and mris_curvature -w compute it).
 * A quadratic z = A u² + 2B uv + C v² is fitted by least squares to the heights of the vertices up to
 * two edges away over the vertex's tangent plane; the principal curvatures are the eigenvalues of
 * 2 [[A, B], [B, C]], the larger in magnitude first. Where the fit's normal matrix has a condition
 * number of 500,000 or more, they are the largest and smallest height over squared distance instead.
 */
export function surfaceCurvature(positions: Float32Array, faces: Uint32Array): SurfaceCurvature {
  const count = positions.length / 3;
  if (!Number.isInteger(count) || faces.length % 3) throw new Error('Not a triangle surface');
  for (const vertex of faces) if (vertex >= count) throw new Error('A face names no vertex');
  const { start, list } = edgeNeighbours(faces, count);
  const { normals, area } = normalsAndAreas(positions, faces);
  const mean = new Float32Array(count);
  const gaussian = new Float32Array(count);
  const k1s = new Float32Array(count);
  const k2s = new Float32Array(count);
  const stamp = new Int32Array(count).fill(-1);
  const ring = new Uint32Array(1024);
  const normal = new Float64Array(9);
  const values = new Float64Array(3);
  const vectors = new Float64Array(9);
  for (let v = 0; v < count; v++) {
    // The vertices one and two edges away.
    stamp[v] = v;
    let size = 0;
    for (let i = start[v]!; i < start[v + 1]!; i++) {
      stamp[list[i]!] = v;
      ring[size++] = list[i]!;
    }
    const first = size;
    for (let r = 0; r < first; r++) {
      const u = ring[r]!;
      for (let i = start[u]!; i < start[u + 1]!; i++) {
        const w = list[i]!;
        if (stamp[w] === v) continue;
        stamp[w] = v;
        if (size === ring.length) throw new Error(`Vertex ${v} has too many neighbours`);
        ring[size++] = w;
      }
    }
    // mrisComputeTangentPlanes.
    const nx = normals[v * 3]!;
    const ny = normals[v * 3 + 1]!;
    const nz = normals[v * 3 + 2]!;
    // e1 = n × (ny, nz, nx), or n × (ny, −nz, nx) where that is nearly parallel; e2 = n × e1.
    let [ax, ay, az] = [ny * nx - nz * nz, nz * ny - nx * nx, nx * nz - ny * ny];
    if (Math.hypot(ax, ay, az) < 0.001) {
      [ax, ay, az] = [ny * nx + nz * nz, nz * ny - nx * nx, -nx * nz - ny * ny];
    }
    let [bx, by, bz] = [ny * az - nz * ay, nz * ax - nx * az, nx * ay - ny * ax];
    const unit = (x: number, y: number, z: number) => {
      const length = Math.hypot(x, y, z);
      return length < FLT_EPSILON ? 1 : 1 / length;
    };
    const s1 = unit(ax, ay, az);
    const s2 = unit(bx, by, bz);
    [ax, ay, az] = [ax * s1, ay * s1, az * s1];
    [bx, by, bz] = [bx * s2, by * s2, bz * s2];

    normal.fill(0);
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let kmax = -10000;
    let kmin = 10000;
    const px = positions[v * 3]!;
    const py = positions[v * 3 + 1]!;
    const pz = positions[v * 3 + 2]!;
    for (let r = 0; r < size; r++) {
      const n = ring[r]! * 3;
      const dx = positions[n]! - px;
      const dy = positions[n + 1]! - py;
      const dz = positions[n + 2]! - pz;
      const u = dx * ax + dy * ay + dz * az;
      const w = dx * bx + dy * by + dz * bz;
      const z = dx * nx + dy * ny + dz * nz;
      const rsq = u * u + w * w;
      if (rsq < FLT_EPSILON) continue;
      const x1 = u * u;
      const x2 = 2 * u * w;
      const x3 = w * w;
      normal[0]! += x1 * x1;
      normal[1]! += x1 * x2;
      normal[2]! += x1 * x3;
      normal[4]! += x2 * x2;
      normal[5]! += x2 * x3;
      normal[8]! += x3 * x3;
      b1 += x1 * z;
      b2 += x2 * z;
      b3 += x3 * z;
      const k = z / rsq;
      kmax = Math.max(kmax, k);
      kmin = Math.min(kmin, k);
    }
    normal[3] = normal[1]!;
    normal[6] = normal[2]!;
    normal[7] = normal[5]!;
    // MatrixSVDInverse gives no inverse of a zero matrix, and the vertex keeps no curvature.
    if (normal.every((x) => Math.abs(x) <= 1e-11)) continue;
    symmetricEigen(normal, values, vectors);
    const wmax = Math.max(...values.map(Math.abs));
    const wmin = Math.min(...values.map(Math.abs));
    const cond = wmin < FLT_EPSILON ? 1e8 : wmax / wmin;
    // The pseudo-inverse of MatrixSVDInverse applied to the right-hand side.
    let c1 = 0;
    let c2 = 0;
    let c3 = 0;
    for (let e = 0; e < 3; e++) {
      const value = values[e]!;
      if (Math.abs(value) < TOO_SMALL * wmax) continue;
      const [e1, e2, e3] = [vectors[e * 3]!, vectors[e * 3 + 1]!, vectors[e * 3 + 2]!];
      const along = (e1 * b1 + e2 * b2 + e3 * b3) / value;
      c1 += along * e1;
      c2 += along * e2;
      c3 += along * e3;
    }
    let k1: number;
    let k2: number;
    if (cond >= ILL_CONDITIONED) {
      k1 = kmax;
      k2 = kmin;
    } else {
      const half = c1 + c3;
      const spread = Math.hypot(c1 - c3, 2 * c2);
      const [high, low] = [half + spread, half - spread];
      // MatrixEigenSystem orders the eigenvalues by magnitude, the largest first.
      [k1, k2] = Math.abs(high) >= Math.abs(low) ? [high, low] : [low, high];
    }
    k1s[v] = k1;
    k2s[v] = k2;
    gaussian[v] = k1 * k2;
    mean[v] = (k1 + k2) / 2;
  }
  return { mean, gaussian, k1: k1s, k2: k2s, area };
}

/**
 * A region's columns of aparc.stats from the curvature of its hemisphere's white surface
 * (mris_anatomical_stats): its vertex count, its area (a third of each triangle's to each corner),
 * the mean over its vertices of |H| and of |K| times the vertex's area, the folding index
 * Σ area |k1| (|k1| − |k2|) / 4π and the intrinsic curvature index Σ area K / 4π over K > 0. From
 * the vertices' areas alone, the first two.
 */
export function regionSurface(
  curvature: SurfaceCurvature | Pick<SurfaceCurvature, 'area'>,
  vertices: readonly number[] | Uint32Array,
): Partial<Record<SurfaceColumn, number>> {
  if (!('mean' in curvature)) {
    let surface = 0;
    for (const v of vertices) surface += curvature.area[v]!;
    return { NumVert: vertices.length, SurfArea: surface };
  }
  const { mean, gaussian, k1, k2, area } = curvature;
  let surface = 0;
  let meanCurv = 0;
  let gausCurv = 0;
  let folding = 0;
  let intrinsic = 0;
  for (const v of vertices) {
    const a = area[v]!;
    surface += a;
    meanCurv += Math.abs(mean[v]!) * a;
    gausCurv += Math.abs(gaussian[v]!) * a;
    const high = Math.abs(k1[v]!);
    folding += a * high * (high - Math.abs(k2[v]!));
    if (gaussian[v]! > 0) intrinsic += a * gaussian[v]!;
  }
  const n = vertices.length;
  return {
    NumVert: n,
    SurfArea: surface,
    MeanCurv: meanCurv / n,
    GausCurv: gausCurv / n,
    FoldInd: folding / (4 * Math.PI),
    CurvInd: intrinsic / (4 * Math.PI),
  };
}
