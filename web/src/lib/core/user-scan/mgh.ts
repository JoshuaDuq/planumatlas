// A FreeSurfer MGH volume (.mgh, or .mgz gzipped) as the single-file NIfTI-1 the scan is read from:
// the same voxels in the same order, on the grid nibabel reads from the MGH header. Brainchop and the
// scan worker then read one format.
import { MapFileError } from '../user-map/map-file-error.ts';
import { MAX_VOXELS, slices } from '../user-map/nifti.ts';
import { ScanError } from './scan-error.ts';

/** The MGH header: big-endian, the values after it. */
const HEADER_BYTES = 284;
export const NIFTI_HEADER_BYTES = 352;
const NIFTI_DIM_MAX = 32767;
/** The most a .mgz may hold after its values: FreeSurfer's footer is the scan's parameters and tags. */
const FOOTER_BYTES = 16 * 2 ** 20;

/** MGH voxel types (MRI_UCHAR, MRI_INT, MRI_FLOAT, MRI_SHORT, MRI_USHRT) as NIfTI-1 data types. */
const TYPES: Record<number, { nifti: number; bytes: 1 | 2 | 4 }> = {
  0: { nifti: 2, bytes: 1 },
  1: { nifti: 8, bytes: 4 },
  3: { nifti: 16, bytes: 4 },
  4: { nifti: 4, bytes: 2 },
  10: { nifti: 512, bytes: 2 },
};

/** A file FreeSurfer names as an MGH volume. */
export const isMgh = (name: string): boolean => /\.(mgz|mgh|mgh\.gz)$/i.test(name);

/** Where a volume's values end, from its header: everything checked before a value is read. */
function layout(view: DataView) {
  // Every MGH file is version 1.
  if (view.byteLength < HEADER_BYTES || view.getInt32(0) !== 1) throw new ScanError('mgh');
  const shape = [4, 8, 12].map((at) => view.getInt32(at)) as [number, number, number];
  const frames = view.getInt32(16);
  if ([...shape, frames].some((size) => size < 1)) {
    throw new MapFileError('emptyAxis', [[...shape, frames].join(' × ')]);
  }
  if (frames > 1) throw new ScanError('series');
  const voxels = shape[0] * shape[1] * shape[2];
  if (voxels > MAX_VOXELS) throw new MapFileError('tooLarge', [shape.join(' × '), MAX_VOXELS]);
  const type = TYPES[view.getInt32(20)];
  if (!type) throw new ScanError('mghType');
  // goodRASFlag: without it the header states no grid, and the program reading the file assumes one
  // (FreeSurfer reads any flag ≤ 0 so). The scan is not placed by an assumption, as a NIfTI with
  // neither qform nor sform is not.
  if (view.getInt16(28) <= 0) throw new ScanError('mghGrid');
  return { shape, type, end: HEADER_BYTES + voxels * type.bytes };
}

/**
 * A .mgz inflated into no more than its header says the values take: the header is checked first,
 * then the values fill one buffer of the length it states. What follows them (scan parameters,
 * tags) is inflated to the stream's end, so a damaged file is found, and kept nowhere; a stream that
 * runs further than any footer is cancelled and refused.
 */
async function inflate(buffer: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const reader = slices(buffer).pipeThrough(new DecompressionStream('gzip')).getReader();
  // The stream failing, read or cancelled, is a damaged gzip.
  const damaged = (cause: unknown): never => {
    throw new ScanError('mghGzip', { cause });
  };
  const refused = async (reason: Error): Promise<never> => {
    await reader.cancel().catch(damaged);
    throw reason;
  };
  let file = new Uint8Array(HEADER_BYTES);
  let length = 0;
  let footer = 0;
  for (;;) {
    const { value } = await reader.read().catch(damaged);
    if (!value) return file.subarray(0, length);
    let chunk: Uint8Array = value;
    if (file.length === HEADER_BYTES) {
      const head = chunk.subarray(0, HEADER_BYTES - length);
      file.set(head, length);
      length += head.length;
      if (length < HEADER_BYTES) continue;
      chunk = chunk.subarray(head.length);
      let end: number;
      try {
        ({ end } = layout(new DataView(file.buffer)));
      } catch (reason) {
        return refused(reason as Error);
      }
      const whole = new Uint8Array(end);
      whole.set(file);
      file = whole;
    }
    const values = chunk.subarray(0, file.length - length);
    file.set(values, length);
    length += values.length;
    footer += chunk.length - values.length;
    if (footer > FOOTER_BYTES) return refused(new MapFileError('inflated', [file.length]));
  }
}

/** The header alone, of a .mgz inflated no further than its end. */
async function head(buffer: ArrayBuffer): Promise<DataView> {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b)
    return new DataView(bytes.slice(0, HEADER_BYTES).buffer);
  const reader = slices(buffer).pipeThrough(new DecompressionStream('gzip')).getReader();
  const damaged = (cause: unknown): never => {
    throw new ScanError('mghGzip', { cause });
  };
  const header = new Uint8Array(HEADER_BYTES);
  let length = 0;
  while (length < HEADER_BYTES) {
    const { value } = await reader.read().catch(damaged);
    if (!value) break;
    const part = value.subarray(0, HEADER_BYTES - length);
    header.set(part, length);
    length += part.length;
  }
  await reader.cancel().catch(damaged);
  return new DataView(header.buffer, 0, length);
}

/**
 * The grid nibabel reads from the header (`MGHHeader.get_affine`): each axis's direction cosines
 * times its voxel size, placed so that the centre voxel, `shape / 2`, lies at the header's `c_ras`.
 */
function gridOf(view: DataView, shape: readonly number[]) {
  const float = (at: number) => view.getFloat32(at);
  const size = [30, 34, 38].map(float);
  // x_r x_a x_s, then y's and z's: one axis's direction in world RAS after another.
  const cosines = Array.from({ length: 9 }, (_, i) => float(42 + 4 * i));
  const centre = [78, 82, 86].map(float);
  const [x, y, z] = [0, 3, 6].map((at) => cosines.slice(at, at + 3));
  const turn =
    x[0]! * (y[1]! * z[2]! - y[2]! * z[1]!) -
    x[1]! * (y[0]! * z[2]! - y[2]! * z[0]!) +
    x[2]! * (y[0]! * z[1]! - y[1]! * z[0]!);
  if (
    size.some((v) => !(v > 0 && v < Infinity)) ||
    !(Math.abs(turn) > 0 && Math.abs(turn) < Infinity) ||
    !centre.every(Number.isFinite)
  )
    throw new ScanError('mghGrid');
  const affine = [0, 1, 2].map((row) => {
    const linear = [0, 1, 2].map((axis) => cosines[axis * 3 + row]! * size[axis]!);
    const offset = centre[row]! - linear.reduce((sum, v, axis) => sum + (v * shape[axis]!) / 2, 0);
    return [...linear, offset];
  });
  return { size, affine };
}

/**
 * A volume's shape and grid, from its header alone: what `mghToNifti` places its values on. A
 * subject's labels are checked on it before the folder's other files are read (subject.ts).
 */
export async function mghGrid(
  buffer: ArrayBuffer,
): Promise<{ shape: [number, number, number]; voxelToWorld: number[][] }> {
  const view = await head(buffer);
  const { shape } = layout(view);
  return { shape, voxelToWorld: gridOf(view, shape).affine };
}

/**
 * The header of a single-file little-endian NIfTI-1 volume, written at the start of `out`: its shape,
 * voxel sizes in millimetres, data type, and an sform to scanner RAS with no qform.
 */
export function writeNiftiHeader(
  out: Uint8Array,
  shape: readonly number[],
  size: readonly number[],
  type: { nifti: number; bytes: number },
  affine: readonly (readonly number[])[],
): void {
  const header = new DataView(out.buffer, out.byteOffset, NIFTI_HEADER_BYTES);
  const LITTLE = true;
  header.setInt32(0, 348, LITTLE);
  [3, ...shape, 1, 1, 1, 1].forEach((n, i) => header.setInt16(40 + 2 * i, n, LITTLE));
  header.setInt16(70, type.nifti, LITTLE);
  header.setInt16(72, type.bytes * 8, LITTLE);
  // pixdim holds each voxel's size; an axis's direction is the sform's.
  [1, ...size].forEach((v, i) => header.setFloat32(76 + 4 * i, v, LITTLE));
  header.setFloat32(108, NIFTI_HEADER_BYTES, LITTLE);
  header.setFloat32(112, 1, LITTLE);
  // Millimetres; the sform is the scanner's.
  header.setUint8(123, 2);
  header.setInt16(254, 1, LITTLE);
  affine
    .slice(0, 3)
    .forEach((row, r) => row.forEach((v, c) => header.setFloat32(280 + 16 * r + 4 * c, v, LITTLE)));
  out.set([0x6e, 0x2b, 0x31, 0], 344);
}

/** The scan's parameters after an MGH volume's values: TR, flip angle, TE, TI and field of view. */
const SCAN_PARAMETER_BYTES = 5 * 4;

/**
 * An MGH volume without the tags FreeSurfer writes after its scan parameters: the command lines that
 * made it, with the paths of the files they read, the user and the host, the talairach.xfm's path and
 * a colour table's file name. Its header, values and scan parameters are kept byte for byte, and a
 * .mgz is gzipped again.
 */
export async function mghWithoutTags(buffer: ArrayBuffer): Promise<Uint8Array> {
  const bytes = new Uint8Array(buffer);
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const through = async (stream: CompressionStream | DecompressionStream, from: Uint8Array) =>
    new Uint8Array(
      await new Response(new Blob([from as BlobPart]).stream().pipeThrough(stream)).arrayBuffer(),
    );
  const file = gzipped ? await through(new DecompressionStream('gzip'), bytes) : bytes;
  const { end } = layout(new DataView(file.buffer, file.byteOffset, file.byteLength));
  if (file.length < end) throw new MapFileError('truncated', [end, file.length]);
  const kept = file.slice(0, Math.min(file.length, end + SCAN_PARAMETER_BYTES));
  return gzipped ? through(new CompressionStream('gzip'), kept) : kept;
}

/** The volume as an uncompressed little-endian NIfTI-1 file with an sform and no qform, on `gridOf`'s grid. */
export async function mghToNifti(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  const file =
    head[0] === 0x1f && head[1] === 0x8b ? await inflate(buffer) : new Uint8Array(buffer);
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const { shape, type, end } = layout(view);
  // A NIfTI-1 dim is an int16. A longer axis holds a surface's values, one per vertex: no volume.
  if (shape.some((length) => length > NIFTI_DIM_MAX)) throw new ScanError('mgh');
  if (file.byteLength < end) throw new MapFileError('truncated', [end, file.byteLength]);

  const { size, affine } = gridOf(view, shape);

  const voxels = shape[0] * shape[1] * shape[2];
  const out = new Uint8Array(NIFTI_HEADER_BYTES + voxels * type.bytes);
  writeNiftiHeader(out, shape, size.map(Math.abs), type, affine);

  // MGH stores its values big-endian; each one's bytes are reversed.
  const values = file.subarray(HEADER_BYTES, end);
  const data = out.subarray(NIFTI_HEADER_BYTES);
  if (type.bytes === 1) data.set(values);
  else {
    const width = type.bytes;
    for (let at = 0; at < values.length; at += width) {
      for (let b = 0; b < width; b++) data[at + b] = values[at + width - 1 - b]!;
    }
  }
  return out.buffer;
}
