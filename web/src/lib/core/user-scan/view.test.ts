import { describe, expect, it } from 'vitest';
import {
  VIEW_EDGES,
  VIEW_PLANES,
  VIEW_SIZE,
  brainCentre,
  labelPlanes,
  scanPlanes,
  surfaceOutlines,
  viewBuffers,
  voxelOn,
} from './view.ts';

const N = VIEW_SIZE;
const voxel = (i: number, j: number, k: number) => i + N * (j + N * k);
const pixel = (col: number, row: number) => col + N * row;

describe('scanPlanes', () => {
  // A 1 mm RAS volume whose voxel centres lie at their own indices, so its centre is at (32, 32, 32) mm.
  const shape: [number, number, number] = [64, 64, 64];
  const voxelToWorld = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  const mark = (x: number, y: number, z: number, value: number) => {
    const data = new Float32Array(64 ** 3);
    data[x + 64 * (y + 64 * z)] = value;
    return scanPlanes({ shape, voxelToWorld, volumes: [data] });
  };

  it('shows each plane through the volume’s centre, the way its edge letters say', () => {
    // Right of, in front of and above the centre by 10 mm, each in its own plane.
    const right = mark(42, 32, 32, 50);
    const lit = (plane: Uint8Array) => [...plane].flatMap((value, p) => (value ? [p] : []));
    // Coronal and axial are radiological: the patient's right is on the screen's left.
    expect(VIEW_EDGES.coronal[3]).toBe('R');
    expect(lit(right.coronal)).toEqual([pixel(118, 128)]);
    expect(lit(right.axial)).toEqual([pixel(118, 127)]);
    // The sagittal plane is the mid-plane, which this voxel is not on.
    expect(lit(right.sagittal)).toEqual([]);

    const front = mark(32, 42, 32, 50);
    // Anterior is at the sagittal plane's left edge and the axial plane's top.
    expect([VIEW_EDGES.sagittal[3], VIEW_EDGES.axial[0]]).toEqual(['A', 'A']);
    expect(lit(front.sagittal)).toEqual([pixel(117, 128)]);
    expect(lit(front.axial)).toEqual([pixel(128, 117)]);

    const above = mark(32, 32, 42, 50);
    expect([VIEW_EDGES.sagittal[0], VIEW_EDGES.coronal[0]]).toEqual(['S', 'S']);
    expect(lit(above.sagittal)).toEqual([pixel(127, 118)]);
    expect(lit(above.coronal)).toEqual([pixel(128, 118)]);
  });

  it('scales grey to the planes’ own signal, and draws no signal as black', () => {
    expect(Math.max(...mark(32, 32, 32, 7).coronal)).toBe(255);
    const empty = scanPlanes({ shape, voxelToWorld, volumes: [new Float32Array(64 ** 3)] });
    expect(VIEW_PLANES.every((plane) => empty[plane].every((value) => value === 0))).toBe(true);
    // Negative and NaN voxels are no signal.
    const odd = new Float32Array(64 ** 3).fill(-3);
    odd[0] = NaN;
    const planes = scanPlanes({ shape, voxelToWorld, volumes: [odd] });
    expect(VIEW_PLANES.every((plane) => planes[plane].every((value) => value === 0))).toBe(true);
  });
});

describe('labelPlanes', () => {
  const codes = new Uint16Array(N ** 3);
  const t1 = new Uint8Array(N ** 3);
  // A left thalamus voxel and a right superior frontal one, on the planes through (100, 120, 140).
  codes[voxel(100, 120, 150)] = 10;
  codes[voxel(90, 120, 140)] = 2028;
  t1[voxel(100, 120, 150)] = 77;

  it('finds the middle of the labelled brain', () => {
    expect(brainCentre(codes)).toEqual([95, 120, 145]);
    expect(brainCentre(new Uint16Array(N ** 3))).toEqual([128, 128, 128]);
  });

  it('draws the conformed scan and FreeSurfer’s colours where a voxel is labelled', () => {
    const { t1: grey, labels } = labelPlanes(t1, codes, [100, 120, 140]);
    const rgba = (plane: Uint8ClampedArray, p: number) =>
      Array.from(plane.subarray(p * 4, p * 4 + 4));
    // Sagittal: anterior to the left, so k = 150 is column 105; inferior down, so j = 120 is row 120.
    expect(grey.sagittal[pixel(105, 120)]).toBe(77);
    expect(rgba(labels.sagittal, pixel(105, 120))).toEqual([0, 118, 14, 255]);
    // Axial: the patient's right (low i) to the left, anterior up.
    expect(rgba(labels.axial, pixel(100, 105))).toEqual([0, 118, 14, 255]);
    expect(rgba(labels.axial, pixel(90, 115))).toEqual([20, 220, 160, 255]);
    // An unlabelled voxel is clear.
    expect(rgba(labels.axial, pixel(0, 0))).toEqual([0, 0, 0, 0]);
  });
});

describe('a lesion on the planes', () => {
  const codes = new Uint16Array(N ** 3);
  codes[voxel(100, 120, 140)] = 25;
  codes[voxel(100, 120, 141)] = 17;

  it('takes its own colour, unlike the structure beside it', () => {
    const { labels } = labelPlanes(new Uint8Array(N ** 3), codes, [100, 120, 140]);
    const rgba = (col: number) =>
      Array.from(labels.sagittal.subarray(pixel(col, 120) * 4, pixel(col, 120) * 4 + 4));
    expect(rgba(N - 1 - 140)).toEqual([238, 136, 255, 255]);
    expect(rgba(N - 1 - 141)).toEqual([220, 216, 20, 255]);
  });

  it('is found at the voxel each plane shows at a pixel', () => {
    const at: [number, number, number] = [100, 120, 140];
    // Each plane's edges: anterior or the patient's right at the left, superior or anterior on top.
    expect(voxelOn('sagittal', N - 1 - 141, 119, at)).toEqual([100, 119, 141]);
    expect(voxelOn('coronal', 99, 119, at)).toEqual([99, 119, 140]);
    expect(voxelOn('axial', 99, N - 1 - 141, at)).toEqual([99, 120, 141]);
  });
});

describe('surfaceOutlines', () => {
  // A triangle in surface RAS millimetres that crosses x = 0, y = 0 and z = 0: voxel (128, 128, 128).
  const triangle = {
    white: Float32Array.of(-10, -10, -10, 10, -10, -10, 0, 10, 10),
    pial: Float32Array.of(-20, -20, -20, 20, -20, -20, 0, 20, 20),
    faces: Uint32Array.of(0, 1, 2),
  };

  it('draws one segment where a triangle crosses each plane, in that plane’s pixels', () => {
    const { side, white, pial } = surfaceOutlines('left', triangle, [128, 128, 128]);
    expect(side).toBe('left');
    for (const plane of VIEW_PLANES) {
      expect(white[plane]).toHaveLength(4);
      expect(pial[plane]).toHaveLength(4);
    }
    // The sagittal plane x = 0 cuts the edge between the first two corners at (0, -10, -10) and
    // passes through the third, (0, 10, 10): anterior is to the left and superior up.
    expect([...white.sagittal]).toEqual([117.5, 118.5, 137.5, 138.5]);
    // The axial plane z = 0 cuts the two edges to the third corner half-way, at x = ∓5, y = 0.
    expect([...white.axial]).toEqual([133.5, 127.5, 123.5, 127.5]);
  });

  it('draws nothing of a surface the planes miss', () => {
    const { white } = surfaceOutlines('right', triangle, [10, 10, 10]);
    expect(VIEW_PLANES.map((plane) => white[plane].length)).toEqual([0, 0, 0]);
  });
});

describe('viewBuffers', () => {
  it('lists every plane’s buffer once, to transfer with the update', () => {
    const update = labelPlanes(new Uint8Array(N ** 3), new Uint16Array(N ** 3), [1, 1, 1]);
    const buffers = viewBuffers(update);
    expect(buffers).toHaveLength(6);
    expect(new Set(buffers).size).toBe(6);
    expect(
      viewBuffers(
        surfaceOutlines(
          'left',
          { white: new Float32Array(), pial: new Float32Array(), faces: new Uint32Array() },
          [1, 1, 1],
        ),
      ),
    ).toHaveLength(6);
  });
});
