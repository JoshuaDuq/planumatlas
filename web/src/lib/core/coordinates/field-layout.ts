// The layout the site serves a coordinate field in. A field interleaves int16 displacements, which
// gzip shrinks little. Here each value is its difference from what its neighbours before it on x, y
// and z predict (their plane), one axis and one byte plane at a time. The build writes it
// (build/coordinate-files.ts) and the reader puts the field's own bytes back.
//
//   0  "PLFIELD1"
//   8  uint32 nodes along x, y and z; their product N
//  20  for each displacement axis, the zigzag-coded differences: N low bytes, then N high bytes

/** "PLFI" and "ELD1" as big-endian words. */
const MAGIC = [0x504c4649, 0x454c4431] as const;
const HEADER = 20;

const viewOf = ({ buffer, byteOffset, byteLength }: Uint8Array) =>
  new DataView(buffer, byteOffset, byteLength);

export function isFieldLayout(bytes: Uint8Array): boolean {
  if (bytes.byteLength < HEADER) return false;
  const view = viewOf(bytes);
  return view.getUint32(0) === MAGIC[0] && view.getUint32(4) === MAGIC[1];
}

/** The int16 field `fieldLayout` was given, byte for byte. */
export function restoreField(layout: Uint8Array): Uint8Array<ArrayBuffer> {
  const view = viewOf(layout);
  const whole = layout.byteLength >= HEADER;
  const [nx, ny, nz] = [8, 12, 16].map((at) => (whole ? view.getUint32(at, true) : 0)) as [
    number,
    number,
    number,
  ];
  const nodes = nx * ny * nz;
  if (!whole || layout.byteLength !== HEADER + 6 * nodes) {
    throw new Error('The coordinate field does not hold the nodes its header counts.');
  }
  const data = new Int16Array(3 * nodes);
  // The differences summed along x, then y, then z; int16 arrays keep the sums modulo 2^16.
  const row = new Int16Array(nx);
  const plane = new Int16Array(nx * ny);
  for (let axis = 0; axis < 3; axis++) {
    plane.fill(0);
    let low = HEADER + 2 * axis * nodes;
    let to = axis;
    for (let z = 0; z < nz; z++) {
      row.fill(0);
      let cell = 0;
      for (let y = 0; y < ny; y++) {
        let sum = 0;
        for (let x = 0; x < nx; x++, low++, cell++, to += 3) {
          const zigzag = layout[low]! | (layout[low + nodes]! << 8);
          sum += (zigzag >>> 1) ^ -(zigzag & 1);
          row[x]! += sum;
          plane[cell]! += row[x]!;
          data[to] = plane[cell]!;
        }
      }
    }
  }
  return new Uint8Array(data.buffer);
}

/** A field of little-endian int16 displacements over `shape` nodes, in the served layout. */
export function fieldLayout(field: Uint8Array, shape: readonly number[]): Uint8Array<ArrayBuffer> {
  const [nx, ny, nz] = shape as [number, number, number];
  const nodes = nx * ny * nz;
  if (field.byteLength !== 6 * nodes) throw new Error('The coordinate field is not of its shape.');
  const data = new Int16Array(new Uint8Array(field).buffer);
  const layout = new Uint8Array(HEADER + 6 * nodes);
  const view = viewOf(layout);
  MAGIC.forEach((word, i) => view.setUint32(4 * i, word));
  [nx, ny, nz].forEach((n, i) => view.setUint32(8 + 4 * i, n, true));
  for (let axis = 0; axis < 3; axis++) {
    const at = (x: number, y: number, z: number) =>
      x < 0 || y < 0 || z < 0 ? 0 : data[3 * (x + nx * (y + ny * z)) + axis]!;
    let low = HEADER + 2 * axis * nodes;
    for (let z = 0; z < nz; z++) {
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++, low++) {
          const predicted =
            at(x - 1, y, z) +
            at(x, y - 1, z) +
            at(x, y, z - 1) -
            at(x - 1, y - 1, z) -
            at(x - 1, y, z - 1) -
            at(x, y - 1, z - 1) +
            at(x - 1, y - 1, z - 1);
          const step = ((at(x, y, z) - predicted) << 16) >> 16;
          const zigzag = (step << 1) ^ (step >> 31);
          layout[low] = zigzag;
          layout[low + nodes] = zigzag >> 8;
        }
      }
    }
  }
  return layout;
}
