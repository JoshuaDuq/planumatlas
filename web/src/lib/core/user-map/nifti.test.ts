import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, test, vi } from 'vitest';
import { readRepoJson, repoRoot } from '../../../../test/repo.ts';
import { carryImage } from './carry.ts';
import { volumeParts } from './display.ts';
import {
  MAX_FILE_BYTES,
  MAX_VALUES,
  MAX_VOXELS,
  readMap,
  readMapFile,
  readNifti,
} from './nifti.ts';

const FIXTURES = 'web/src/lib/core/user-map/fixtures/';

/** nibabel's `img.shape`, `img.affine` and `get_fdata()` (x fastest) per fixture, from make-fixtures.py. */
const expected = readRepoJson<
  Record<
    string,
    {
      shape: number[];
      affine: number[][];
      intent: number;
      description: string;
      data: (number | null | 'Infinity' | '-Infinity')[];
      /** The float32 map nibabel stored as integers. */
      source?: number[];
    }
  >
>(`${FIXTURES}expected.json`);

/** A fixture's bytes, optionally patched through a DataView. */
function fixture(name: string, patch?: (view: DataView) => void): ArrayBuffer {
  const file = readFileSync(resolve(repoRoot, FIXTURES, name));
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  patch?.(new DataView(buffer));
  return buffer;
}

/** Within half a float32 step of nibabel's float64, which is all a Float32Array can hold. */
const F32 = 2 ** -24;

async function assertReadsAsNibabel(name: string, buffer = fixture(name)) {
  const image = await readNifti(buffer);
  const wanted = expected[name]!;
  assert.deepEqual(image.shape, wanted.shape);
  assert.equal(image.intent, wanted.intent);
  assert.equal(image.description, wanted.description);
  assert.equal(image.secondsPerVolume, null);
  assert.deepEqual(
    image.voxelToWorld.map((row) => row.length),
    [4, 4, 4, 4],
  );
  image.voxelToWorld.flat().forEach((value, i) => {
    const target = wanted.affine.flat()[i]!;
    assert.ok(Math.abs(value - target) <= F32 * Math.max(1, Math.abs(target)), `affine ${i}`);
  });
  assert.equal(image.volumes.length, 1);
  const data = image.volumes[0]!;
  assert.equal(data.length, wanted.data.length);
  wanted.data.forEach((target, i) => {
    const value = data[i]!;
    if (typeof target === 'number') {
      assert.ok(
        Math.abs(value - target) <= F32 * Math.abs(target),
        `voxel ${i}: ${value} ≠ ${target}`,
      );
    } else {
      assert.ok(Number.isNaN(value), `voxel ${i}: ${value}, nibabel ${target}`);
    }
  });
}

test('the sform places a map when its code is set, over a different qform', async () => {
  await assertReadsAsNibabel('float32-sform.nii');
});

test('int64 values read as nibabel reads them, and one a float64 cannot hold is refused by its value', async () => {
  await assertReadsAsNibabel('int64-slope.nii');
  const holding = (value: bigint) =>
    fixture('int64-slope.nii', (view) => view.setBigInt64(352, value, true));
  // 2⁵³ + 1 is the first integer between two float64 values.
  for (const value of [2n ** 53n + 1n, -(2n ** 53n) - 1n, 2n ** 63n - 1n]) {
    await assert.rejects(readNifti(holding(value)), {
      code: 'inexact',
      params: [String(value)],
    });
  }
  // uint64 is still refused by its type.
  const unsigned = fixture('int64-slope.nii', (view) => view.setInt16(70, 1280, true));
  await assert.rejects(readNifti(unsigned), /uint64 values \(data type 1280\)/);
});

test('an integer map’s background is zero under an intercept, as in the map it was saved from; a scan keeps every value', async () => {
  const name = 'int16-intercept.nii';
  await assertReadsAsNibabel(name);
  const scan = (await readNifti(fixture(name))).volumes[0]!;
  assert.ok(scan.every((value) => value !== 0));
  const map = (await readMap(fixture(name))).volumes[0]!;
  assert.deepEqual(
    [...map],
    expected[name]!.source!.map((value, i) => (value === 0 ? 0 : scan[i])),
  );
});

test('only an integer within half a stored step of zero, under an intercept, reads as zero', async () => {
  const stored = [2000, 2001, 1999];
  const at = async (slope: number, intercept: number) =>
    (
      await readMap(
        fixture('uint16-slope.nii', (view) => {
          view.setFloat32(112, slope, true);
          view.setFloat32(116, intercept, true);
          stored.forEach((value, i) => view.setUint16(352 + 2 * i, value, true));
        }),
      )
    ).volumes[0]!.slice(0, 3);
  // −0.5 × 2000 + 1000.1875 is 0.1875, under half of the 0.5 step.
  assert.deepEqual([...(await at(-0.5, 1000.1875))], [0, -0.3125, 0.6875]);
  // Halfway between two stored values, zero is neither.
  assert.deepEqual([...(await at(-0.5, 1000.25))], [0.25, -0.25, 0.75]);

  // Every other type and scaling: the same bits as a scan's.
  for (const other of FIXTURE_NAMES.filter((each) => each !== 'int16-intercept.nii')) {
    assert.deepEqual(await readMap(fixture(other)), await readNifti(fixture(other)));
  }
  const scaled = fixture('float32-sform.nii', (view) => {
    view.setFloat32(112, 100, true);
    view.setFloat32(116, 2, true);
  });
  assert.deepEqual(await readMap(scaled), await readNifti(scaled));
});

test('a grid in metres or microns is refused where millimetres are required', async () => {
  for (const spatial of [1, 3, 7]) {
    const file = fixture('float32-sform.nii', (view) => view.setUint8(123, spatial | 8));
    await assert.rejects(readNifti(file, 'millimetres'), { code: 'spatialUnits' });
    await assert.rejects(
      readNifti(Uint8Array.from(gzipSync(new Uint8Array(file))).buffer, 'millimetres'),
      { code: 'spatialUnits' },
    );
  }
  // NiBabel leaves the units unspecified by default. The time bits do not set a spatial unit.
  for (const spatial of [0, 2]) {
    const file = fixture('int16-be-qform.nii', (view) => view.setUint8(123, spatial | 16));
    await assertReadsAsNibabel('int16-be-qform.nii', file);
  }
});

test('the code of the transform that places the file is kept: the sform’s, or the qform’s without one', async () => {
  const xform = async (sform: number, qform: number) =>
    (
      await readNifti(
        fixture('float32-sform.nii', (view) => {
          view.setInt16(252, qform, true);
          view.setInt16(254, sform, true);
        }),
      )
    ).xform;
  assert.equal(await xform(3, 1), 3);
  assert.equal(await xform(4, 1), 4);
  assert.equal(await xform(0, 1), 1);
});

test('a qform with a higher code than the sform still loses to it, as in nibabel', async () => {
  await assertReadsAsNibabel('int8-qform-over-sform.nii');
});

test('a big-endian int16 map is scaled and placed by its qform with qfac −1', async () => {
  await assertReadsAsNibabel('int16-be-qform.nii');
});

test('an sform in micrometres places the voxel axes and origin in millimetres', async () => {
  const file = fixture('float32-sform.nii', (view) => {
    view.setUint8(123, 3 | 16); // NIFTI_UNITS_MICRON | NIFTI_UNITS_MSEC
    [0, -2000, 0, -42000, 2000, 0, 0, 22000, 0, 0, 3000, 6000].forEach((v, i) =>
      view.setFloat32(280 + 4 * i, v, true),
    );
  });
  assert.deepEqual((await readNifti(file)).voxelToWorld, [
    [0, -2, 0, -42],
    [2, 0, 0, 22],
    [0, 0, 3, 6],
    [0, 0, 0, 1],
  ]);
});

test('a qform in metres converts both spacing and translation to millimetres', async () => {
  const file = fixture('int16-be-qform.nii', (view) => {
    view.setUint8(123, 1); // NIFTI_UNITS_METER
    for (const offset of [256, 260, 264]) view.setFloat32(offset, 0, false);
    view.setFloat32(80, 0.002, false);
    view.setFloat32(268, -0.042, false);
  });
  const { voxelToWorld } = await readNifti(file);
  assert.ok(Math.abs(voxelToWorld[0]![0]! - 2) < 1e-6);
  assert.ok(Math.abs(voxelToWorld[0]![3]! + 42) < 1e-5);
});

test('a gzipped mask reads as the file inside it', async () => {
  await assertReadsAsNibabel('uint8-mask.nii.gz');
});

test('float64 NaN and ±Inf read as NaN, from the data offset past an extension', async () => {
  await assertReadsAsNibabel('float64-nonfinite.nii');
});

test('uint16, int32 and big-endian uint32 keep sign and width; a 0 or NaN slope means no scaling', async () => {
  for (const name of ['uint16-slope.nii', 'int32-slope-zero.nii', 'uint32-be-slope-nan.nii']) {
    await assertReadsAsNibabel(name);
  }
});

test('the qform takes the fixes nibabel makes on load, and its quaternion threshold', async () => {
  // qfac 0, pixdims 0 and −3, sform_code 7, and w² just under the threshold.
  await assertReadsAsNibabel('qform-fixups.nii');
});

test('a 4-D file holding one volume reads as 3-D; axes past the fourth are refused', async () => {
  const dims = (...dim: number[]) =>
    fixture('float32-sform.nii', (view) => {
      dim.forEach((n, i) => view.setInt16(40 + 2 * i, n, true));
    });
  await assertReadsAsNibabel('float32-sform.nii', dims(4, 3, 4, 2, 1));
  // nibabel ignores dims past dim[0], so a 3-D file may leave them 0 or stale.
  await assertReadsAsNibabel('float32-sform.nii', dims(3, 3, 4, 2, 0, 5));
  await assert.rejects(readNifti(dims(4, 3, 4, 2, 3)), /truncated/);
  await assert.rejects(readNifti(dims(5, 3, 4, 2, 1, 2)), /dimensions are 3 × 4 × 2 × 1 × 2/);
  await assert.rejects(readNifti(dims(2, 3, 4)), /neither a 3-D volume nor a series/);
  await assert.rejects(readNifti(dims(3, 3, 0, 2)), /empty axis/);
});

/** float32-sform.nii as a series of `count` volumes, volume n holding its values plus n. */
function series(count: number, units: number, spacing: number): ArrayBuffer {
  const file = fixture('float32-sform.nii');
  const view = new DataView(file);
  const offset = view.getFloat32(108, true);
  const voxels = (file.byteLength - offset) / 4;
  const out = new ArrayBuffer(offset + 4 * voxels * count);
  new Uint8Array(out).set(new Uint8Array(file, 0, offset));
  const target = new DataView(out);
  for (let n = 0; n < count; n++) {
    for (let i = 0; i < voxels; i++) {
      target.setFloat32(
        offset + 4 * (n * voxels + i),
        view.getFloat32(offset + 4 * i, true) + n,
        true,
      );
    }
  }
  target.setInt16(40, 4, true);
  target.setInt16(48, count, true);
  target.setUint8(123, units);
  target.setFloat32(92, spacing, true);
  return out;
}

test('a series reads each volume in the file’s order, and its spacing in seconds from the time unit', async () => {
  const base = (await readNifti(fixture('float32-sform.nii'))).volumes[0]!;
  // NIFTI_UNITS_MM | NIFTI_UNITS_SEC: fMRIPrep's BOLD header.
  const image = await readNifti(series(3, 2 | 8, 2));
  assert.equal(image.volumes.length, 3);
  image.volumes.forEach((volume, n) => {
    assert.deepEqual(
      Array.from(volume, (value) => (Number.isNaN(value) ? null : value)),
      Array.from(base, (value) => (Number.isNaN(value) ? null : Math.fround(value + n))),
    );
  });
  assert.equal(image.secondsPerVolume, 2);
  assert.equal((await readNifti(series(3, 2 | 16, 720))).secondsPerVolume, 0.72);
  // nibabel's own header and concat_imgs leave the unit unknown: no time is guessed.
  assert.equal((await readNifti(series(3, 2, 1))).secondsPerVolume, null);
  assert.equal((await readNifti(series(3, 2 | 8, 0))).secondsPerVolume, null);
});

/** `series` as AFNI's thd_niftiwrite.c lays out sub-bricks, x × y × z × 1 × n, under `intent`. */
function bricks(count: number, intent = 0, dims: number[] = [1, count]): ArrayBuffer {
  const file = series(count, 2 | 8, 2);
  const view = new DataView(file);
  view.setInt16(40, 3 + dims.length, true);
  dims.forEach((n, i) => view.setInt16(48 + 2 * i, n, true));
  view.setInt16(68, intent, true);
  return file;
}

test('AFNI’s sub-bricks along the fifth dimension read as a series without times, whole or gzipped', async () => {
  const { volumes } = await readNifti(series(3, 2 | 8, 2));
  for (const file of [bricks(3), gzip(bricks(3))]) {
    const image = await readMap(file);
    assert.deepEqual(image.volumes, volumes);
    assert.deepEqual([image.secondsPerVolume, image.timeOffsetSeconds], [null, undefined]);
  }
  assert.equal((await readMap(bricks(1))).volumes.length, 1);
  // Along the fourth the same volumes are a series in time.
  assert.equal((await readMap(series(3, 2 | 8, 2))).secondsPerVolume, 2);
});

test('a fifth dimension that holds a vector, a statistic’s parameters or a second axis is refused', async () => {
  // NIfTI-1: matrices, displacements, vectors, points, triangles, quaternions, RGB(A); then a T or P
  // statistic, whose fifth dimension holds its parameters.
  for (const intent of [1004, 1005, 1006, 1007, 1008, 1009, 1010, 2003, 2004, 3, 22]) {
    await assert.rejects(readMap(bricks(3, intent)), { code: 'dimensions' }, `intent ${intent}`);
  }
  for (const dims of [
    [3, 2],
    [1, 3, 2],
    [1, 1, 3],
  ]) {
    await assert.rejects(readMap(bricks(6, 0, dims)), { code: 'dimensions' }, dims.join());
  }
  // Only a map: every other reader keeps to four.
  await assert.rejects(readNifti(bricks(3)), { code: 'dimensions' });
});

test('a map saved on a surface or as a FreeSurfer volume is refused for what it is, whole or gzipped', async () => {
  for (const [name, code] of [
    ['cifti.dscalar.nii', 'surface'],
    ['gifti.func.gii', 'surface'],
    ['surface.mgh', 'surface'],
    ['volume.mgh', 'mgz'],
  ] as const) {
    for (const file of [fixture(name), gzip(fixture(name))]) {
      await assert.rejects(readMap(file), { name: 'MapFileError', code }, name);
      // Your scan and the other readers word these themselves.
      const other = name === 'cifti.dscalar.nii' ? 'nifti2' : 'notNifti';
      await assert.rejects(readNifti(file), { code: other }, name);
    }
  }
  // A NIfTI-2 volume can be saved again, and another XML file is no surface.
  const volume = fixture('cifti.dscalar.nii', (view) => view.setBigInt64(24, 2n, true));
  await assert.rejects(readMap(volume), { code: 'nifti2' });
  const xml = new TextEncoder().encode('<?xml version="1.0"?>'.padEnd(400)).buffer;
  await assert.rejects(readMap(xml), { code: 'notNifti' });
});

test('series times include the NIfTI time origin in the same units as the spacing', async () => {
  const times = async (units: number, spacing: number, offset: number) => {
    const file = series(3, 2 | units, spacing);
    new DataView(file).setFloat32(136, offset, true);
    const image = await readNifti(file);
    // Sample the fixture's first voxel on a tiny grid to exercise the summary sent to the UI.
    const point = Float32Array.of(-60.25, 40.5, -20.75);
    const side = { pial: point, white: point };
    const { summary } = carryImage(
      image,
      0,
      {
        origin: [0, 0, 0],
        shape: [2, 2, 2],
        spacing: 1,
        map(_points, count, out) {
          for (let n = 0; n < count; n++) out.set(point, 3 * n);
        },
      },
      { left: side, right: side },
    );
    return image.volumes.map((_, index) => volumeParts(summary, index, 'en')[2]);
  };
  assert.deepEqual(await times(16, 720, 1500), ['1.5\u202fs', '2.22\u202fs', '2.94\u202fs']);
  assert.deepEqual(await times(24, 500000, -500000), ['−0.5\u202fs', '0\u202fs', '0.5\u202fs']);
  assert.deepEqual(await times(8, 2, 0), ['0\u202fs', '2\u202fs', '4\u202fs']);
  assert.deepEqual(await times(0, 2, 3), [null, null, null]);
});

test('a volume over MAX_VOXELS, or a series over MAX_VALUES, is refused by its size', async () => {
  const grid = (z: number, volumes = 1) =>
    fixture('float32-sform.nii', (view) => {
      [4, 512, 512, z, volumes].forEach((n, i) => view.setInt16(40 + 2 * i, n, true));
    });
  assert.equal(512 * 512 * 128, MAX_VOXELS);
  assert.equal(2 * MAX_VOXELS, MAX_VALUES);
  await assert.rejects(readNifti(grid(129)), /512 × 512 × 129 voxels, over the limit/);
  await assert.rejects(readNifti(grid(128, 3)), /holds 3 volumes; up to 2 of its size/);
  await assert.rejects(readNifti(grid(128, 2)), /truncated/);
  // A reader of larger volumes states its own limit.
  await assert.rejects(readNifti(grid(129), 'convert', 512 * 512 * 129), /truncated/);
  await assert.rejects(
    readNifti(grid(130), 'convert', 512 * 512 * 129),
    /130 voxels, over the limit/,
  );
});

test('files that are not single-file NIfTI-1 are refused, each for its reason', async () => {
  const sizeofHdr = (little: boolean) =>
    fixture('float32-sform.nii', (view) => view.setInt32(0, 540, little));
  await assert.rejects(readNifti(sizeofHdr(true)), /NIfTI-2/);
  await assert.rejects(readNifti(sizeofHdr(false)), /NIfTI-2/);
  const magic = (text: string) =>
    fixture('float32-sform.nii', (view) => {
      [...text].forEach((char, i) => view.setUint8(344 + i, char.charCodeAt(0)));
    });
  await assert.rejects(readNifti(magic('ni1\0')), /\.hdr\/\.img pair/);
  await assert.rejects(readNifti(magic('n+2\0')), /no NIfTI magic/);
  await assert.rejects(
    readNifti(fixture('float32-sform.nii').slice(0, 300)),
    /inside its NIfTI header/,
  );
  await assert.rejects(
    readNifti(new TextEncoder().encode('not an image').buffer),
    /not a NIfTI image/,
  );
});

test('a map without a usable orientation is refused', async () => {
  const sform = (patch: (view: DataView) => void) => readNifti(fixture('float32-sform.nii', patch));
  await assert.rejects(
    sform((view) => [252, 254].forEach((offset) => view.setInt16(offset, 0, true))),
    /states no orientation/,
  );
  await assert.rejects(
    sform((view) => view.setFloat32(280, NaN, true)),
    /non-finite entry/,
  );
  await assert.rejects(
    sform((view) => [312, 316, 320].forEach((offset) => view.setFloat32(offset, 0, true))),
    /singular/,
  );
  const quaternion = fixture('int16-be-qform.nii', (view) => {
    [256, 260, 264].forEach((offset) => view.setFloat32(offset, 0.9, false));
  });
  await assert.rejects(readNifti(quaternion), /quaternion is not a rotation/);
});

test('data that cannot be read as stored, or shown as float32, is refused', async () => {
  const header = (patch: (view: DataView) => void) =>
    readNifti(fixture('float32-sform.nii', patch));
  await assert.rejects(
    header((view) => view.setInt16(70, 128, true)),
    /RGB24 values \(data type 128\)/,
  );
  await assert.rejects(
    header((view) => view.setInt16(70, 3, true)),
    /code 3 is not a NIfTI-1 type/,
  );
  await assert.rejects(
    header((view) => view.setFloat32(108, 348, true)),
    /vox_offset 348/,
  );
  const whole = fixture('float32-sform.nii');
  await assert.rejects(readNifti(whole.slice(0, whole.byteLength - 1)), /truncated/);
  const gzip = fixture('uint8-mask.nii.gz');
  await assert.rejects(readNifti(gzip.slice(0, gzip.byteLength - 20)), /could not be decompressed/);
  const nanIntercept = fixture('int16-be-qform.nii', (view) => view.setFloat32(116, NaN, false));
  await assert.rejects(readNifti(nanIntercept), /scl_inter\) is NaN/);
  const huge = fixture('float64-nonfinite.nii', (view) => {
    view.setFloat64(view.getFloat32(108, true), 1e300, true);
  });
  await assert.rejects(readNifti(huge), /1e\+300, beyond the float32 range/);
});

const gzip = (buffer: ArrayBuffer) => {
  const bytes = gzipSync(new Uint8Array(buffer));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};

const Inflater = DecompressionStream;
afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * DecompressionStream as the reader meets it, its output cut into chunks of at most `size` bytes;
 * `bytes` counts what has been pulled from it.
 */
function inflatedIn(size: number): { bytes: number } {
  const pulled = { bytes: 0 };
  vi.stubGlobal(
    'DecompressionStream',
    class {
      readonly writable: WritableStream<BufferSource>;
      readonly readable: ReadableStream<Uint8Array>;
      constructor(format: CompressionFormat) {
        const inner = new Inflater(format);
        this.writable = inner.writable;
        this.readable = inner.readable.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              pulled.bytes += chunk.length;
              for (let at = 0; at < chunk.length; at += size) {
                controller.enqueue(chunk.subarray(at, at + size));
              }
            },
          }),
        );
      }
    },
  );
  return pulled;
}

/** Every fixture file, by name: expected.json also records the nibabel version. */
const FIXTURE_NAMES = Object.keys(expected).filter((name) => name.includes('.nii'));

test('FUNC-55 · a file larger than any map file can be is refused before it is read', async () => {
  // The 352 bytes before the earliest data, 16 MiB for extensions and MAX_VALUES float64 values.
  assert.equal(MAX_FILE_BYTES, 352 + 16 * 2 ** 20 + 8 * MAX_VALUES);
  const huge = new File([], 'bold.nii');
  Object.defineProperty(huge, 'size', { value: MAX_FILE_BYTES + 1 });
  const read = vi.spyOn(huge, 'arrayBuffer');
  await assert.rejects(
    readMapFile(huge),
    /This file is 553\u202f648\u202f481 bytes, over the limit of 553\u202f648\u202f480\./,
  );
  assert.equal(read.mock.calls.length, 0);
  for (const name of FIXTURE_NAMES) {
    const bytes = fixture(name);
    assert.deepEqual(
      new Uint8Array(await readMapFile(new File([bytes], name))),
      new Uint8Array(bytes),
    );
  }
});

test('FUNC-56 · a .nii.gz reads as the .nii inside it, however its inflated bytes arrive', async () => {
  const files = FIXTURE_NAMES.filter((name) => name.endsWith('.nii')).map((name) => fixture(name));
  for (const nii of [...files, series(3, 2 | 8, 2)]) {
    const image = await readNifti(nii);
    assert.deepEqual(await readNifti(gzip(nii)), image);
    // Chunks that end inside the header, at its end and past it.
    for (const size of [1, 100, 348, 349]) {
      inflatedIn(size);
      assert.deepEqual(await readNifti(gzip(nii)), image);
      vi.unstubAllGlobals();
    }
  }
});

test('FUNC-56 · a gzip that inflates past its header’s length is refused, having inflated little of it', async () => {
  // float32-sform.nii states 448 bytes; a byte more, or 64 MiB of zeros (64 KB compressed), follows.
  const file = new Uint8Array(fixture('float32-sform.nii'));
  const past = (extra: number) => {
    const bytes = new Uint8Array(file.length + extra);
    bytes.set(file);
    return gzip(bytes.buffer);
  };
  await assert.rejects(readNifti(past(1)), /runs past the 448 bytes its header describes/);
  const bomb = past(64 * 2 ** 20);
  assert.ok(bomb.byteLength < 2 ** 17);
  const pulled = inflatedIn(2 ** 14);
  await assert.rejects(readNifti(bomb), /runs past the 448 bytes its header describes/);
  assert.ok(pulled.bytes < 2 ** 20, `${pulled.bytes} bytes inflated`);
});

test('FUNC-56 · a gzip is refused for its header before the rest is inflated', async () => {
  const zeros = new Uint8Array(64 * 2 ** 20);
  // 64 MiB of zeros under a header.
  const under = (header: ArrayBuffer) => {
    zeros.set(new Uint8Array(header));
    return gzip(zeros.buffer);
  };
  let pulled = inflatedIn(2 ** 14);
  const magic = fixture('float32-sform.nii', (view) => view.setUint8(345, 0x2d));
  await assert.rejects(readNifti(under(magic)), /no NIfTI magic/);
  assert.ok(pulled.bytes < 2 ** 20, `${pulled.bytes} bytes inflated`);
  // A data offset past every map's size: refused uncompressed too, where it would read as truncated.
  const offset = fixture('float32-sform.nii', (view) => view.setFloat32(108, 2 ** 30, true));
  const declared =
    /header describes 1\u202f073\u202f741\u202f920 bytes, over the limit of 553\u202f648\u202f480/;
  await assert.rejects(readNifti(offset), declared);
  pulled = inflatedIn(2 ** 14);
  await assert.rejects(readNifti(under(offset)), declared);
  assert.ok(pulled.bytes < 2 ** 20, `${pulled.bytes} bytes inflated`);
});
