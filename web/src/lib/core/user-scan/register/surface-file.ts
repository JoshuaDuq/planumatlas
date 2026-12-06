// FreeSurfer's triangle surface file: a magic number, a creation line ended by a blank line, the
// vertex and face counts, then big-endian float32 vertices and int32 faces.
const MAGIC = [0xff, 0xff, 0xfe];

export function writeSurface(vertices: Float32Array, faces: Uint32Array): Uint8Array {
  const created = new TextEncoder().encode('created by planum\n\n');
  const start = MAGIC.length + created.length;
  const bytes = new Uint8Array(start + 8 + (vertices.length + faces.length) * 4);
  bytes.set(MAGIC);
  bytes.set(created, MAGIC.length);
  const view = new DataView(bytes.buffer);
  view.setInt32(start, vertices.length / 3);
  view.setInt32(start + 4, faces.length / 3);
  let at = start + 8;
  for (const value of vertices) view.setFloat32((at += 4) - 4, value);
  for (const vertex of faces) view.setInt32((at += 4) - 4, vertex);
  return bytes;
}

/** A surface file's vertices, x y z each. */
export function readSurfaceVertices(bytes: Uint8Array): Float32Array {
  if (MAGIC.some((byte, i) => bytes[i] !== byte))
    throw new Error('Not a FreeSurfer triangle surface');
  let end = MAGIC.length;
  while (!(bytes[end] === 10 && bytes[end + 1] === 10)) {
    if (++end >= bytes.length - 1)
      throw new Error('A FreeSurfer surface without its creation line');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertices = new Float32Array(view.getInt32(end + 2) * 3);
  for (let i = 0; i < vertices.length; i++) vertices[i] = view.getFloat32(end + 10 + 4 * i);
  return vertices;
}
