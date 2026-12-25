/**
 * The openness a published cortex is shaded by (`cortical_openness`, brain_model/surfaces/shading.py),
 * cast on a scan's own pial surface: the cosine-weighted share of the sky a vertex sees past the
 * folds of its hemisphere. A ray blocked at distance d counts as d / radius open.
 */
import { ScanError, workerUnloaded } from './scan-error.ts';

export interface Occlusion {
  radius_mm: number;
  direction_count: number;
}

/** A surface in world metres, outward wound. */
export interface OcclusionSurface {
  positions: Float32Array;
  index: Uint32Array;
}

/** Cast every `stride`-th vertex of each surface from `first` (occlusion-worker.ts). */
export interface OcclusionJob {
  surfaces: readonly OcclusionSurface[];
  occlusion: Occlusion;
  first: number;
  stride: number;
}

/** A worker says that it has its job, then answers with each surface's values. */
export type OcclusionReply = { started: true } | { openness: Float32Array[] } | { error: string };

/** Rays start this far off the surface, mm, so that they cannot hit their own triangles. */
const RAY_OFFSET_MM = 0.01;

/** Grid cells along the radius. The cast gives the same values at any number; twelve was the fastest tried. */
const CELLS_PER_RADIUS = 12;

/** How far past a triangle's edge a ray still hits it, in barycentric units, which closes the seams. */
const EDGE = 1e-7;
/** A cell is a triangle's where its plane passes within the cell's half extent, and a margin for rounding. */
const PLANE_SLACK = 1.001;

/** Evenly spread unit directions (Fibonacci lattice), x y z each. */
export function sphereDirections(count: number): Float64Array {
  const directions = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const z = 1 - (2 * (i + 0.5)) / count;
    const radius = Math.sqrt(1 - z * z);
    const azimuth = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
    directions.set([radius * Math.cos(azimuth), radius * Math.sin(azimuth), z], i * 3);
  }
  return directions;
}

/**
 * Vertex normals as the build's cast takes them (trimesh): each face's unit normal weighted by its
 * angle at the vertex. At a sharp fold they differ from area-weighted normals by tens of degrees.
 */
export function angleWeightedNormals({ positions, index }: OcclusionSurface): Float64Array {
  const normals = new Float64Array(positions.length);
  const edge = (from: number, to: number) => {
    const x = positions[to]! - positions[from]!,
      y = positions[to + 1]! - positions[from + 1]!,
      z = positions[to + 2]! - positions[from + 2]!;
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length] as const;
  };
  for (let f = 0; f < index.length; f += 3) {
    const corners = [index[f]! * 3, index[f + 1]! * 3, index[f + 2]! * 3] as const;
    const [ab, bc, ca] = [
      edge(corners[0], corners[1]),
      edge(corners[1], corners[2]),
      edge(corners[2], corners[0]),
    ];
    const nx = ab[1] * bc[2] - ab[2] * bc[1],
      ny = ab[2] * bc[0] - ab[0] * bc[2],
      nz = ab[0] * bc[1] - ab[1] * bc[0];
    const length = Math.hypot(nx, ny, nz);
    // A triangle without area has no normal to give.
    if (!(length > 0)) continue;
    const angle = (u: readonly number[], v: readonly number[]) =>
      Math.acos(Math.min(1, Math.max(-1, -(u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!))));
    const angles = [angle(ca, ab), angle(ab, bc), angle(bc, ca)];
    corners.forEach((corner, k) => {
      normals[corner]! += (angles[k]! * nx) / length;
      normals[corner + 1]! += (angles[k]! * ny) / length;
      normals[corner + 2]! += (angles[k]! * nz) / length;
    });
  }
  for (let v = 0; v < normals.length; v += 3) {
    const length = Math.hypot(normals[v]!, normals[v + 1]!, normals[v + 2]!);
    if (!(length > 0)) throw new Error(`Vertex ${v / 3} has no normal`);
    normals[v]! /= length;
    normals[v + 1]! /= length;
    normals[v + 2]! /= length;
  }
  return normals;
}

/** Triangles binned by the cells of a uniform grid their boxes touch. */
interface Grid {
  origin: [number, number, number];
  cell: number;
  size: [number, number, number];
  /** Where each cell's triangles start in `triangles`; one more entry than cells. */
  starts: Uint32Array;
  triangles: Uint32Array;
  /**
   * Each triangle as twelve numbers: its first corner, its plane's normal n, and the vectors a and b
   * that give a point's weights on the second and third corners from its offset to the first.
   */
  planes: Float32Array;
  /** The last ray each triangle was tested against: a ray meets a triangle in several cells. */
  tested: Uint32Array;
}

function binTriangles(positions: Float32Array, index: Uint32Array, cell: number): Grid {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let p = 0; p < positions.length; p++) {
    low[p % 3] = Math.min(low[p % 3]!, positions[p]!);
    high[p % 3] = Math.max(high[p % 3]!, positions[p]!);
  }
  // One cell of margin, so that a ray's start off the surface lies inside the grid.
  const origin = low.map((value) => value - cell) as [number, number, number];
  const size = high.map((value, axis) => Math.floor((value - origin[axis]!) / cell) + 2) as [
    number,
    number,
    number,
  ];
  const count = index.length / 3;
  const planes = new Float32Array(count * 12);
  const corner = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const boxes = new Int32Array(count * 6);
  const starts = new Uint32Array(size[0] * size[1] * size[2] + 1);
  // A triangle's cells: those of its box that its plane crosses.
  const each = (t: number, visit: (cell: number) => void) => {
    const nx = planes[t * 12 + 3]!,
      ny = planes[t * 12 + 4]!,
      nz = planes[t * 12 + 5]!;
    const half = ((Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) * cell) / 2;
    for (let z = boxes[t * 6 + 2]!; z <= boxes[t * 6 + 5]!; z++)
      for (let y = boxes[t * 6 + 1]!; y <= boxes[t * 6 + 4]!; y++)
        for (let x = boxes[t * 6]!; x <= boxes[t * 6 + 3]!; x++) {
          const off =
            nx * (origin[0] + (x + 0.5) * cell - planes[t * 12]!) +
            ny * (origin[1] + (y + 0.5) * cell - planes[t * 12 + 1]!) +
            nz * (origin[2] + (z + 0.5) * cell - planes[t * 12 + 2]!);
          if (Math.abs(off) <= half * PLANE_SLACK) visit(x + size[0] * (y + size[1] * z));
        }
  };
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [index[t * 3]! * 3, index[t * 3 + 1]! * 3, index[t * 3 + 2]! * 3];
    for (let axis = 0; axis < 3; axis++) {
      const [pa, pb, pc] = [positions[a + axis]!, positions[b + axis]!, positions[c + axis]!];
      corner[axis] = pa;
      corner[3 + axis] = pb - pa;
      corner[6 + axis] = pc - pa;
      boxes[t * 6 + axis] = Math.floor((Math.min(pa, pb, pc) - origin[axis]!) / cell);
      boxes[t * 6 + 3 + axis] = Math.floor((Math.max(pa, pb, pc) - origin[axis]!) / cell);
    }
    const [x, y, z, ux, uy, uz, vx, vy, vz] = corner as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const squared = nx * nx + ny * ny + nz * nz;
    // A triangle without area stops no ray: its normal stays 0.
    if (squared > 0)
      planes.set(
        [
          x,
          y,
          z,
          nx,
          ny,
          nz,
          (vy * nz - vz * ny) / squared,
          (vz * nx - vx * nz) / squared,
          (vx * ny - vy * nx) / squared,
          (ny * uz - nz * uy) / squared,
          (nz * ux - nx * uz) / squared,
          (nx * uy - ny * ux) / squared,
        ],
        t * 12,
      );
    each(t, (at) => starts[at + 1]!++);
  }
  for (let at = 1; at < starts.length; at++) starts[at]! += starts[at - 1]!;
  const triangles = new Uint32Array(starts[starts.length - 1]!);
  const filled = starts.slice(0, -1);
  for (let t = 0; t < count; t++) each(t, (at) => (triangles[filled[at]!++] = t));
  return { origin, cell, size, starts, triangles, planes, tested: new Uint32Array(count) };
}

/** How far a ray travels before a triangle stops it, `reach` where none does within it. */
function cast(
  { origin, cell, size, starts, triangles, planes, tested }: Grid,
  ray: number,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  reach: number,
): number {
  let x = Math.floor((ox - origin[0]) / cell);
  let y = Math.floor((oy - origin[1]) / cell);
  let z = Math.floor((oz - origin[2]) / cell);
  const sx = dx > 0 ? 1 : -1;
  const sy = dy > 0 ? 1 : -1;
  const sz = dz > 0 ? 1 : -1;
  // The ray's distance to each axis's next cell wall, and between two walls.
  const stepX = dx === 0 ? Infinity : cell / Math.abs(dx);
  const stepY = dy === 0 ? Infinity : cell / Math.abs(dy);
  const stepZ = dz === 0 ? Infinity : cell / Math.abs(dz);
  let nextX = dx === 0 ? Infinity : (origin[0] + (x + (dx > 0 ? 1 : 0)) * cell - ox) / dx;
  let nextY = dy === 0 ? Infinity : (origin[1] + (y + (dy > 0 ? 1 : 0)) * cell - oy) / dy;
  let nextZ = dz === 0 ? Infinity : (origin[2] + (z + (dz > 0 ? 1 : 0)) * cell - oz) / dz;
  let nearest = reach;
  while (x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2]) {
    const at = x + size[0] * (y + size[1] * z);
    for (let k = starts[at]!; k < starts[at + 1]!; k++) {
      // Where the ray meets the triangle's plane, either face, then the point's weights on its corners.
      const t = triangles[k]!;
      if (tested[t] === ray) continue;
      tested[t] = ray;
      const p = t * 12;
      const nx = planes[p + 3]!,
        ny = planes[p + 4]!,
        nz = planes[p + 5]!;
      const facing = nx * dx + ny * dy + nz * dz;
      if (facing === 0) continue;
      const wx = ox - planes[p]!,
        wy = oy - planes[p + 1]!,
        wz = oz - planes[p + 2]!;
      const distance = -(nx * wx + ny * wy + nz * wz) / facing;
      if (!(distance > 0 && distance < nearest)) continue;
      const qx = wx + distance * dx,
        qy = wy + distance * dy,
        qz = wz + distance * dz;
      const u = planes[p + 6]! * qx + planes[p + 7]! * qy + planes[p + 8]! * qz;
      if (u < -EDGE) continue;
      const v = planes[p + 9]! * qx + planes[p + 10]! * qy + planes[p + 11]! * qz;
      if (v < -EDGE || u + v > 1 + EDGE) continue;
      nearest = distance;
    }
    const leaves = Math.min(nextX, nextY, nextZ);
    // A hit past this cell's far wall may hide behind a nearer one in the next cell.
    if (nearest <= leaves || leaves >= reach) return nearest;
    if (nextX === leaves) {
      x += sx;
      nextX += stepX;
    } else if (nextY === leaves) {
      y += sy;
      nextY += stepY;
    } else {
      z += sz;
      nextZ += stepZ;
    }
  }
  return nearest;
}

/**
 * The openness of every `stride`-th vertex from `first`, in vertex order. Vertices are cast one by
 * one, so a surface split over several casts gives the values of one.
 */
export function castOpenness(
  surface: OcclusionSurface,
  { radius_mm, direction_count }: Occlusion,
  first = 0,
  stride = 1,
): Float32Array {
  const { positions, index } = surface;
  const count = positions.length / 3;
  if (!(radius_mm > 0) || !Number.isInteger(direction_count) || direction_count < 1)
    throw new Error('The occlusion needs a radius and a number of directions');
  const radius = radius_mm / 1000;
  const offset = RAY_OFFSET_MM / 1000;
  const grid = binTriangles(positions, index, radius / CELLS_PER_RADIUS);
  const directions = sphereDirections(direction_count);
  const normals = angleWeightedNormals(surface);
  const openness = new Float32Array(Math.ceil(Math.max(count - first, 0) / stride));
  for (let v = first, at = 0; v < count; v += stride, at++) {
    const nx = normals[v * 3]!,
      ny = normals[v * 3 + 1]!,
      nz = normals[v * 3 + 2]!;
    const ox = positions[v * 3]! + nx * offset,
      oy = positions[v * 3 + 1]! + ny * offset,
      oz = positions[v * 3 + 2]! + nz * offset;
    let open = 0;
    let sky = 0;
    // Rays are numbered from 1 across the cast: no triangle starts as tested.
    let ray = at * (directions.length / 3);
    for (let d = 0; d < directions.length; d += 3) {
      const dx = directions[d]!,
        dy = directions[d + 1]!,
        dz = directions[d + 2]!;
      const weight = nx * dx + ny * dy + nz * dz;
      if (weight <= 0) continue;
      sky += weight;
      open += (weight * cast(grid, ++ray, ox, oy, oz, dx, dy, dz, radius)) / radius;
    }
    openness[at] = open / sky;
  }
  return openness;
}

/** Refuses a surface that `castSurfaces` refuses, with its message, and casts no ray. */
export function checkCast(surfaces: readonly OcclusionSurface[], occlusion: Occlusion): void {
  try {
    for (const surface of surfaces) castOpenness(surface, occlusion, surface.positions.length / 3);
  } catch (error) {
    throw new Error(`Occlusion: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

/** The occlusion an anatomy's appearance records, which a scan opened beside it is cast with. */
export function occlusionOf(appearance: Record<string, unknown>): Occlusion {
  const { radius_mm, direction_count } = (appearance['occlusion'] ?? {}) as Partial<Occlusion>;
  if (typeof radius_mm !== 'number' || typeof direction_count !== 'number')
    throw new Error('The appearance records no occlusion');
  return { radius_mm, direction_count };
}

/** Workers a cast is split over: each keeps a copy of the surfaces and a table of their triangles. */
const MOST_WORKERS = 8;

/**
 * A cast under way. A worker made by a worker starts only while its maker's thread is free, so
 * `started` resolves once every worker has its job: work begun after it runs beside the cast.
 */
export interface Cast {
  started: Promise<void>;
  /** Each surface's openness at its vertices. */
  openness: Promise<Float32Array[]>;
}

/**
 * Casts each surface's openness on `workers` threads: worker k takes every `workers`-th vertex
 * from k.
 */
export function castSurfaces(
  surfaces: readonly OcclusionSurface[],
  occlusion: Occlusion,
  workers = Math.min(navigator.hardwareConcurrency, MOST_WORKERS),
): Cast {
  if (!Number.isInteger(workers) || workers < 1) throw new Error('A cast needs a worker');
  const threads: Worker[] = [];
  const casts = Array.from({ length: workers }, (_, first) => {
    const worker = new Worker(new URL('./occlusion-worker.ts', import.meta.url), {
      type: 'module',
    });
    threads.push(worker);
    let start!: () => void;
    const started = new Promise<void>((resolve) => (start = resolve));
    const done = new Promise<Float32Array[]>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<OcclusionReply>) => {
        if ('started' in data) return start();
        if ('error' in data) return reject(new Error(`Occlusion: ${data.error}`));
        resolve(data.openness);
      };
      // A script that did not load is the scan's code; an error it threw fails the cast.
      worker.onerror = (event) =>
        reject(
          workerUnloaded(event)
            ? new ScanError('chunk')
            : new Error(event.message || 'An occlusion worker failed'),
        );
      worker.postMessage({ surfaces, occlusion, first, stride: workers } satisfies OcclusionJob);
    }).finally(() => worker.terminate());
    // A worker that fails before it starts fails the start too.
    return { started: Promise.race([started, done.then(() => undefined)]), done };
  });
  const answers = Promise.all(casts.map(({ done }) => done));
  // One worker's failure fails the cast: the others stop with it.
  answers.catch(() => threads.forEach((worker) => worker.terminate()));
  const openness = answers.then((parts) =>
    surfaces.map(({ positions }, at) => {
      const values = new Float32Array(positions.length / 3);
      parts.forEach((part, first) => {
        if (part[at]?.length !== Math.ceil(Math.max(values.length - first, 0) / workers))
          throw new Error('An occlusion worker answered for other vertices');
        part[at].forEach((value, k) => (values[first + k * workers] = value));
      });
      return values;
    }),
  );
  return {
    started: Promise.all(casts.map(({ started }) => started)).then(() => undefined),
    openness,
  };
}
