import { Matrix4 } from 'three';
import type { Mesh } from 'three';
import { sectionMesh } from '../../core/user-scan/section-mesh.ts';
import type { PlaneFrame, PlaneOutlines } from '../../types/index.ts';
import { anatomicalMatrixWorld } from '../model/explode.ts';

/** World metres to surface RAS millimetres, as `worldToRas` maps a point. */
const WORLD_TO_RAS = new Matrix4().set(1000, 0, 0, 0, 0, 0, -1000, 0, 0, 1000, 0, 0, 0, 0, 0, 1);

/** The triangles that reach into each 1 mm slab along one axis, `starts` indexing `triangles`. */
interface Slabs {
  origin: number;
  starts: Uint32Array;
  triangles: Uint32Array;
}

interface Surface {
  boundary: 'white' | 'pial';
  positions: Float32Array;
  faces: ArrayLike<number>;
  slabs: (Slabs | undefined)[];
}

const NONE = new Uint32Array();

/** Each triangle listed under every slab its corners span, so that a plane searches one slab. */
function slabsOf(positions: Float32Array, faces: ArrayLike<number>, axis: number): Slabs {
  let lowest = Infinity;
  let highest = -Infinity;
  for (let v = axis; v < positions.length; v += 3) {
    lowest = Math.min(lowest, positions[v]!);
    highest = Math.max(highest, positions[v]!);
  }
  const origin = Math.floor(lowest);
  const starts = new Uint32Array(Math.floor(highest) - origin + 2);
  const visit = (each: (slab: number, triangle: number) => void) => {
    for (let f = 0; f < faces.length; f += 3) {
      const a = positions[faces[f]! * 3 + axis]!;
      const b = positions[faces[f + 1]! * 3 + axis]!;
      const c = positions[faces[f + 2]! * 3 + axis]!;
      const last = Math.floor(Math.max(a, b, c)) - origin;
      for (let slab = Math.floor(Math.min(a, b, c)) - origin; slab <= last; slab++)
        each(slab, f / 3);
    }
  };
  visit((slab) => starts[slab + 1]!++);
  for (let slab = 1; slab < starts.length; slab++) starts[slab]! += starts[slab - 1]!;
  const triangles = new Uint32Array(starts[starts.length - 1]!);
  const next = starts.slice(0, -1);
  visit((slab, triangle) => (triangles[next[slab]!++] = triangle));
  return { origin, starts, triangles };
}

function inSlab({ origin, starts, triangles }: Slabs, level: number): Uint32Array {
  const slab = Math.floor(level) - origin;
  if (slab < 0 || slab >= starts.length - 1) return NONE;
  return triangles.subarray(starts[slab]!, starts[slab + 1]!);
}

/**
 * The white and pial envelopes, both hemispheres, cut by a sagittal, coronal or axial plane. Each
 * axis's slabs are listed the first time a plane along it is cut, so a plane then searches only the
 * triangles that reach the millimetre it lies in.
 */
export function envelopeOutlines(envelopes: readonly Mesh[]): (frame: PlaneFrame) => PlaneOutlines {
  const surfaces: Surface[] = envelopes.map((mesh) => {
    const boundary = mesh.userData['boundary'];
    if (boundary !== 'white' && boundary !== 'pial')
      throw new Error(`An envelope is neither white nor pial: ${String(boundary)}.`);
    const index = mesh.geometry.getIndex();
    const positions = mesh.geometry
      .getAttribute('position')
      .clone()
      .applyMatrix4(WORLD_TO_RAS.clone().multiply(anatomicalMatrixWorld(mesh))).array;
    if (!index || !(positions instanceof Float32Array))
      throw new Error(`The ${boundary} envelope has no float positions or no triangles.`);
    return { boundary, positions, faces: index.array, slabs: [] };
  });
  return ({ center, normal, u, v }) => {
    const found = normal.findIndex((value) => Math.abs(value) === 1);
    if (found < 0)
      throw new RangeError('Outlines are drawn on sagittal, coronal and axial planes.');
    const axis = found as 0 | 1 | 2;
    const level = center[axis];
    const ends = { white: [] as number[], pial: [] as number[] };
    for (const surface of surfaces) {
      const { positions, faces } = surface;
      const slabs = (surface.slabs[axis] ??= slabsOf(positions, faces, axis));
      const points = sectionMesh(positions, faces, axis, level, inSlab(slabs, level));
      const out = ends[surface.boundary];
      for (let p = 0; p < points.length; p += 3) {
        const x = points[p]! - center[0];
        const y = points[p + 1]! - center[1];
        const z = points[p + 2]! - center[2];
        out.push(x * u[0] + y * u[1] + z * u[2], x * v[0] + y * v[1] + z * v[2]);
      }
    }
    return { white: Float32Array.from(ends.white), pial: Float32Array.from(ends.pial) };
  };
}
