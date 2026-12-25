// The teaching set and the NextBrain level hold many of the same meshes. The site serves the bytes of
// those once, in `shared-structures.bin`, and each of the two layers without them: a count of the
// pieces left out and the layer's size, where each piece goes, where it is in the shared file and its
// length, then the layer's other bytes in order. The build writes them (build/shared-structures.ts).

export function spliced(part: Uint8Array, shared: Uint8Array): Uint8Array<ArrayBuffer> {
  const table = new DataView(part.buffer, part.byteOffset, part.byteLength);
  const pieces = table.getUint32(0, true);
  const layer = new Uint8Array(table.getUint32(4, true));
  let from = 8 + 12 * pieces;
  let to = 0;
  /** The layer's own bytes, up to here. */
  const own = (end: number) => {
    layer.set(part.subarray(from, from + end - to), to);
    from += end - to;
    to = end;
  };
  for (let row = 8; row < 8 + 12 * pieces; row += 12) {
    const start = table.getUint32(row + 4, true);
    const length = table.getUint32(row + 8, true);
    own(table.getUint32(row, true));
    layer.set(shared.subarray(start, start + length), to);
    to += length;
  }
  own(layer.length);
  return layer;
}
