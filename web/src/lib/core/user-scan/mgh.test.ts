import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test } from 'vitest';
import { readRepoJson, repoRoot } from '../../../../test/repo.ts';
import { MapFileError } from '../user-map/map-file-error.ts';
import { MAX_VOXELS, readNifti } from '../user-map/nifti.ts';
import { isMgh, mghGrid, mghToNifti } from './mgh.ts';
import { ScanError } from './scan-error.ts';

interface Case {
  name: string;
  /** The .mgh or .mgz, in base64. */
  file: string;
  /** Whether its header states the grid (goodRASFlag). */
  placed: boolean;
  shape: number[];
  affine: number[][];
  /** x fastest. */
  values: number[];
}

interface Written {
  /** A volume of the repository, by path from its root. */
  path: string;
  dtype: 'uint8' | 'int32';
  shape: number[];
  affine: number[][];
  /** Of the values, little-endian with x fastest. */
  sha256: string;
  /** What the file holds after its values: FreeSurfer's scan parameters and tags. */
  footer_bytes: number;
}

/**
 * Small MGH volumes with the shape, grid and values nibabel reads from each, and what nibabel reads
 * from volumes FreeSurfer wrote, from make-mgh.py.
 */
const { cases, freesurfer } = readRepoJson<{
  nibabel: string;
  cases: Case[];
  freesurfer: Written[];
}>('web/test/fixtures/user-scan/mgh.json');

const bytes = (file: string): Uint8Array<ArrayBuffer> => {
  const read = Buffer.from(file, 'base64');
  return new Uint8Array(read.buffer.slice(read.byteOffset, read.byteOffset + read.byteLength));
};

const named = (name: string) => cases.find((one) => one.name === name)!;

/** The uncompressed int32 volume, patched through a DataView (MGH is big-endian). */
function patched(patch: (view: DataView) => void): Uint8Array<ArrayBuffer> {
  const file = bytes(named('int32').file);
  patch(new DataView(file.buffer));
  return file;
}

const gzip = (file: Uint8Array): ArrayBuffer => {
  const packed = gzipSync(file);
  return packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength);
};

/** Within half a float32 step of nibabel's float64, which is all a Float32Array can hold. */
const F32 = 2 ** -24;

const refusedAs = (code: string) => (error: unknown) =>
  (error instanceof ScanError || error instanceof MapFileError) && error.code === code;

test('the files FreeSurfer names as MGH volumes are told by their names', () => {
  for (const name of ['orig.mgz', 'T1.MGZ', 'sub-01/mri/brain.mgh', 'nu.mgh.gz']) {
    assert.ok(isMgh(name), name);
  }
  for (const name of ['T1w.nii', 'T1w.nii.gz', 'mgz', 'scan.mgz.nii', 'scan.gz']) {
    assert.ok(!isMgh(name), name);
  }
});

for (const wanted of cases.filter((one) => one.placed)) {
  test(`an MGH volume reads as nibabel reads it: ${wanted.name}`, async () => {
    const image = await readNifti(await mghToNifti(bytes(wanted.file).buffer));
    assert.deepEqual(image.shape, wanted.shape);
    image.voxelToWorld.flat().forEach((value, i) => {
      const target = wanted.affine.flat()[i]!;
      assert.ok(
        // Each offset is a sum of four terms, rounded once more to the float32 a NIfTI holds.
        Math.abs(value - target) <= 4 * F32 * Math.max(1, Math.abs(target)),
        `affine ${i}: ${value} ≠ ${target}`,
      );
    });
    assert.equal(image.volumes.length, 1);
    const data = image.volumes[0]!;
    assert.equal(data.length, wanted.values.length);
    wanted.values.forEach((target, i) => {
      assert.ok(Math.abs(data[i]! - target) <= F32 * Math.abs(target), `voxel ${i}`);
    });
  });
}

/** NIfTI-1's code for each type FreeSurfer wrote these volumes in, and its bytes per voxel. */
const STORED = { uint8: [2, 1], int32: [8, 4] } as const;

for (const wanted of freesurfer) {
  test(`a volume FreeSurfer wrote reads as nibabel reads it: ${wanted.path}`, async () => {
    const file = readFileSync(resolve(repoRoot, wanted.path));
    const nifti = await mghToNifti(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    );
    const [datatype, size] = STORED[wanted.dtype];
    const voxels = wanted.shape.reduce((count, side) => count * side, 1);
    // The scan parameters and tags after the values are read past and left out.
    assert.ok(wanted.footer_bytes > 1000);
    assert.equal(nifti.byteLength, 352 + voxels * size);
    assert.equal(new DataView(nifti).getInt16(70, true), datatype);
    assert.equal(
      createHash('sha256').update(new Uint8Array(nifti, 352)).digest('hex'),
      wanted.sha256,
    );

    const image = await readNifti(nifti);
    assert.deepEqual(image.shape, wanted.shape);
    image.voxelToWorld.flat().forEach((value, i) => {
      const target = wanted.affine.flat()[i]!;
      assert.ok(
        Math.abs(value - target) <= 4 * F32 * Math.max(1, Math.abs(target)),
        `affine ${i}: ${value} ≠ ${target}`,
      );
    });
  });
}

test('the NIfTI made of an MGH volume holds its values in their own type, with an sform alone', async () => {
  for (const [name, datatype, bitpix] of [
    ['uint8, gzipped', 2, 8],
    ['int16, tilted, gzipped', 4, 16],
    ['int32', 8, 32],
    ['float32, tilted', 16, 32],
    ['uint16', 512, 16],
  ] as const) {
    const wanted = named(name);
    const nifti = await mghToNifti(bytes(wanted.file).buffer);
    const header = new DataView(nifti);
    const voxels = wanted.values.length;
    assert.equal(nifti.byteLength, 352 + (voxels * bitpix) / 8, name);
    assert.equal(header.getInt16(70, true), datatype, name);
    assert.equal(header.getInt16(72, true), bitpix, name);
    assert.equal(header.getInt16(252, true), 0, `${name}: qform_code`);
    assert.equal(header.getInt16(254, true), 1, `${name}: sform_code`);
  }
});

test('a volume whose header states no grid is refused, not placed on an assumed one', async () => {
  const unplaced = cases.filter((one) => !one.placed);
  assert.equal(unplaced.length, 1);
  await assert.rejects(mghToNifti(bytes(unplaced[0]!.file).buffer), refusedAs('mghGrid'));
  await assert.rejects(mghGrid(bytes(unplaced[0]!.file).buffer), refusedAs('mghGrid'));
  // FreeSurfer reads a flag of −1 as no grid too; nibabel reads the stored one.
  await assert.rejects(
    mghToNifti(patched((view) => view.setInt16(28, -1)).buffer),
    refusedAs('mghGrid'),
  );
});

test('a header grid with no voxel size, no turn or no centre is refused as no grid', async () => {
  const spoiled: [string, (view: DataView) => void][] = [
    ['a zero voxel size', (view) => view.setFloat32(34, 0)],
    ['a NaN voxel size', (view) => view.setFloat32(30, NaN)],
    ['an all-zero direction', (view) => [42, 46, 50].forEach((at) => view.setFloat32(at, 0))],
    ['an infinite c_r', (view) => view.setFloat32(78, Infinity)],
  ];
  for (const [name, spoil] of spoiled) {
    await assert.rejects(mghToNifti(patched(spoil).buffer), refusedAs('mghGrid'), name);
    await assert.rejects(mghGrid(patched(spoil).buffer), refusedAs('mghGrid'), name);
  }
});

test('a volume’s header alone gives the grid nibabel reads, a .mgz inflated only that far', async () => {
  const volumes = [
    ...cases
      .filter((one) => one.placed)
      .map(({ file, shape, affine }) => ({ buffer: bytes(file).buffer, shape, affine })),
    ...freesurfer.map(({ path, shape, affine }) => {
      const file = readFileSync(resolve(repoRoot, path));
      return {
        buffer: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
        shape,
        affine,
      };
    }),
  ];
  for (const { buffer, shape, affine } of volumes) {
    const grid = await mghGrid(buffer);
    assert.deepEqual(grid.shape, shape);
    grid.voxelToWorld.flat().forEach((value, i) => {
      const target = affine.flat()[i]!;
      assert.ok(
        Math.abs(value - target) <= 4 * F32 * Math.max(1, Math.abs(target)),
        `affine ${i}: ${value} ≠ ${target}`,
      );
    });
  }
  // A gzipped header cut short is refused as one.
  const header = gzip(bytes(named('int32').file).slice(0, 200));
  await assert.rejects(mghGrid(header), refusedAs('mgh'));
});

test('a file that is not an MGH volume is refused, gzipped or not', async () => {
  const text = new TextEncoder().encode('not a volume '.repeat(40));
  await assert.rejects(mghToNifti(text.buffer), refusedAs('mgh'));
  await assert.rejects(mghToNifti(gzip(text)), refusedAs('mgh'));
  // A header cut short, and one of another version.
  await assert.rejects(
    mghToNifti(bytes(named('int32').file).buffer.slice(0, 200)),
    refusedAs('mgh'),
  );
  await assert.rejects(mghToNifti(patched((view) => view.setInt32(0, 2)).buffer), refusedAs('mgh'));
});

test('a series of frames, an empty axis and a type the scan is not read from are refused', async () => {
  await assert.rejects(
    mghToNifti(patched((view) => view.setInt32(16, 3)).buffer),
    refusedAs('series'),
  );
  await assert.rejects(
    mghToNifti(patched((view) => view.setInt32(8, 0)).buffer),
    /dimensions 3 × 0 × 5 × 1 include an empty axis/,
  );
  // Three of FreeSurfer's other types, and a code that is no type.
  for (const type of [2, 5, 6, 99]) {
    await assert.rejects(
      mghToNifti(patched((view) => view.setInt32(20, type)).buffer),
      refusedAs('mghType'),
    );
  }
});

test('a volume over the voxel limit is refused by its header, before its values are inflated', async () => {
  const side = Math.ceil(Math.cbrt(MAX_VOXELS)) + 1;
  const header = patched((view) => [4, 8, 12].forEach((at) => view.setInt32(at, side))).slice(
    0,
    284,
  );
  await assert.rejects(mghToNifti(header.buffer), refusedAs('tooLarge'));
  // Gzipped, with megabytes of zeros after the header.
  const padded = new Uint8Array(8 * 2 ** 20);
  padded.set(header);
  await assert.rejects(mghToNifti(gzip(padded)), refusedAs('tooLarge'));
});

test('a surface’s values, one per vertex along an axis a NIfTI-1 dim cannot hold, are refused', async () => {
  // 131,075 would be written as 3, 163,842 (fsaverage's vertices) as −32,766.
  for (const vertices of [131_075, 163_842]) {
    const header = patched((view) => {
      view.setInt32(4, vertices);
      view.setInt32(8, 1);
      view.setInt32(12, 1);
    }).slice(0, 284);
    await assert.rejects(mghToNifti(header.buffer), refusedAs('mgh'));
  }
});

test('a volume that ends before its values do is refused as truncated', async () => {
  const whole = bytes(named('int32').file);
  const needed = 284 + 60 * 4;
  await assert.rejects(
    mghToNifti(whole.slice(0, needed - 1).buffer),
    new RegExp(`needs ${needed} bytes but the file has ${needed - 1}`),
  );
  await assert.rejects(mghToNifti(gzip(whole.slice(0, needed - 1))), refusedAs('truncated'));
});

test('a damaged .mgz is refused, also where the damage follows the values', async () => {
  const packed = bytes(named('int16, tilted, gzipped').file);
  await assert.rejects(mghToNifti(packed.slice(0, packed.length - 6).buffer), refusedAs('mghGzip'));
  // The gzip trailer's checksum, which is read only at the stream's end.
  const flipped = packed.slice();
  flipped[flipped.length - 8]! ^= 0xff;
  await assert.rejects(mghToNifti(flipped.buffer), refusedAs('mghGzip'));
});

test('what follows the values is not kept, and a .mgz that runs on past any footer is refused', async () => {
  const whole = bytes(named('int32').file);
  const values = 284 + 60 * 4;
  const long = new Uint8Array(values + 2 ** 20);
  long.set(whole.subarray(0, values));
  long.fill(7, values);
  const nifti = await mghToNifti(gzip(long));
  assert.equal(nifti.byteLength, 352 + 60 * 4);
  assert.deepEqual(nifti, await mghToNifti(whole.buffer));

  const endless = new Uint8Array(values + 17 * 2 ** 20);
  endless.set(whole.subarray(0, values));
  await assert.rejects(mghToNifti(gzip(endless)), refusedAs('inflated'));
});
