// Vertex normals as the pipeline computes them (trimesh's: the mean of a vertex's face normals weighted
// by the faces' angles there), in the int16 a GLB stores. The build predicts a layer's normals from its
// mesh and serves what they differ by; the loader predicts them again and adds it back.

/** The glTF buffer view extension that holds corrections to the normals of a mesh. */
export const MESH_NORMALS = 'PLANUM_mesh_normals';

/** The extension's object: where the corrections are, and the accessors of the mesh they correct. */
export interface MeshNormalsView {
  buffer: number;
  byteOffset: number;
  byteLength: number;
  position: number;
  indices: number;
}

type Index = Uint16Array | Uint32Array;

const INT16_ONE = 32767;

/**
 * The angle whose cosine is `x`, to 2e-8 (Abramowitz and Stegun 4.4.46). Math.acos differs between
 * browsers in its last bits; sums, products and square roots do not, and the build and every reader
 * must predict the same normals.
 */
function arccosine(x: number): number {
  const a = Math.min(Math.abs(x), 1);
  let series = -0.0012624911;
  series = series * a + 0.0066700901;
  series = series * a - 0.0170881256;
  series = series * a + 0.030891881;
  series = series * a - 0.0501743046;
  series = series * a + 0.0889789874;
  series = series * a - 0.2145988016;
  series = series * a + 1.570796305;
  const angle = Math.sqrt(1 - a) * series;
  return x < 0 ? Math.PI - angle : angle;
}

/** The mesh's own vertex normals; a vertex of no face, or of faces without area, has a zero one. */
export function meshNormals(position: Float32Array, index: Index): Int16Array {
  const sums = new Float64Array(position.length);
  for (let corner = 0; corner < index.length; corner += 3) {
    const a = index[corner]! * 3;
    const b = index[corner + 1]! * 3;
    const c = index[corner + 2]! * 3;
    const abX = position[b]! - position[a]!;
    const abY = position[b + 1]! - position[a + 1]!;
    const abZ = position[b + 2]! - position[a + 2]!;
    const acX = position[c]! - position[a]!;
    const acY = position[c + 1]! - position[a + 1]!;
    const acZ = position[c + 2]! - position[a + 2]!;
    const bcX = acX - abX;
    const bcY = acY - abY;
    const bcZ = acZ - abZ;
    const crossX = abY * acZ - abZ * acY;
    const crossY = abZ * acX - abX * acZ;
    const crossZ = abX * acY - abY * acX;
    const area = Math.sqrt(crossX * crossX + crossY * crossY + crossZ * crossZ);
    if (area === 0) continue;
    const ab = Math.sqrt(abX * abX + abY * abY + abZ * abZ);
    const ac = Math.sqrt(acX * acX + acY * acY + acZ * acZ);
    const bc = Math.sqrt(bcX * bcX + bcY * bcY + bcZ * bcZ);
    const angleA = arccosine((abX * acX + abY * acY + abZ * acZ) / (ab * ac));
    const angleB = arccosine(-(abX * bcX + abY * bcY + abZ * bcZ) / (ab * bc));
    const weightA = angleA / area;
    const weightB = angleB / area;
    const weightC = (Math.PI - angleA - angleB) / area;
    sums[a]! += crossX * weightA;
    sums[a + 1]! += crossY * weightA;
    sums[a + 2]! += crossZ * weightA;
    sums[b]! += crossX * weightB;
    sums[b + 1]! += crossY * weightB;
    sums[b + 2]! += crossZ * weightB;
    sums[c]! += crossX * weightC;
    sums[c + 1]! += crossY * weightC;
    sums[c + 2]! += crossZ * weightC;
  }
  const normals = new Int16Array(position.length);
  for (let at = 0; at < sums.length; at += 3) {
    const x = sums[at]!;
    const y = sums[at + 1]!;
    const z = sums[at + 2]!;
    const length = Math.sqrt(x * x + y * y + z * z);
    if (length === 0) continue;
    normals[at] = Math.round((x / length) * INT16_ONE);
    normals[at + 1] = Math.round((y / length) * INT16_ONE);
    normals[at + 2] = Math.round((z / length) * INT16_ONE);
  }
  return normals;
}

/** What `normals` differ by from the mesh's own, modulo 2^16 (a stored Int16Array wraps). */
export function normalCorrections(
  normals: Int16Array,
  position: Float32Array,
  index: Index,
): Int16Array {
  const own = meshNormals(position, index);
  return own.map((value, at) => normals[at]! - value);
}

/** The normals `normalCorrections` was given, bit for bit. */
export function normalsFrom(
  corrections: Int16Array,
  position: Float32Array,
  index: Index,
): Int16Array {
  const normals = meshNormals(position, index);
  for (let at = 0; at < normals.length; at++) normals[at]! += corrections[at]!;
  return normals;
}
