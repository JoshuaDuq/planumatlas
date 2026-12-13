/**
 * A classic MR series for tests: one DICOM file per slice (Part 10, explicit VR little endian,
 * unsigned 16-bit voxels), written from a volume and its voxel-to-RAS matrix.
 */
export interface SeriesVolume {
  /** Voxels per axis: columns, rows, slices. */
  shape: readonly [number, number, number];
  /** Voxel (i, j, k) to scanner RAS millimetres, row-major 3 × 4. */
  toRas: readonly number[];
  /** The voxels, i fastest. */
  voxels: Uint16Array;
  number: number;
  description: string;
  /** The transfer syntax the file meta states; the data set is written uncompressed whatever it says. */
  transferSyntax?: string;
}

const MR_IMAGE_STORAGE = '1.2.840.10008.5.1.4.1.1.4';
const EXPLICIT_LITTLE_ENDIAN = '1.2.840.10008.1.2.1';
// Under the root for UUID-derived identifiers, which needs no registration.
const UID_ROOT = '2.25.20261208';
const LONG = new Set(['OB', 'OW']);

type Element = [group: number, element: number, vr: string, value: string | number | Uint8Array];

function encode(elements: Element[]): Uint8Array {
  const parts = elements.map(([group, element, vr, value]) => {
    let bytes: Uint8Array;
    if (value instanceof Uint8Array) bytes = value;
    else if (typeof value === 'number') {
      bytes = new Uint8Array(vr === 'UL' ? 4 : 2);
      const view = new DataView(bytes.buffer);
      if (vr === 'UL') view.setUint32(0, value, true);
      else view.setUint16(0, value, true);
    } else {
      // Values hold an even count of bytes: a UID is padded with a null, text with a space.
      const text = value.length % 2 ? value + (vr === 'UI' ? '\0' : ' ') : value;
      bytes = new TextEncoder().encode(text);
    }
    const head = new Uint8Array(LONG.has(vr) ? 12 : 8);
    const view = new DataView(head.buffer);
    view.setUint16(0, group, true);
    view.setUint16(2, element, true);
    head.set(new TextEncoder().encode(vr), 4);
    if (LONG.has(vr)) view.setUint32(8, bytes.length, true);
    else view.setUint16(6, bytes.length, true);
    return [head, bytes];
  });
  const out = new Uint8Array(parts.flat().reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts.flat()) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const numbers = (values: readonly number[]) => values.map((value) => +value.toFixed(6)).join('\\');

/** The series' files in slice order, named `IM0001.dcm` onwards. */
export function writeSeries({
  shape,
  toRas,
  voxels,
  number,
  description,
  transferSyntax = EXPLICIT_LITTLE_ENDIAN,
}: SeriesVolume) {
  const [columns, rows, slices] = shape;
  if (voxels.length !== columns * rows * slices)
    throw new Error('The voxels do not fill the shape');
  // DICOM's patient axes are left, posterior, superior: RAS with its first two axes turned.
  const lps = (axis: number) => [-toRas[axis]!, -toRas[4 + axis]!, toRas[8 + axis]!];
  const [alongRow, alongColumn, alongSlice, origin] = [lps(0), lps(1), lps(2), lps(3)];
  const length = (v: number[]) => Math.hypot(...v);
  const unit = (v: number[]) => v.map((value) => value / length(v));
  const series = `${UID_ROOT}.${number}`;
  return Array.from({ length: slices }, (_, k) => {
    const instance = `${series}.${k + 1}`;
    const meta = encode([
      [0x0002, 0x0001, 'OB', Uint8Array.of(0, 1)],
      [0x0002, 0x0002, 'UI', MR_IMAGE_STORAGE],
      [0x0002, 0x0003, 'UI', instance],
      [0x0002, 0x0010, 'UI', transferSyntax],
      [0x0002, 0x0012, 'UI', `${UID_ROOT}.0`],
    ]);
    const slice = voxels.subarray(k * rows * columns, (k + 1) * rows * columns);
    const pixels = new Uint8Array(slice.length * 2);
    new DataView(pixels.buffer).setUint16(0, 0, true);
    slice.forEach((value, at) => new DataView(pixels.buffer).setUint16(at * 2, value, true));
    const data = encode([
      [0x0008, 0x0008, 'CS', 'ORIGINAL\\PRIMARY\\M\\ND'],
      [0x0008, 0x0016, 'UI', MR_IMAGE_STORAGE],
      [0x0008, 0x0018, 'UI', instance],
      [0x0008, 0x0060, 'CS', 'MR'],
      [0x0008, 0x0070, 'LO', 'Planum test'],
      [0x0008, 0x103e, 'LO', description],
      [0x0010, 0x0010, 'PN', 'Phantom^Test'],
      [0x0010, 0x0020, 'LO', 'TEST'],
      [0x0018, 0x0050, 'DS', numbers([length(alongSlice)])],
      [0x0018, 0x0080, 'DS', '2300'],
      [0x0018, 0x0081, 'DS', '2.98'],
      [0x0018, 0x0088, 'DS', numbers([length(alongSlice)])],
      [0x0020, 0x000d, 'UI', `${UID_ROOT}.9`],
      [0x0020, 0x000e, 'UI', series],
      [0x0020, 0x0011, 'IS', String(number)],
      [0x0020, 0x0013, 'IS', String(k + 1)],
      [0x0020, 0x0032, 'DS', numbers(origin.map((value, a) => value + k * alongSlice[a]!))],
      [0x0020, 0x0037, 'DS', numbers([...unit(alongRow), ...unit(alongColumn)])],
      [0x0028, 0x0002, 'US', 1],
      [0x0028, 0x0004, 'CS', 'MONOCHROME2'],
      [0x0028, 0x0010, 'US', rows],
      [0x0028, 0x0011, 'US', columns],
      [0x0028, 0x0030, 'DS', numbers([length(alongColumn), length(alongRow)])],
      [0x0028, 0x0100, 'US', 16],
      [0x0028, 0x0101, 'US', 16],
      [0x0028, 0x0102, 'US', 15],
      [0x0028, 0x0103, 'US', 0],
      [0x7fe0, 0x0010, 'OW', pixels],
    ]);
    const length4 = encode([[0x0002, 0x0000, 'UL', meta.length]]);
    const bytes = new Uint8Array(132 + length4.length + meta.length + data.length);
    bytes.set(new TextEncoder().encode('DICM'), 128);
    bytes.set(length4, 132);
    bytes.set(meta, 132 + length4.length);
    bytes.set(data, 132 + length4.length + meta.length);
    return { name: `IM${String(k + 1).padStart(4, '0')}.dcm`, bytes };
  });
}
