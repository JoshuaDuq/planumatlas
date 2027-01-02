import { describe, expect, it } from 'vitest';
import { DeviceFailure } from '../network.ts';
import {
  CEREBNET_CODES,
  cerebellarLobules,
  cerebellumBox,
  CHANNELS,
  nearScanEdge,
  type Plane,
  type ViewNetwork,
} from './cerebnet.ts';

const N = 256;
const P = 128;
const at = (x: number, y: number, z: number) => x + N * (y + N * z);

/** Codes holding cerebellar cortex over [lo, hi] on each axis. */
function cerebellum(lo: readonly number[], hi: readonly number[], codes = new Uint16Array(N ** 3)) {
  for (let z = lo[2]!; z <= hi[2]!; z++)
    for (let y = lo[1]!; y <= hi[1]!; y++)
      for (let x = lo[0]!; x <= hi[0]!; x++) codes[at(x, y, z)] = 8;
  return codes;
}

describe('the box CerebNet labels', () => {
  it('is centred on the largest cerebellar component, rounding halves to even, inside the grid', () => {
    const codes = cerebellum([100, 120, 30], [160, 170, 101]);
    // A smaller component apart from it is not the cerebellum.
    cerebellum([10, 10, 200], [20, 20, 230], codes);
    // Centres 130.5, 145.5 and 66: 66.5 rounds to 66, 81.5 to 82, and 2 stays 2.
    expect(cerebellumBox(codes)).toEqual([66, 82, 2]);
    expect(cerebellumBox(cerebellum([230, 0, 0], [250, 20, 20]))).toEqual([128, 0, 0]);
    expect(cerebellumBox(new Uint16Array(N ** 3))).toBeNull();
  });
});

describe('CerebNet’s three views', () => {
  // The box's corner: a cerebellum over [64, 191] on each axis centres the box there.
  const codes = cerebellum([64, 64, 64], [191, 191, 191]);
  const corner = [64, 64, 64];
  // FastSurfer's views on the LIA box: an axial slice is a plane of the second axis (inferior), a
  // coronal one of the third (anterior), a sagittal one of the first (left).
  const AXIS: Record<Plane, number> = { axial: 1, coronal: 2, sagittal: 0 };

  /** A T1 whose bytes in the box are 64 plus the coordinate along `axis`, 0 elsewhere. */
  function along(axis: number): Uint8Array {
    const t1 = new Uint8Array(N ** 3);
    for (let z = 0; z < P; z++)
      for (let y = 0; y < P; y++)
        for (let x = 0; x < P; x++) t1[at(64 + x, 64 + y, 64 + z)] = 64 + [x, y, z][axis]!;
    return t1;
  }

  const silent = (classes: number): ViewNetwork => ({
    run: async (_, count) => new Float32Array(count * classes * P * P),
    release: async () => {},
  });

  it('each read the box’s planes along their own axis', async () => {
    for (const plane of ['axial', 'coronal', 'sagittal'] as const) {
      const t1 = along(AXIS[plane]);
      let from = 0;
      const checked: number[] = [];
      await cerebellarLobules(t1, codes, async (opened) => {
        if (opened !== plane) return silent(opened === 'sagittal' ? 17 : 28);
        return {
          run: async (stacks, count) => {
            const size = CHANNELS * P * P;
            for (let s = 0; s < count; s++) {
              // The middle channel is the stack's own slice: one plane, so one value, and the
              // neighbouring channels the planes beside it.
              const middle = stacks.subarray(s * size + 3 * P * P, s * size + 4 * P * P);
              expect(
                middle.every((value) => value === middle[0]),
                `${plane} ${from + s}`,
              ).toBe(true);
              checked.push(from + s);
            }
            from += count;
            return new Float32Array(count * (plane === 'sagittal' ? 17 : 28) * P * P);
          },
          release: async () => {},
        };
      });
      expect(checked).toHaveLength(P);
    }
  });

  it('label the voxels of the slices they were given, written back at the box’s corner', async () => {
    // One view votes for a class per slice: the slice's number picks it.
    const sources = [0, 4, 8, 11, 13, 15]; // the sagittal classes that are not split by side
    const expected: Record<Plane, (n: number) => number> = {
      axial: (n) => 1 + (n % 27),
      coronal: (n) => 1 + (n % 27),
      // Their classes once spread to both sides: background, vermis VI, VII, VIII, IX and X.
      sagittal: (n) => [0, 6, 14, 19, 21, 24][n % 6]!,
    };
    for (const plane of ['axial', 'coronal', 'sagittal'] as const) {
      let from = 0;
      const lobules = await cerebellarLobules(new Uint8Array(N ** 3), codes, async (opened) => {
        const classes = opened === 'sagittal' ? 17 : 28;
        if (opened !== plane) return silent(classes);
        return {
          run: async (_, count) => {
            const logits = new Float32Array(count * classes * P * P);
            for (let s = 0; s < count; s++) {
              const n = from + s;
              const cls = plane === 'sagittal' ? sources[n % 6]! : expected[plane](n);
              logits.fill(5, (s * classes + cls) * P * P, (s * classes + cls + 1) * P * P);
            }
            from += count;
            return logits;
          },
          release: async () => {},
        };
      });
      const axis = AXIS[plane];
      for (const n of [0, 1, 37, 127])
        for (const [u, v] of [
          [0, 0],
          [5, 90],
          [127, 127],
        ]) {
          const box = [u!, v!];
          box.splice(axis, 0, n);
          const voxel = at(corner[0]! + box[0]!, corner[1]! + box[1]!, corner[2]! + box[2]!);
          expect(lobules![voxel], `${plane} slice ${n}`).toBe(CEREBNET_CODES[expected[plane](n)]);
        }
      // Nothing is labelled outside the box.
      expect(lobules![at(63, 64, 64)]).toBe(0);
    }
  });

  it('fail as the device does where one batch is no number, rather than leave its slices unlabelled', async () => {
    let batch = 0;
    const run = cerebellarLobules(new Uint8Array(N ** 3), codes, async (opened) => {
      const classes = opened === 'sagittal' ? 17 : 28;
      if (opened !== 'coronal') return silent(classes);
      return {
        run: async (_, count) =>
          new Float32Array(count * classes * P * P).fill(batch++ === 1 ? Number.NaN : 1),
        release: async () => {},
      };
    });
    // Not the volume itself, which a failure would print.
    await expect(run.then(() => 'labelled')).rejects.toThrow(DeviceFailure);
  });
});

describe('the field of view CerebNet needs', () => {
  // The labels' grid as the scan's own, and a scan that covers its first 200 planes along the second axis.
  const labels = {
    voxelToWorld: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
  };
  const scan = { dims: [256, 200, 256] as [number, number, number], ...labels };

  it('refuses a cerebellum under 5 mm from a voxel the scan does not cover', () => {
    expect(nearScanEdge(cerebellum([100, 150, 100], [120, 195, 120]), scan, labels)).toBe(false);
    expect(nearScanEdge(cerebellum([100, 150, 100], [120, 196, 120]), scan, labels)).toBe(true);
    const narrow = { dims: [125, 256, 256] as [number, number, number], ...labels };
    expect(nearScanEdge(cerebellum([100, 150, 100], [120, 180, 120]), narrow, labels)).toBe(false);
    expect(nearScanEdge(cerebellum([100, 150, 100], [121, 180, 120]), narrow, labels)).toBe(true);
  });

  it('measures the distance in the labels’ grid, whatever the scan’s axes', () => {
    // A scan whose first axis runs along x + y: it covers the voxels where x + y is under its length.
    const sheared = (length: number) => ({
      dims: [length, 256, 256] as [number, number, number],
      voxelToWorld: [
        [1, -1, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ],
    });
    const block = cerebellum([100, 100, 100], [110, 110, 110]);
    // From x + y = 220, the nearest voxel at x + y = 227 is 3 and 4 voxels away: 5 mm.
    expect(nearScanEdge(block, sheared(227), labels)).toBe(false);
    // At x + y = 226, 3 and 3 voxels away: 4.2 mm.
    expect(nearScanEdge(block, sheared(226), labels)).toBe(true);
  });

  it('counts the voxels beyond the grid as outside the scan', () => {
    const whole = { dims: [256, 256, 256] as [number, number, number], ...labels };
    expect(nearScanEdge(cerebellum([100, 4, 100], [120, 40, 120]), whole, labels)).toBe(false);
    expect(nearScanEdge(cerebellum([100, 3, 100], [120, 40, 120]), whole, labels)).toBe(true);
  });
});
