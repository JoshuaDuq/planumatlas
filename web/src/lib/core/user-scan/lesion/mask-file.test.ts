import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import type { Dims } from '../mesh.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from '../mgh.ts';
import {
  boxVoxels,
  BRAIN,
  CONFORMED,
  count,
  fillBox,
  maskOf,
  N,
  pairedBrain,
  voxel,
  type Point,
} from './lesion-test-support.ts';
import { maskProblem, readMask } from './mask-file.ts';

/** A mask file's voxels: its shape, its voxels to scanner RAS, and the value at each. */
interface MaskFile {
  dims: Dims;
  voxelToWorld: number[][];
  value: (a: number, b: number, c: number) => number;
}

const valuesOf = ({ dims, value }: MaskFile) => {
  const values = new Float32Array(dims[0] * dims[1] * dims[2]);
  let at = 0;
  for (let c = 0; c < dims[2]; c++)
    for (let b = 0; b < dims[1]; b++)
      for (let a = 0; a < dims[0]; a++) values[at++] = value(a, b, c);
  return values;
};

const sizesOf = ({ voxelToWorld }: MaskFile) =>
  [0, 1, 2].map((axis) => Math.hypot(...voxelToWorld.map((row) => row[axis]!)));

/** The mask as float32 NIfTI-1, its header changed by `patch`. */
function nifti(file: MaskFile, patch: (header: DataView) => void = () => {}): ArrayBuffer {
  const values = valuesOf(file);
  const out = new Uint8Array(NIFTI_HEADER_BYTES + values.byteLength);
  writeNiftiHeader(out, file.dims, sizesOf(file), { nifti: 16, bytes: 4 }, file.voxelToWorld);
  new Float32Array(out.buffer, NIFTI_HEADER_BYTES).set(values);
  patch(new DataView(out.buffer));
  return out.buffer;
}

/** The mask as FreeSurfer writes it: a gzipped big-endian MGH volume of bytes, placed by its centre. */
function mgz(file: MaskFile): ArrayBuffer {
  const { dims, voxelToWorld } = file;
  const out = new Uint8Array(284 + dims[0] * dims[1] * dims[2]);
  const header = new DataView(out.buffer);
  [1, ...dims, 1, 0, 0].forEach((value, n) => header.setInt32(4 * n, value));
  header.setInt16(28, 1);
  const sizes = sizesOf(file);
  const centre = voxelToWorld.map((row) =>
    row.reduce((sum, value, axis) => sum + value * (axis < 3 ? dims[axis]! / 2 : 1), 0),
  );
  const cosines = [0, 1, 2].flatMap((axis) => voxelToWorld.map((row) => row[axis]! / sizes[axis]!));
  [...sizes, ...cosines, ...centre].forEach((value, n) => header.setFloat32(30 + 4 * n, value));
  out.set(valuesOf(file), 284);
  const packed = gzipSync(out);
  return packed.buffer.slice(
    packed.byteOffset,
    packed.byteOffset + packed.byteLength,
  ) as ArrayBuffer;
}

const within = (value: number, low: number, high: number) => value >= low && value <= high;
const read = async (buffer: ArrayBuffer, name = 'lesion.nii.gz') =>
  readMask(buffer, name, { voxelToWorld: CONFORMED });

describe('readMask', () => {
  // Sagittal slices, as many T1s are stored: a runs down from z = 60, b runs back from y = 40 and c
  // rightward from x = −50, 1 mm each.
  const sagittal: MaskFile = {
    dims: [50, 40, 30],
    voxelToWorld: [
      [0, 0, 1, -50],
      [0, -1, 0, 40],
      [-1, 0, 0, 60],
    ],
    value: (a, b, c) => +(within(a, 10, 24) && within(b, 5, 9) && within(c, 20, 22)),
  };
  // There x runs from −30 to −28, y from 31 to 35 and z from 36 to 50, and the conformed grid reads
  // x at 131 − i, y at k − 132 and z at 133 − j.
  const placed: [Point, Point] = [
    [159, 83, 163],
    [161, 97, 167],
  ];

  it('places a mask by its header, whatever its axes’ order and directions', async () => {
    const mask = await read(nifti(sagittal));
    expect(Buffer.compare(mask as Uint8Array, maskOf(...placed))).toBe(0);
  });

  it('reads FreeSurfer’s .mgz at the same place', async () => {
    const mask = await read(mgz(sagittal), 'lesion.MGZ');
    expect(Buffer.compare(mask as Uint8Array, maskOf(...placed))).toBe(0);
  });

  it('counts a value over one half after the header’s scaling', async () => {
    // With a slope of 1/512, 257 is just over one half and 256 is one half.
    const beside = (...at: [number, number, number]) => +(at[2] === 26 && at[1] < 20);
    const mask = await read(
      nifti(
        { ...sagittal, value: (...at) => 257 * sagittal.value(...at) + 256 * beside(...at) },
        (header) => header.setFloat32(112, 1 / 512, true),
      ),
    );
    expect(Buffer.compare(mask as Uint8Array, maskOf(...placed))).toBe(0);
  });

  it('is one half between a voxel in the mask and one out of it, whatever value the mask holds', async () => {
    // Columns 5 to 9 at 200, 0.4 mm over: the scan's columns read 0.6, 1, 1, 1, 1 and 0.4 of a voxel
    // in the mask, at x from 5 to 10 mm. As 200s, the last would count too.
    const mask = await read(
      nifti({
        dims: [20, 10, 10],
        voxelToWorld: [
          [1, 0, 0, 0.4],
          [0, 1, 0, 0],
          [0, 0, 1, 0],
        ],
        value: (a) => 200 * +within(a, 5, 9),
      }),
    );
    const [lower, upper]: [Point, Point] = [
      [122, 124, 132],
      [126, 133, 141],
    ];
    expect(Buffer.compare(mask as Uint8Array, maskOf(lower, upper))).toBe(0);
  });

  it('reads an oblique mask of other voxel sizes as the same shape in scanner space', async () => {
    // Turned by 25° about the head's long axis and 15° about its left–right one, 0.8 × 0.8 × 1.5 mm.
    const [turn, tilt] = [(25 * Math.PI) / 180, (15 * Math.PI) / 180];
    const [c, s, u, v] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
    const sizes = [0.8, 0.8, 1.5];
    const turned = [
      [c, -s * u, s * v],
      [s, c * u, -c * v],
      [0, v, u],
    ].map((row) => row.map((value, axis) => value * sizes[axis]!));
    const dims: Dims = [60, 60, 32];
    const ball: Point = [20, -30, 10];
    const voxelToWorld = turned.map((row, r) => [
      ...row,
      // The ball's centre lies off the volume's middle.
      ball[r]! +
        [2, -3, 1.5][r]! -
        row.reduce((sum, value, axis) => sum + (value * dims[axis]!) / 2, 0),
    ]);
    const mask = (await read(
      nifti({
        dims,
        voxelToWorld,
        value: (...at) =>
          +(
            Math.hypot(
              ...voxelToWorld.map(
                (row, r) =>
                  row[0]! * at[0] + row[1]! * at[1] + row[2]! * at[2] + row[3]! - ball[r]!,
              ),
            ) <= 14
          ),
      }),
    )) as Uint8Array;
    const centre: Point = [131 - ball[0], 133 - ball[2], ball[1] + 132];
    // A conformed voxel is read between mask voxels no further from it than their diagonal, 1.88 mm.
    for (const at of boxVoxels(
      centre.map((x) => x - 18) as Point,
      centre.map((x) => x + 18) as Point,
    )) {
      const mm = Math.hypot(...at.map((x, axis) => x - centre[axis]!));
      if (Math.abs(mm - 14) > 1.88) expect(mask[voxel(...at)], at.join()).toBe(+(mm < 14));
    }
    // The ball's volume, 4/3 π r³.
    expect(count(mask) / ((4 / 3) * Math.PI * 14 ** 3)).toBeCloseTo(1, 1);
  });

  it('is unread where a qform coded above the sform puts a corner over 0.1 mm away', async () => {
    const file: MaskFile = {
      dims: [100, 10, 10],
      voxelToWorld: [
        [1, 0, 0, -50],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
      ],
      value: () => 1,
    };
    /** The mask with a qform beside its sform, coded 1: moved along x, and turned about z at voxel 0. */
    const placedAlso = (code: number, moved: number, turned = 0) =>
      read(
        nifti(file, (header) => {
          header.setInt16(252, code, true);
          header.setFloat32(264, Math.sin(turned / 2), true);
          header.setFloat32(268, -50 + moved, true);
        }),
      );
    expect(await placedAlso(2, 0.11)).toBe('unread');
    expect(count((await placedAlso(2, 0.09)) as Uint8Array)).toBe(100 * 10 * 10);
    // At the far corner, 99 mm away, 0.002 radians are 0.2 mm.
    expect(await placedAlso(2, 0, 0.002)).toBe('unread');
    // Coded no higher, the qform is not the one another program would take.
    expect(count((await placedAlso(1, 5)) as Uint8Array)).toBe(100 * 10 * 10);
  });

  it('is unread where the file holds no single volume Planum reads', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await read(new TextEncoder().encode('no mask'.repeat(80)).buffer)).toBe('unread');
    expect(await read(nifti(sagittal), 'lesion.mgz')).toBe('unread');
    // NIFTI_UNITS_MICRON.
    expect(await read(nifti(sagittal, (header) => header.setUint8(123, 3)))).toBe('unread');
    // Neither qform nor sform.
    expect(await read(nifti(sagittal, (header) => header.setInt16(254, 0, true)))).toBe('unread');
    expect(error).toHaveBeenCalledTimes(4);
    const series = nifti({ ...sagittal, dims: [50, 40, 60] }, (header) => {
      header.setInt16(40, 4, true);
      header.setInt16(46, 30, true);
      header.setInt16(48, 2, true);
    });
    expect(await read(series)).toBe('unread');
  });
});

describe('maskProblem', () => {
  const { codes, centres } = pairedBrain();
  const [LEFT_THALAMUS, LEFT_CAUDATE, LEFT_PUTAMEN] = [10, 11, 12];

  it('is empty without a voxel', () => {
    expect(maskProblem(new Uint8Array(N ** 3), codes)).toBe('empty');
  });

  it('is off the brain with less than half of its voxels in it', () => {
    // The brain ends at i = 195: ten columns in it, and ten or eleven out.
    expect(BRAIN[1][0]).toBe(195);
    expect(maskProblem(maskOf([186, 90, 90], [205, 95, 95]), codes)).toBeNull();
    expect(maskProblem(maskOf([186, 90, 90], [206, 95, 95]), codes)).toBe('off-brain');
  });

  it('counts a cavity the labels leave out as brain', () => {
    const cavity: [Point, Point] = [
      [184, 85, 85],
      [192, 99, 99],
    ];
    expect(maskProblem(maskOf(...cavity), fillBox(codes.slice(), ...cavity, 0))).toBeNull();
  });

  it('takes too much with over half of the labelled brain', () => {
    // 176 rows of brain, the pairs of structures between rows 107 and 167.
    const tall = fillBox(codes.slice(), [60, 0, 80], [195, 79, 175], 2);
    expect(maskProblem(maskOf([60, 8, 80], [195, 95, 175]), tall)).toBeNull();
    expect(maskProblem(maskOf([60, 8, 80], [195, 96, 175]), tall)).toBe('extent');
  });

  it('takes too much with the pairs that fix the plane between the hemispheres', () => {
    // Eight pairs, of which six fix it.
    const mask = new Uint8Array(N ** 3);
    for (const code of [LEFT_THALAMUS, LEFT_CAUDATE]) mask[voxel(...centres.get(code)!)] = 1;
    expect(maskProblem(mask, codes)).toBeNull();
    mask[voxel(...centres.get(LEFT_PUTAMEN)!)] = 1;
    expect(maskProblem(mask, codes)).toBe('extent');
  });
});
