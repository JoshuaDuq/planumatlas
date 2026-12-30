import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Grid } from '../conform.ts';
import { readNifti } from '../../user-map/nifti.ts';
import {
  boxVoxels,
  CONFORMED,
  count,
  fillBox,
  maskOf,
  voxel,
  type Point,
} from './lesion-test-support.ts';
import { readMask } from './mask-file.ts';
import { byteNifti, savedOutline } from './save-outline.ts';

/** An oblique scan of 0.9 × 0.9 × 1.2 mm voxels, its slices sagittal and running leftward. */
const oblique: Grid = (() => {
  const [c, s] = [Math.cos(0.3), Math.sin(0.3)];
  const linear = [
    [0, 0, -1.2],
    [0.9 * c, 0.9 * s, 0],
    [-0.9 * s, 0.9 * c, 0],
  ];
  const dims: Grid['dims'] = [90, 80, 50];
  const middle = [-20, 10, 15];
  return {
    dims,
    voxelToWorld: linear.map((row, r) => [
      ...row,
      middle[r]! - row.reduce((sum, value, axis) => sum + (value * dims[axis]!) / 2, 0),
    ]),
  };
})();

describe('byteNifti', () => {
  it('is read back as the volume it was given, on its grid', async () => {
    const grid: Grid = { dims: [4, 3, 2], voxelToWorld: oblique.voxelToWorld };
    const bytes = Uint8Array.from({ length: 24 }, (_, v) => 10 * v);
    const image = await readNifti(byteNifti(bytes, grid).buffer, 'millimetres');
    expect(image.shape).toEqual([4, 3, 2]);
    expect([...image.volumes[0]!]).toEqual([...bytes]);
    grid.voxelToWorld.forEach((row, r) =>
      row.forEach((value, c) => expect(image.voxelToWorld[r]![c]).toBeCloseTo(value, 4)),
    );
  });
});

describe('savedOutline', () => {
  const save = (outline: Uint8Array, scan: Grid) =>
    savedOutline(outline, { voxelToWorld: CONFORMED, scan });
  const reread = async (file: Uint8Array) =>
    (await readMask(file.slice().buffer, 'lesion.nii.gz', {
      voxelToWorld: CONFORMED,
    })) as Uint8Array;

  it('is a mask of 0 and 1 on the scan’s own grid, marked as labels', async () => {
    // A right–anterior–superior scan of 1 mm: x = a − 60, y = b − 50, z = c − 40.
    const scan: Grid = {
      dims: [120, 110, 100],
      voxelToWorld: [
        [1, 0, 0, -60],
        [0, 1, 0, -50],
        [0, 0, 1, -40],
      ],
    };
    // x from −29 to −19, y from −12 to 8 and z from 23 to 33.
    const file = gunzipSync(await save(maskOf([150, 100, 120], [160, 110, 140]), scan));
    const header = new DataView(file.buffer, file.byteOffset);
    // intent_code: NIFTI_INTENT_LABEL.
    expect(header.getInt16(68, true)).toBe(1002);
    const image = await readNifti(new Uint8Array(file).buffer, 'millimetres');
    expect(image.shape).toEqual(scan.dims);
    const expected = new Uint8Array(120 * 110 * 100);
    for (const [a, b, c] of boxVoxels([31, 38, 63], [41, 58, 73]))
      expected[a + 120 * (b + 110 * c)] = 1;
    expect(Buffer.compare(Uint8Array.from(image.volumes[0]!), expected)).toBe(0);
    // Every value is 0 or 1.
    expect(image.volumes[0]!.every((value) => value === 0 || value === 1)).toBe(true);
  });

  it('is read back as the same outline from a scan of 1 mm in another axis order', async () => {
    // Sagittal slices running rightward, rows downward and columns backward.
    const scan: Grid = {
      dims: [100, 110, 120],
      voxelToWorld: [
        [0, 0, 1, -60],
        [0, -1, 0, 60],
        [-1, 0, 0, 60],
      ],
    };
    const outline = maskOf([150, 100, 120], [160, 110, 140]);
    fillBox(outline, [161, 104, 125], [168, 105, 126]);
    expect(Buffer.compare(await reread(await save(outline, scan)), outline)).toBe(0);
  });

  it('is read back as the same outline from an oblique scan, to its voxels’ size', async () => {
    const centre: Point = [150, 118, 140];
    const outline = new Uint8Array(256 ** 3);
    const around = () =>
      boxVoxels(centre.map((x) => x - 19) as Point, centre.map((x) => x + 19) as Point);
    const mm = (at: Point) => Math.hypot(...at.map((x, axis) => x - centre[axis]!));
    for (const at of around()) if (mm(at) <= 14) outline[voxel(...at)] = 1;
    const file = await save(outline, oblique);
    const image = await readNifti(file.slice().buffer, 'millimetres');
    expect(image.shape).toEqual(oblique.dims);
    const back = await reread(file);
    // Each reading looks no further than a voxel's diagonal: 1.75 mm of the scan's, 1.73 of the grid's.
    for (const at of around())
      if (Math.abs(mm(at) - 14) > 3.5) expect(back[voxel(...at)], at.join()).toBe(+(mm(at) < 14));
    expect(count(back) / count(outline)).toBeCloseTo(1, 1);
  });
});
