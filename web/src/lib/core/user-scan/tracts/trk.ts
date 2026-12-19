import { invertRigid, multiply, type Affine, type Lines } from './lines.ts';

const HEADER = 1000;

const AXES = ['LR', 'PA', 'IS'];

/**
 * The orientation code of a grid that is not sheared, as nibabel's `aff2axcodes`: each voxel axis
 * takes the world axis it moves most along.
 */
function axisCodes(voxelToRas: Affine): string {
  return [0, 1, 2]
    .map((column) => {
      const along = [0, 1, 2].map((row) => voxelToRas[row * 4 + column]!);
      const axis = along.reduce(
        (best, value, row) => (Math.abs(value) > Math.abs(along[best]!) ? row : best),
        0,
      );
      return AXES[axis]![along[axis]! > 0 ? 1 : 0]!;
    })
    .join('');
}

/**
 * `lines` (scanner RAS millimetres) as a TrackVis .trk version 2 file on a rigid grid of 1 mm voxels
 * (trackvis.org/docs/?subsect=fileformat): points are stored in voxel millimetres from the voxel
 * corner, as nibabel writes them and tract-decode.ts reads them.
 */
export function writeTrk(
  lines: Lines,
  grid: { shape: readonly [number, number, number]; voxelToRas: Affine },
): ArrayBuffer {
  const count = lines.offsets.length - 1;
  const points = lines.points.length / 3;
  const buffer = new ArrayBuffer(HEADER + 4 * (count + points * 3));
  const view = new DataView(buffer);
  new Uint8Array(buffer).set(new TextEncoder().encode('TRACK'));
  grid.shape.forEach((size, axis) => view.setInt16(6 + axis * 2, size, true));
  for (let axis = 0; axis < 3; axis++) view.setFloat32(12 + axis * 4, 1, true);
  grid.voxelToRas.forEach((value, index) => view.setFloat32(440 + index * 4, value, true));
  new Uint8Array(buffer, 948, 3).set(new TextEncoder().encode(axisCodes(grid.voxelToRas)));
  view.setInt32(988, count, true);
  view.setInt32(992, 2, true);
  view.setInt32(996, HEADER, true);
  const m = invertRigid(grid.voxelToRas);
  let at = HEADER;
  for (let line = 0; line < count; line++) {
    const start = lines.offsets[line]!;
    const end = lines.offsets[line + 1]!;
    view.setInt32(at, end - start, true);
    at += 4;
    for (let point = start; point < end; point++) {
      const [x, y, z] = [
        lines.points[point * 3]!,
        lines.points[point * 3 + 1]!,
        lines.points[point * 3 + 2]!,
      ];
      for (let row = 0; row < 3; row++, at += 4) {
        const voxel = m[row * 4]! * x + m[row * 4 + 1]! * y + m[row * 4 + 2]! * z + m[row * 4 + 3]!;
        view.setFloat32(at, voxel + 0.5, true);
      }
    }
  }
  return buffer;
}

/** An orientation code's world axis and direction per voxel axis, as nibabel's `axcodes2ornt`. */
function orientation(codes: string): [number, number][] | null {
  const out = [...codes].map((code): [number, number] => {
    const axis = AXES.findIndex((pair) => pair.includes(code));
    return [axis, AXES[axis]?.[1] === code ? 1 : -1];
  });
  return out.length === 3 &&
    new Set(out.map(([axis]) => axis)).size === 3 &&
    !out.some(([axis]) => axis < 0)
    ? out
    : null;
}

/**
 * A reader's TrackVis .trk version 2 file as scanner RAS millimetres, by nibabel's
 * `get_affine_trackvis_to_rasmm`: voxel millimetres to voxels, half a voxel back to the centre, the
 * header's `voxel_order` turned to the order `vox_to_ras` implies, then `vox_to_ras`. TractSeg writes
 * `voxel_order` RAS over a matrix that is LAS; an empty one is TrackVis's default, LPS.
 * tract-decode.ts, which reads Planum's own files, does not read the field. Scalars and properties
 * are skipped.
 */
export function readTrk(buffer: ArrayBuffer): Lines {
  if (
    buffer.byteLength < HEADER ||
    new TextDecoder().decode(new Uint8Array(buffer, 0, 5)) !== 'TRACK'
  )
    throw new Error('Not a TRK file.');
  const view = new DataView(buffer);
  const little = view.getInt32(996, true) === HEADER;
  if (!little && view.getInt32(996, false) !== HEADER) throw new Error('Not a TRK file.');
  if (view.getInt32(992, little) !== 2) throw new Error('Only TRK version 2 is read.');
  const dims = [0, 1, 2].map((axis) => view.getInt16(6 + axis * 2, little));
  const voxel = [0, 1, 2].map((axis) => view.getFloat32(12 + axis * 4, little));
  const scalars = view.getInt16(36, little);
  const properties = view.getInt16(238, little);
  const toRas = Array.from({ length: 16 }, (_, index) => view.getFloat32(440 + index * 4, little));
  if (dims.some((size) => size < 1) || voxel.some((size) => !(size > 0)) || toRas[15] === 0)
    throw new Error('The TRK header lacks its grid.');
  if (scalars < 0 || scalars > 10 || properties < 0 || properties > 10)
    throw new Error('A TRK file holds 0 to 10 scalars and properties.');
  const order = new TextDecoder().decode(new Uint8Array(buffer, 948, 3));
  const stated = orientation(order === '\0\0\0' ? 'LPS' : order.toUpperCase());
  const affine = orientation(axisCodes(toRas));
  const det =
    toRas[0]! * (toRas[5]! * toRas[10]! - toRas[6]! * toRas[9]!) -
    toRas[1]! * (toRas[4]! * toRas[10]! - toRas[6]! * toRas[8]!) +
    toRas[2]! * (toRas[4]! * toRas[9]! - toRas[5]! * toRas[8]!);
  if (!stated || !affine || !(Math.abs(det) > 0))
    throw new Error('The TRK header’s voxel order or matrix is not one of the 48 orientations.');
  // nibabel's ornt_transform(stated, affine) and inv_ornt_aff of it on the header's dimensions.
  const reorient = Array.from<number>({ length: 16 }).fill(0);
  reorient[15] = 1;
  stated.forEach(([world, direction], from) => {
    const to = affine.findIndex(([axis]) => axis === world);
    const flip = direction === affine[to]![1] ? 1 : -1;
    reorient[from * 4 + to] = flip;
    reorient[from * 4 + 3] = flip < 0 ? dims[from]! - 1 : 0;
  });
  // prettier-ignore
  const toVoxel = [
    1 / voxel[0]!, 0, 0, -0.5,
    0, 1 / voxel[1]!, 0, -0.5,
    0, 0, 1 / voxel[2]!, -0.5,
    0, 0, 0, 1,
  ];
  const m = multiply(toRas, multiply(reorient, toVoxel));

  // The streamlines are counted before they are read, to fill arrays of their size.
  const stride = 4 * (3 + scalars);
  const offsets = [0];
  for (let at = HEADER; at < buffer.byteLength;) {
    const n = view.getInt32(at, little);
    at += 4 + n * stride + 4 * properties;
    if (n < 1 || at > buffer.byteLength) throw new Error('The TRK body ends inside a streamline.');
    offsets.push(offsets.at(-1)! + n);
  }
  const points = new Float32Array(offsets.at(-1)! * 3);
  let at = HEADER;
  for (let line = 0; line < offsets.length - 1; line++) {
    at += 4;
    for (let point = offsets[line]!; point < offsets[line + 1]!; point++, at += stride) {
      const [x, y, z] = [
        view.getFloat32(at, little),
        view.getFloat32(at + 4, little),
        view.getFloat32(at + 8, little),
      ];
      for (let row = 0; row < 3; row++) {
        const value = m[row * 4]! * x + m[row * 4 + 1]! * y + m[row * 4 + 2]! * z + m[row * 4 + 3]!;
        if (!Number.isFinite(value)) throw new Error('A TRK point is not a finite position.');
        points[point * 3 + row] = value;
      }
    }
    at += 4 * properties;
  }
  if (offsets.length < 2) throw new Error('Empty TRK file.');
  return { points, offsets: Uint32Array.from(offsets) };
}
