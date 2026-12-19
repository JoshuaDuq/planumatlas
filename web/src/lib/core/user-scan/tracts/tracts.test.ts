import { describe, expect, it } from 'vitest';
import { readTrk as decodePublished } from '../../../engine/diffusion/tract-decode.ts';
import { ScanError } from '../scan-failure.ts';
import { distanceTo } from './edt.ts';
import { fitRigid, rigid } from './fit.ts';
import { tractFolder } from './folder.ts';
import { invertRigid, moved, multiply, shareIn, trimmed, type Lines } from './lines.ts';
import { readTck } from './tck.ts';
import { readTrk, writeTrk } from './trk.ts';

const lines = (...each: number[][][]): Lines => ({
  points: Float32Array.from(each.flat(2)),
  offsets: Uint32Array.from(
    each.reduce((ends, line) => [...ends, ends.at(-1)! + line.length], [0]),
  ),
});
const close = (a: ArrayLike<number>, b: ArrayLike<number>, digits = 4) => {
  expect(a.length).toBe(b.length);
  Array.from(a).forEach((value, index) => expect(value).toBeCloseTo(b[index]!, digits));
};

describe('readTck', () => {
  const tck = (datatype: string, little: boolean, triplets: number[][], pad = 0) => {
    const head = (offset: number) =>
      `mrtrix tracks\ncount: 2\ndatatype: ${datatype}\nfile: . ${offset}\nEND\n`;
    const offset = head(100).length + pad;
    const bytes = new Uint8Array(offset + triplets.length * 12);
    bytes.set(new TextEncoder().encode(head(offset)));
    const view = new DataView(bytes.buffer, offset);
    triplets.flat().forEach((value, index) => view.setFloat32(index * 4, value, little));
    return bytes.buffer;
  };
  const NAN = [NaN, NaN, NaN];
  const END = [Infinity, Infinity, Infinity];
  const body = [
    [1, 2, 3],
    [4, 5, 6],
    NAN,
    [7, 8, 9],
    [10, 11, 12],
    [13, 14, 15],
    NAN,
    END,
    [99, 99, 99],
  ];

  it('splits streamlines at NaN triplets and stops at the infinite one, in either byte order', () => {
    for (const [datatype, little] of [
      ['Float32LE', true],
      ['Float32BE', false],
    ] as const) {
      const read = readTck(tck(datatype, little, body, 7));
      expect(Array.from(read.offsets)).toEqual([0, 2, 5]);
      expect(Array.from(read.points)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    }
  });

  it('refuses a file that is not a .tck, or stores another type', () => {
    expect(() => readTck(new TextEncoder().encode('TRACK').buffer as ArrayBuffer)).toThrow(
      ScanError,
    );
    expect(() => readTck(tck('Float64LE', true, body))).toThrow(ScanError);
  });

  it('refuses data past the end of the file, and a point that is not a number in y or z', () => {
    const bytes = new Uint8Array(tck('Float32LE', true, body));
    const cut = bytes.slice(0, new TextDecoder().decode(bytes).indexOf('END') + 4).buffer;
    expect(() => readTck(cut)).toThrow(ScanError);
    for (const point of [
      [1, NaN, 3],
      [1, 2, -Infinity],
    ])
      expect(() => readTck(tck('Float32LE', true, [[0, 0, 0], point, END]))).toThrow(ScanError);
  });
});

/** A TRK header as nibabel writes one: dimensions, voxel sizes, `voxel_order`, `vox_to_ras`. */
function trkFile(order: string, matrix: number[], body: Uint8Array): ArrayBuffer {
  const bytes = new Uint8Array(1000 + body.length);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('TRACK'));
  [145, 174, 145].forEach((size, axis) => view.setInt16(6 + axis * 2, size, true));
  [0, 1, 2].forEach((axis) => view.setFloat32(12 + axis * 4, 1.25, true));
  matrix.forEach((value, index) => view.setFloat32(440 + index * 4, value, true));
  bytes.set(new TextEncoder().encode(order), 948);
  view.setInt32(992, 2, true);
  view.setInt32(996, 1000, true);
  bytes.set(body, 1000);
  return bytes.buffer;
}

describe('readTrk', () => {
  // nibabel 5 wrote this body for the two streamlines below, under `voxel_order` RAS and an LAS matrix,
  // as TractSeg 2.10 writes its TOM trackings; nibabel reads the same streamlines back.
  const body = Uint8Array.from(
    atob(
      'AwAAAABAyUIAQNVCAEDNQgBAzEIAQNdCAEDPQgBAz0IAQNhCAEDTQgIAAAAAgEpCAKADQwBAkUIAgEZCAKAEQwBAk0I=',
    ),
    (char) => char.charCodeAt(0),
  );
  const las = [-1.25, 0, 0, 90, 0, 1.25, 0, -126, 0, 0, 1.25, -72, 0, 0, 0, 1];
  const written = [10, -20, 30, 11.5, -19, 31, 13, -18.5, 33, -40, 5, 0, -41, 6, 1];

  it('turns the stated voxel order to the matrix’s, as nibabel does', () => {
    const read = readTrk(trkFile('RAS', las, body));
    expect(Array.from(read.offsets)).toEqual([0, 3, 5]);
    close(read.points, written);
  });

  it('reads the same bytes mirrored when the stated order is the matrix’s own', () => {
    const read = readTrk(trkFile('LAS', las, body));
    // Voxel 0 to 144 along x: the mirror image about the grid's centre, x = 90 − 1.25 × 72 = 0.
    close(
      read.points,
      written.map((value, index) => (index % 3 ? value : -value)),
    );
  });

  it('takes an empty voxel order as LPS, as nibabel does', () => {
    const read = readTrk(trkFile('', las, body));
    // What nibabel 5.5.0 reads from these bytes, with a warning.
    close(
      read.points,
      [-10, -15.75, 30, -11.5, -16.75, 31, -13, -17.25, 33, 40, -40.75, 0, 41, -41.75, 1],
    );
  });

  it('skips the scalars after each point and the properties after each streamline', () => {
    const plain = new Float32Array(body.buffer.slice(4, 40));
    // Three points with one scalar each, then two properties.
    const values = [0, 1, 2].flatMap((point) => [...plain.subarray(point * 3, point * 3 + 3), 9]);
    const withExtras = new Uint8Array(4 + (values.length + 2) * 4);
    new DataView(withExtras.buffer).setInt32(0, 3, true);
    new Float32Array(withExtras.buffer, 4).set([...values, 7, 7]);
    const file = trkFile('RAS', las, withExtras);
    new DataView(file).setInt16(36, 1, true);
    new DataView(file).setInt16(238, 2, true);
    const read = readTrk(file);
    expect(Array.from(read.offsets)).toEqual([0, 3]);
    close(read.points, written.slice(0, 9));
  });

  it('refuses another format, another version and a body cut short', () => {
    expect(() => readTrk(new ArrayBuffer(1000))).toThrow('Not a TRK file.');
    const old = trkFile('RAS', las, body);
    new DataView(old).setInt32(992, 1, true);
    expect(() => readTrk(old)).toThrow('version 2');
    expect(() => readTrk(trkFile('RAS', las, body.subarray(0, body.length - 4)))).toThrow(
      'ends inside a streamline',
    );
    expect(() => readTrk(trkFile('RAX', las, body))).toThrow('48 orientations');
    // A matrix with an all-zero column would flatten every streamline onto a plane.
    expect(() => readTrk(trkFile('RAS', las.with(0, 0), body))).toThrow('48 orientations');
  });

  it('reads a lowercase voxel order, as nibabel does', () => {
    close(readTrk(trkFile('ras', las, body)).points, written);
  });

  it('refuses a point that is not a finite position, or a matrix that makes none', () => {
    for (const value of [NaN, Infinity]) {
      const spoiled = body.slice();
      // The second point's y.
      new DataView(spoiled.buffer).setFloat32(4 + 16, value, true);
      expect(() => readTrk(trkFile('RAS', las, spoiled))).toThrow('not a finite position');
    }
    const unplaced = las.with(3, NaN);
    expect(() => readTrk(trkFile('RAS', unplaced, body))).toThrow('not a finite position');
  });
});

describe('writeTrk', () => {
  it('writes points that this reader and the published files’ decoder both read back', () => {
    // A conformed LIA grid, as the scan's labels lie on.
    const voxelToRas = [-1, 0, 0, 125.25, 0, 0, 1, -118.5, 0, -1, 0, 129.75, 0, 0, 0, 1];
    const given = lines(
      [
        [3.5, -40.25, 12],
        [4, -41, 13.5],
      ],
      [
        [-60, 20, 5],
        [-61, 21, 6],
        [-62, 22.5, 7],
      ],
    );
    const file = writeTrk(given, { shape: [256, 256, 256], voxelToRas });
    expect(new TextDecoder().decode(new Uint8Array(file, 948, 3))).toBe('LIA');
    const read = readTrk(file);
    expect(Array.from(read.offsets)).toEqual([0, 2, 5]);
    close(read.points, given.points);
    const published = decodePublished(file);
    expect(Array.from(published.offsetPt0)).toEqual([0, 2, 5]);
    close(published.pts, given.points);
  });
});

describe('distanceTo', () => {
  it('is the exact distance to the nearest mask voxel, capped', () => {
    const shape = [7, 6, 5] as const;
    const mask = new Uint8Array(7 * 6 * 5);
    const held = [
      [1, 1, 1],
      [5, 4, 3],
      [6, 0, 4],
    ];
    for (const [i, j, k] of held) mask[i! + 7 * (j! + 6 * k!)] = 1;
    const distance = distanceTo(mask, shape, 4);
    for (let k = 0; k < 5; k++)
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 7; i++) {
          const nearest = Math.min(...held.map(([a, b, c]) => Math.hypot(i - a!, j - b!, k - c!)));
          expect(distance[i + 7 * (j + 6 * k)]).toBeCloseTo(Math.min(4, nearest), 5);
        }
  });
});

describe('fitRigid', () => {
  it('recovers a known rotation and translation of an asymmetric shape', () => {
    const shape = [48, 48, 48] as const;
    const mask = new Uint8Array(48 ** 3);
    const centres: number[] = [];
    // Three bars of unequal length along the three axes: no rotation maps the shape onto itself.
    const bar = (from: number[], axis: number, length: number) => {
      for (let step = 0; step < length; step++)
        for (let a = 0; a < 3; a++)
          for (let b = 0; b < 3; b++) {
            const voxel = [...from];
            voxel[axis]! += step;
            voxel[(axis + 1) % 3]! += a;
            voxel[(axis + 2) % 3]! += b;
            mask[voxel[0]! + 48 * (voxel[1]! + 48 * voxel[2]!)] = 1;
            centres.push(...voxel);
          }
    };
    bar([12, 14, 16], 0, 26);
    bar([12, 14, 16], 1, 18);
    bar([12, 14, 16], 2, 10);
    // The grid's millimetres are its voxels moved by (−20, −25, −30).
    const toVoxel = [1, 0, 0, 20, 0, 1, 0, 25, 0, 0, 1, 30, 0, 0, 0, 1];
    const inGrid = moved(Float32Array.from(centres), invertRigid(toVoxel));
    const centre = [0, 1, 2].map(
      (axis) =>
        inGrid.reduce((sum, value, at) => sum + (at % 3 === axis ? value : 0), 0) /
        (inGrid.length / 3),
    );
    // The points as a folder holds them: in another frame, 12° about x, 5° about z and millimetres away.
    const placed = rigid([12, -4, 5, 6, -9, 4], [0, 0, 0]);
    const points = moved(inGrid, invertRigid(placed));
    const fit = fitRigid(points, distanceTo(mask, shape, 10), { shape, toVoxel }, centre, 10);
    expect(fit.cost).toBeLessThan(0.05);
    const back = moved(points, fit.matrix);
    for (let at = 0; at < back.length; at++)
      expect(Math.abs(back[at]! - inGrid[at]!)).toBeLessThan(0.2);
    expect(fit.starts).toHaveLength(5);
    expect(fit.rise).toBeGreaterThan(0);

    // The middle of the long bar's axis alone fits inside the bars with room to spare.
    const rod = new Float32Array(7 * 3);
    for (let step = 0; step < 7; step++)
      rod.set(points.subarray(((step + 9) * 9 + 4) * 3, ((step + 9) * 9 + 5) * 3), step * 3);
    const loose = fitRigid(rod, distanceTo(mask, shape, 10), { shape, toVoxel }, centre, 10);
    expect(loose.cost).toBe(0);
    expect(loose.rise).toBe(0);
  });
});

describe('trimmed', () => {
  // A 10³ grid of 1 mm voxels at the origin; the inside is the slab 3 ≤ x ≤ 6.
  const grid = {
    shape: [10, 10, 10] as const,
    toVoxel: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  };
  const inside = new Uint8Array(1000);
  for (let voxel = 0; voxel < 1000; voxel++)
    if (voxel % 10 >= 3 && voxel % 10 <= 6) inside[voxel] = 1;
  const along = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => [from + i, 5, 5]);

  it('cuts the ends that leave the inside and resamples what is left at the step', () => {
    const { lines: kept, dropped } = trimmed(lines(along(0, 9)), inside, grid, 0.5);
    expect(dropped).toBe(0);
    expect(Array.from(kept.offsets)).toEqual([0, 7]);
    close(
      kept.points.filter((_, at) => at % 3 === 0),
      [3, 3.5, 4, 4.5, 5, 5.5, 6],
    );
  });

  it('keeps a middle stretch outside, and drops a line with fewer than two points inside', () => {
    const detour = [
      [3, 5, 5],
      [3, 5, 12],
      [6, 5, 5],
    ];
    const { lines: kept, dropped } = trimmed(
      lines(detour, along(0, 3), [
        [20, 5, 5],
        [21, 5, 5],
      ]),
      inside,
      grid,
      100,
    );
    expect(dropped).toBe(2);
    // Resampled to its two ends: the detour's length is kept between them.
    close(kept.points, [3, 5, 5, 6, 5, 5]);
  });

  it('counts the share of points in a mask', () => {
    expect(shareIn(lines(along(0, 9)), inside, grid)).toBeCloseTo(0.4, 6);
  });
});

describe('tractFolder', () => {
  const file = (path: string) =>
    Object.assign(new File([], path.split('/').at(-1)!), { _webkitRelativePath: path });

  it('takes each tracking by its bundle, the .tck over the .trk, and every mask', () => {
    const tck = file('out/TOM_trackings/AF_left.tck');
    const found = tractFolder([
      file('out/TOM_trackings/AF_left.trk'),
      tck,
      file('out/TOM_trackings/CST_right.trk'),
      file('out/TOM_trackings/._CST_right.trk'),
      file('out/bundle_segmentations/AF_left.nii.gz'),
      file('out/bundle_segmentations/._AF_left.nii.gz'),
      file('out/TOM/AF_left.nii.gz'),
    ])!;
    expect([...found.tracks.keys()].sort()).toEqual(['AF_left', 'CST_right']);
    expect(found.tracks.get('AF_left')).toBe(tck);
    expect(found.masks.map(({ name }) => name)).toEqual(['AF_left.nii.gz']);
  });

  it('is null for files without a tracking', () => {
    expect(
      tractFolder([file('sub/mri/orig.mgz'), file('out/bundle_segmentations/AF_left.nii.gz')]),
    ).toBeNull();
  });

  it('refuses trackings or masks from two output folders, and a file given twice', () => {
    const ambiguous = expect.objectContaining({ code: 'tractAmbiguous' });
    const tck = file('A/TOM_trackings/AF_left.tck');
    const mask = file('A/bundle_segmentations/AF_left.nii.gz');
    expect(() => tractFolder([tck, mask, file('B/TOM_trackings/CST_right.trk')])).toThrow(
      ambiguous,
    );
    expect(() => tractFolder([tck, file('B/bundle_segmentations/CST_right.nii.gz')])).toThrow(
      ambiguous,
    );
    expect(() => tractFolder([tck, mask, tck])).toThrow(ambiguous);
  });
});

describe('rigid', () => {
  it('is orthonormal and turns about its centre', () => {
    const m = rigid([20, -35, 50, 0, 0, 0], [4, 5, 6]);
    close(multiply(m, invertRigid(m)), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 9);
    close(moved(Float32Array.of(4, 5, 6), m), [4, 5, 6]);
  });
});
