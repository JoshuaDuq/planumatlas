// FreeSurfer's triangle surface file: a magic number, a creation line ended by a blank line, the
// vertex and face counts, then big-endian float32 vertices and int32 faces.
const MAGIC = [0xff, 0xff, 0xfe];

/** The conformed grid a surface's coordinates belong to (surface RAS), for software that places it on the scan. */
export interface SurfaceGrid {
  /** The file of that grid, as the surface names it. */
  volume: string;
  /** The grid's centre in scanner RAS, mm (`c_ras`). */
  centre: readonly [number, number, number];
}

/**
 * FreeSurfer's volume geometry, written after the faces (`writeVolGeom`): the tags 2, 0 and 20, then
 * the conformed grid's shape, voxel size, axes and centre, a line each.
 */
function volumeGeometry({ volume, centre }: SurfaceGrid): Uint8Array {
  const text = new TextEncoder().encode(
    [
      'valid = 1  # volume info valid',
      `filename = ${volume}`,
      'volume = 256 256 256',
      'voxelsize = 1 1 1',
      'xras   = -1 0 0',
      'yras   = 0 0 -1',
      'zras   = 0 1 0',
      `cras   = ${centre.join(' ')}`,
      '',
    ].join('\n'),
  );
  const bytes = new Uint8Array(12 + text.length);
  const view = new DataView(bytes.buffer);
  [2, 0, 20].forEach((tag, n) => view.setInt32(4 * n, tag));
  bytes.set(text, 12);
  return bytes;
}

export function writeSurface(
  vertices: Float32Array,
  faces: Uint32Array,
  grid?: SurfaceGrid,
): Uint8Array {
  const created = new TextEncoder().encode('created by planum\n\n');
  const start = MAGIC.length + created.length;
  const geometry = grid ? volumeGeometry(grid) : new Uint8Array(0);
  const bytes = new Uint8Array(start + 8 + (vertices.length + faces.length) * 4 + geometry.length);
  bytes.set(MAGIC);
  bytes.set(created, MAGIC.length);
  const view = new DataView(bytes.buffer);
  view.setInt32(start, vertices.length / 3);
  view.setInt32(start + 4, faces.length / 3);
  let at = start + 8;
  for (const value of vertices) view.setFloat32((at += 4) - 4, value);
  for (const vertex of faces) view.setInt32((at += 4) - 4, vertex);
  bytes.set(geometry, at);
  return bytes;
}

export interface Surface {
  /** x y z per vertex. */
  vertices: Float32Array;
  faces: Uint32Array;
}

export function readSurface(bytes: Uint8Array): Surface {
  if (MAGIC.some((byte, i) => bytes[i] !== byte))
    throw new Error('Not a FreeSurfer triangle surface');
  let end = MAGIC.length;
  while (!(bytes[end] === 10 && bytes[end + 1] === 10)) {
    if (++end >= bytes.length - 1)
      throw new Error('A FreeSurfer surface without its creation line');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertexCount = view.getInt32(end + 2);
  const faceCount = view.getInt32(end + 6);
  let at = end + 10;
  if (vertexCount <= 0 || faceCount <= 0 || bytes.length < at + 12 * (vertexCount + faceCount))
    throw new Error('An empty or truncated FreeSurfer surface');
  const vertices = new Float32Array(vertexCount * 3);
  const faces = new Uint32Array(faceCount * 3);
  for (let i = 0; i < vertices.length; i++) {
    vertices[i] = view.getFloat32((at += 4) - 4);
    if (!Number.isFinite(vertices[i])) throw new Error('A non-finite surface coordinate');
  }
  for (let i = 0; i < faces.length; i++) {
    faces[i] = view.getInt32((at += 4) - 4);
    if (faces[i]! >= vertexCount) throw new Error('A FreeSurfer surface face names no vertex');
  }
  return { vertices, faces };
}
