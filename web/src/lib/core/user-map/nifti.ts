import { MapFileError } from './map-file-error.ts';

// Not built on nifti-reader-js (in @niivue/niivue): it takes the qform when qform_code > sform_code,
// where nibabel takes the sform, so a map would land elsewhere than nilearn shows it.

/** The most voxels one volume may hold. */
export const MAX_VOXELS = 32 * 2 ** 20;
/** The most values a series may hold across its volumes: 256 MB as float32. */
export const MAX_VALUES = 64 * 2 ** 20;

/**
 * A NIfTI-1 image as nibabel reads it: one 3-D volume, or a series of them along the fourth axis,
 * or a map's fifth.
 */
export interface NiftiImage {
  shape: [number, number, number];
  /** Voxel indices (i, j, k) to world millimetres, row-major 4×4, from nibabel's affine convention. */
  voxelToWorld: number[][];
  /** Each volume's scaled values, x fastest (the file's own order), non-finite values as NaN. */
  volumes: Float32Array[];
  /**
   * nibabel's `get_zooms()[3]` in seconds, for a series whose header gives the time axis a unit
   * (`xyzt_units`) and a positive spacing; null otherwise.
   */
  secondsPerVolume: number | null;
  /** NIfTI `toffset` in seconds. Absent means a start at zero. */
  timeOffsetSeconds?: number;
  /** The code of the transform that places the file (NIFTI_XFORM_*): the space its header names. */
  xform?: number;
  /** `intent_code`: what the values are, when the writer said (NIFTI_INTENT_*). */
  intent: number;
  /** `descrip`, up to its first NUL; SPM names its statistic there. */
  description: string;
}

/** One volume of an image, as it is sampled and its clusters are found. */
export interface NiftiVolume extends Omit<
  NiftiImage,
  'volumes' | 'secondsPerVolume' | 'timeOffsetSeconds' | 'xform'
> {
  data: Float32Array;
}

export function volumeOf(
  { shape, voxelToWorld, volumes, intent, description }: NiftiImage,
  index: number,
): NiftiVolume {
  const data = volumes[index];
  if (!data) throw new RangeError(`The image has no volume ${index}.`);
  return { shape, voxelToWorld, data, intent, description };
}

/** The original affine is read in mm. Unspecified units retain the existing mm convention. */
export function usesMillimetres(view: DataView): boolean {
  const spatial = view.getUint8(123) & 7;
  return spatial === 0 || spatial === 2;
}

/** `xyzt_units` time codes (NIFTI_UNITS_SEC, _MSEC, _USEC) in seconds. */
const TIME_UNITS: Readonly<Record<number, number>> = { 8: 1, 16: 1e-3, 24: 1e-6 };

type Read = (view: DataView, offset: number, little: boolean) => number;

const DATA_TYPES: Record<number, { bytes: number; read: Read; float?: true }> = {
  2: { bytes: 1, read: (view, offset) => view.getUint8(offset) },
  4: { bytes: 2, read: (view, offset, little) => view.getInt16(offset, little) },
  8: { bytes: 4, read: (view, offset, little) => view.getInt32(offset, little) },
  16: { bytes: 4, read: (view, offset, little) => view.getFloat32(offset, little), float: true },
  64: { bytes: 8, read: (view, offset, little) => view.getFloat64(offset, little), float: true },
  256: { bytes: 1, read: (view, offset) => view.getInt8(offset) },
  512: { bytes: 2, read: (view, offset, little) => view.getUint16(offset, little) },
  768: { bytes: 4, read: (view, offset, little) => view.getUint32(offset, little) },
  1024: { bytes: 8, read: (view, offset, little) => exact(view.getBigInt64(offset, little)) },
};

/** An int64 as a number, refused where a float64 would hold a neighbour in its place. */
function exact(stored: bigint): number {
  const value = Number(stored);
  if (BigInt(value) !== stored) throw new MapFileError('inexact', [String(stored)]);
  return value;
}

/** `sizeof_hdr`: NIfTI-1's header. NIfTI-2's 540 bytes are refused. */
const HEADER_BYTES = 348;
/** Room for header extensions (AFNI's XML, FreeSurfer's tags): writers' metadata takes kilobytes. */
const EXTENSION_BYTES = 16 * 2 ** 20;

/**
 * The most bytes a map file may hold, refused before it is read: the 352 bytes before the earliest
 * data (the header and its four extension-flag bytes), room for extensions, and MAX_VALUES values of
 * the widest types read, float64 and int64. So the largest series that can be shown fits with its extensions.
 * A .nii.gz is held to it too: gzip grows only incompressible data, by 5 bytes in 65,535 (41 KB
 * here), which the room for extensions covers.
 */
export const MAX_FILE_BYTES =
  352 + EXTENSION_BYTES + MAX_VALUES * Math.max(...Object.values(DATA_TYPES).map((t) => t.bytes));

/**
 * A .nii.gz reaches the inflater a slice at a time, and a slice is inflated only once the last one's
 * bytes have been read. Deflate expands at most 1,032 to 1, so no more than 17 MB is inflated past
 * the length a header states. In Chromium a 58 MB .nii.gz inflated in about the 0.6 s it took whole;
 * 4 KiB slices took 1.6 times as long.
 */
const SLICE_BYTES = 2 ** 14;

const UNSUPPORTED_TYPES: Record<number, string> = {
  1: 'binary',
  32: 'complex64',
  128: 'RGB24',
  1280: 'uint64',
  1536: 'float128',
  1792: 'complex128',
  2048: 'complex256',
  2304: 'RGBA32',
};

/** nibabel's `Nifti1Header.quaternion_threshold`: three float32 epsilons. */
const QUATERNION_THRESHOLD = 3 * 2 ** -23;

/**
 * Read a single-file NIfTI-1 image (.nii or .nii.gz) with a millimetre affine and scaled data.
 * `units` 'millimetres' refuses a grid in another spatial unit instead of converting it, and a volume
 * of more than `most` voxels is refused.
 */
export function readNifti(
  buffer: ArrayBuffer,
  units: 'convert' | 'millimetres' = 'convert',
  most: number = MAX_VOXELS,
): Promise<NiftiImage> {
  return read(buffer, { units, most, map: false });
}

/**
 * Read a map for Overlay, where a zero voxel has no value. An intercept leaves integers no exact zero
 * (nibabel saves a float map so under an int16 header), so a value within half a stored step of zero
 * reads as zero: the file cannot tell the two apart. AFNI's sub-bricks are read as a series.
 */
export function readMap(buffer: ArrayBuffer): Promise<NiftiImage> {
  return read(buffer, { units: 'convert', most: MAX_VOXELS, map: true });
}

interface Reading {
  units: 'convert' | 'millimetres';
  most: number;
  map: boolean;
}

async function read(buffer: ArrayBuffer, { units, most, map }: Reading): Promise<NiftiImage> {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  const view =
    head[0] === 0x1f && head[1] === 0x8b ? await inflate(buffer, most, map) : new DataView(buffer);
  const { little, shape, count, timed, type, offset, end } = layout(view, most, map);
  if (units === 'millimetres' && !usesMillimetres(view)) throw new MapFileError('spatialUnits');
  const voxels = shape[0] * shape[1] * shape[2];
  if (end > view.byteLength) {
    throw new MapFileError('truncated', [end, view.byteLength]);
  }

  // nibabel's get_slope_inter: a zero or non-finite slope means no scaling, whatever the intercept.
  let slope = view.getFloat32(112, little);
  let inter = view.getFloat32(116, little);
  if (slope === 0 || !Number.isFinite(slope)) [slope, inter] = [1, 0];
  else if (!Number.isFinite(inter)) {
    throw new MapFileError('intercept', [inter]);
  }

  const { affine: voxelToWorld, xform } = bestAffine(view, little);

  const nought = map && !type.float && inter !== 0 ? Math.abs(slope) / 2 : 0;
  const data = new Float32Array(voxels * count);
  for (let i = 0; i < data.length; i++) {
    const value = type.read(view, offset + i * type.bytes, little) * slope + inter;
    data[i] = Math.abs(value) < nought ? 0 : value;
    if (!Number.isFinite(data[i])) {
      if (Number.isFinite(value)) {
        throw new MapFileError('overflow', [value]);
      }
      data[i] = NaN;
    }
  }
  const descrip = new Uint8Array(view.buffer, view.byteOffset + 148, 80);
  const nul = descrip.indexOf(0);
  const description = new TextDecoder('latin1').decode(descrip.subarray(0, nul < 0 ? 80 : nul));
  const volumes = Array.from({ length: count }, (_, n) =>
    data.subarray(n * voxels, (n + 1) * voxels),
  );
  return {
    shape,
    voxelToWorld,
    volumes,
    ...(timed ? seriesTiming(view, little) : { secondsPerVolume: null }),
    xform,
    intent: view.getInt16(68, little),
    description,
  };
}

function seriesTiming(view: DataView, little: boolean) {
  const unit = TIME_UNITS[view.getUint8(123) & 0x38];
  const spacing = view.getFloat32(92, little);
  if (!unit || !Number.isFinite(spacing) || spacing <= 0) {
    return { secondsPerVolume: null };
  }
  const offset = view.getFloat32(136, little);
  return {
    secondsPerVolume: spacing * unit,
    timeOffsetSeconds: Number.isFinite(offset) ? offset * unit : 0,
  };
}

/** The file a reader gave, read whole only when it is no larger than a map file may be. */
export function readMapFile(file: Blob): Promise<ArrayBuffer> {
  if (file.size > MAX_FILE_BYTES) {
    return Promise.reject(new MapFileError('fileSize', [file.size, MAX_FILE_BYTES]));
  }
  return file.arrayBuffer();
}

/**
 * A .nii.gz inflated no further than its header says the file runs: the header is checked first,
 * then the file fills one buffer of the length it states. A stream that runs past it is cancelled
 * and refused, never cut short, so a small gzip of zeros cannot fill the tab's memory.
 */
async function inflate(buffer: ArrayBuffer, most: number, map: boolean): Promise<DataView> {
  const reader = slices(buffer).pipeThrough(new DecompressionStream('gzip')).getReader();
  // The stream failing, read or cancelled (the next slice may have failed meanwhile), is a damaged gzip.
  const damaged = (cause: unknown): never => {
    throw new MapFileError('gzip', [], { cause });
  };
  let file = new Uint8Array(HEADER_BYTES);
  let length = 0;
  for (;;) {
    const { value: chunk } = await reader.read().catch(damaged);
    if (!chunk) return new DataView(file.buffer, 0, length);
    try {
      file = kept(file, length, chunk, most, map);
    } catch (refused) {
      await reader.cancel().catch(damaged);
      throw refused;
    }
    length += chunk.length;
  }
}

/**
 * `file` with `chunk` written at `length`. Until the header is whole, `file` is the header alone;
 * then it is checked, and the file grows once to the length it states, which no chunk may pass.
 */
function kept(
  file: Uint8Array<ArrayBuffer>,
  length: number,
  chunk: Uint8Array,
  most: number,
  map: boolean,
): Uint8Array<ArrayBuffer> {
  const total = length + chunk.length;
  if (length >= HEADER_BYTES) {
    if (total > file.length) throw new MapFileError('inflated', [file.length]);
    file.set(chunk, length);
    return file;
  }
  const header = Math.min(chunk.length, HEADER_BYTES - length);
  file.set(chunk.subarray(0, header), length);
  if (total < HEADER_BYTES) return file;
  const { end } = layout(new DataView(file.buffer), most, map);
  if (total > end) throw new MapFileError('inflated', [end]);
  const whole = new Uint8Array(end);
  whole.set(file);
  whole.set(chunk.subarray(header), HEADER_BYTES);
  return whole;
}

/** `buffer` as a stream of slices, each made when it is asked for. */
export function slices(buffer: ArrayBuffer): ReadableStream<Uint8Array<ArrayBuffer>> {
  let at = 0;
  return new ReadableStream(
    {
      pull(controller) {
        if (at === buffer.byteLength) {
          controller.close();
          return;
        }
        const slice = new Uint8Array(buffer, at, Math.min(SLICE_BYTES, buffer.byteLength - at));
        at += slice.length;
        controller.enqueue(slice);
      },
    },
    { highWaterMark: 0 },
  );
}

/**
 * Where a file's values lie, from its header: everything checked before a value is read, so a
 * .nii.gz is refused for it before it is inflated.
 */
function layout(view: DataView, most: number, map: boolean) {
  const little = byteOrder(view, map);
  if (view.byteLength < HEADER_BYTES) throw new MapFileError('header');

  const magic = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + 344, 4));
  if (magic === 'ni1\0') {
    throw new MapFileError('pair');
  }
  if (magic !== 'n+1\0') {
    throw new MapFileError('magic');
  }

  const { shape, count, timed } = imageShape(view, little, most, map);

  const code = view.getInt16(70, little);
  const type = DATA_TYPES[code];
  if (!type) {
    const name = UNSUPPORTED_TYPES[code];
    throw name
      ? new MapFileError('storedType', [name, code])
      : new MapFileError('unknownType', [code]);
  }

  const voxOffset = view.getFloat32(108, little);
  if (!(voxOffset >= 352)) {
    throw new MapFileError('offset', [voxOffset]);
  }
  const offset = Math.trunc(voxOffset);
  const end = offset + shape[0] * shape[1] * shape[2] * count * type.bytes;
  if (end > MAX_FILE_BYTES) {
    throw new MapFileError('declared', [end, MAX_FILE_BYTES]);
  }
  return { little, shape, count, timed, type, offset, end };
}

/** True for little-endian, from `sizeof_hdr`. */
function byteOrder(view: DataView, map: boolean): boolean {
  if (view.byteLength >= 4) {
    for (const little of [true, false]) if (view.getInt32(0, little) === 348) return little;
    const other = map && view.byteLength >= HEADER_BYTES && otherFormat(view);
    if (other) throw new MapFileError(other);
    if ([true, false].some((little) => view.getInt32(0, little) === 540)) {
      throw new MapFileError('nifti2');
    }
  }
  throw new MapFileError('notNifti');
}

/** What a map that is not NIfTI-1 holds: values on a surface, or a FreeSurfer volume. */
function otherFormat(view: DataView): 'surface' | 'mgz' | null {
  // GIFTI is XML with this document type.
  const text = new TextDecoder('latin1').decode(new Uint8Array(view.buffer, 0, HEADER_BYTES));
  if (/^<\?xml[^]*GIFTI/.test(text)) return 'surface';
  // CIFTI-2 is NIfTI-2 with its first four dimensions, space and time, set to 1.
  for (const little of [true, false]) {
    if (view.getInt32(0, little) !== 540) continue;
    if ([24, 32, 40, 48].every((at) => view.getBigInt64(at, little) === 1n)) return 'surface';
  }
  // MGH is big-endian, version 1, then its size; FreeSurfer saves a surface's values as n × 1 × 1.
  if (view.getInt32(0) !== 1) return null;
  const size = [4, 8, 12].map((at) => view.getInt32(at));
  if (size.some((n) => n < 1)) return null;
  return size[1] === 1 && size[2] === 1 ? 'surface' : 'mgz';
}

function imageShape(view: DataView, little: boolean, most: number, map: boolean) {
  const dim = Array.from({ length: 8 }, (_, i) => view.getInt16(40 + 2 * i, little));
  const rank = dim[0];
  if (rank < 3 || rank > 7) {
    throw new MapFileError('rank', [rank]);
  }
  const sizes = dim.slice(1, rank + 1);
  if (sizes.some((n) => n < 1)) {
    throw new MapFileError('emptyAxis', [sizes.join(' × ')]);
  }
  // The axis the volumes lie along, from 0. AFNI puts a dataset's sub-bricks on the fifth, without an
  // intent (thd_niftiwrite.c); under one, NIfTI-1 keeps vectors or a statistic's parameters there.
  const volumeAxis = map && sizes[3] === 1 && view.getInt16(68, little) === 0 ? 4 : 3;
  if (sizes.slice(volumeAxis + 1).some((n) => n > 1)) {
    throw new MapFileError('dimensions', [sizes.join(' × ')]);
  }
  const shape = sizes.slice(0, 3) as [number, number, number];
  const voxels = shape[0] * shape[1] * shape[2];
  if (voxels > most) {
    throw new MapFileError('tooLarge', [shape.join(' × '), most]);
  }
  const count = sizes[volumeAxis] ?? 1;
  if (voxels * count > MAX_VALUES) {
    throw new MapFileError('tooManyVolumes', [count, Math.floor(MAX_VALUES / voxels)]);
  }
  return { shape, count, timed: count > 1 && volumeAxis === 3 };
}

/** nibabel's `get_best_affine()` after the fixes its header check makes on load, and its code. */
function bestAffine(view: DataView, little: boolean): { affine: number[][]; xform: number } {
  const float = (offset: number) => view.getFloat32(offset, little);
  // Codes outside NIfTI's 0–5 are reset to 0, as nibabel's _chk_xform_code does.
  const xformCode = (offset: number) => {
    const code = view.getInt16(offset, little);
    return code >= 0 && code <= 5 ? code : 0;
  };
  let rows: number[][];
  const xform = xformCode(254) || xformCode(252);
  if (xformCode(254) !== 0) {
    rows = [280, 296, 312].map((row) => [0, 4, 8, 12].map((column) => float(row + column)));
  } else if (xformCode(252) !== 0) {
    rows = qform(float);
  } else {
    throw new MapFileError('orientation');
  }
  // xyzt_units bits 0–2 apply to all three world coordinates, including the origin.
  // Keep the existing millimetre convention when no spatial unit is declared.
  const unit = view.getUint8(123) & 7;
  const mm = unit === 1 ? 1000 : unit === 3 ? 0.001 : 1;
  if (mm !== 1) rows = rows.map((row) => row.map((value) => value * mm));
  const affine = [...rows, [0, 0, 0, 1]];
  if (!affine.flat().every(Number.isFinite)) {
    throw new MapFileError('affineFinite');
  }
  const [a, b, c] = [0, 1, 2].map((column) => rows.map((row) => row[column])) as [
    number[],
    number[],
    number[],
  ];
  const det =
    a[0] * (b[1] * c[2] - b[2] * c[1]) +
    a[1] * (b[2] * c[0] - b[0] * c[2]) +
    a[2] * (b[0] * c[1] - b[1] * c[0]);
  const lengths = Math.hypot(...a) * Math.hypot(...b) * Math.hypot(...c);
  // Relative to the axis lengths, so the test does not depend on voxel size.
  if (!(Math.abs(det) > 1e-6 * lengths)) {
    throw new MapFileError('singular');
  }
  return { affine, xform };
}

/**
 * The qform of a NIfTI-1 file whose stored qform_code exceeds a set sform_code: there nifti-reader-js
 * and brainchop place the volume with it, where `readNifti` takes the sform. Null otherwise. Only the
 * header of a .nii.gz is inflated; the file must have been read by `readNifti`.
 */
export async function qformOverSform(buffer: ArrayBuffer): Promise<number[][] | null> {
  let view = new DataView(buffer);
  if (view.getUint8(0) === 0x1f && view.getUint8(1) === 0x8b) {
    const reader = slices(buffer).pipeThrough(new DecompressionStream('gzip')).getReader();
    const header = new Uint8Array(HEADER_BYTES);
    for (let length = 0; length < HEADER_BYTES;) {
      const { value } = await reader.read();
      if (!value) throw new Error('The header was read before');
      header.set(value.subarray(0, HEADER_BYTES - length), length);
      length += value.length;
    }
    await reader.cancel();
    view = new DataView(header.buffer);
  }
  const little = byteOrder(view, false);
  const [qformCode, sformCode] = [252, 254].map((offset) => view.getInt16(offset, little));
  if (!(sformCode! >= 1 && sformCode! <= 5 && qformCode! > sformCode!)) return null;
  return [...qform((offset) => view.getFloat32(offset, little)), [0, 0, 0, 1]];
}

/** nibabel's `get_qform()`: `fillpositive` for w, then `quat2mat`, zooms and qfac. */
function qform(float: (offset: number) => number): number[][] {
  const [x, y, z] = [256, 260, 264].map(float) as [number, number, number];
  const w2 = 1 - (x * x + y * y + z * z);
  let w: number;
  if (Math.abs(w2) < QUATERNION_THRESHOLD) {
    w = 0;
  } else if (w2 < 0) {
    throw new MapFileError('quaternion');
  } else {
    w = Math.sqrt(w2);
  }
  const s = 2 / (w * w + x * x + y * y + z * z);
  const [X, Y, Z] = [x * s, y * s, z * s];
  const [wX, wY, wZ] = [w * X, w * Y, w * Z];
  const [xX, xY, xZ] = [x * X, x * Y, x * Z];
  const [yY, yZ, zZ] = [y * Y, y * Z, z * Z];
  const rotation = [
    [1 - (yY + zZ), xY - wZ, xZ + wY],
    [xY + wZ, 1 - (xX + zZ), yZ - wX],
    [xZ - wY, yZ + wX, 1 - (xX + yY)],
  ];
  // nibabel's header check on load: qfac outside ±1 becomes 1, a zero pixdim 1, a negative one its abs.
  const pixdim = [76, 80, 84, 88].map(float) as [number, number, number, number];
  const qfac = pixdim[0] === -1 || pixdim[0] === 1 ? pixdim[0] : 1;
  const zooms = pixdim.slice(1).map((size) => (size === 0 ? 1 : Math.abs(size)));
  zooms[2] *= qfac;
  const offsets = [268, 272, 276].map(float);
  return rotation.map((row, i) => [...row.map((r, j) => r * zooms[j]), offsets[i]]);
}
