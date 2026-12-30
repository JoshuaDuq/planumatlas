import { describe, expect, it, vi } from 'vitest';
import type { ConformedScan } from '../scan.ts';
import {
  boxVoxels,
  BRAIN,
  CONFORMED,
  fillBox,
  maskOf,
  N,
  pairedBrain,
  placeInBox,
  voxel,
  type Point,
} from './lesion-test-support.ts';
import { networkInput } from './outline.ts';
import { outlinedLesion, suggestLesion } from './search.ts';

const conformed = (codes: ConformedScan['codes'], t1: Uint8Array): ConformedScan => ({
  codes,
  t1,
  voxelToWorld: CONFORMED,
  zero: 0,
  backgroundHidden: false,
});

describe('suggestLesion', () => {
  const { codes } = pairedBrain();
  // Tissue differs by row, so the scan is not uniform.
  const t1 = Uint8Array.from({ length: N ** 3 }, (_, v) => Math.floor(v / N) % N);
  const scan = conformed(codes, t1);
  // The brain's middle, 128 on each axis, less 96.
  const corner: Point = [32, 32, 32];
  const answers = (lower: Point, upper: Point) => {
    const probability = new Float32Array(192 ** 3);
    for (const at of boxVoxels(lower, upper)) probability[placeInBox(at, corner)] = 0.9;
    return { run: vi.fn(async () => probability) };
  };
  const lesion: [Point, Point] = [
    [180, 85, 85],
    [190, 95, 95],
  ];

  it('gives the outline found on the scan and labels it was given', async () => {
    const worker = answers(...lesion);
    const outline = await suggestLesion(scan, worker);
    expect(Buffer.compare(outline as Uint8Array, maskOf(...lesion))).toBe(0);
    expect(worker.run).toHaveBeenCalledExactlyOnceWith({ values: networkInput(t1, codes).values });
  });

  it('says that nothing was found, or that it covers too much of the brain', async () => {
    expect(await suggestLesion(scan, { run: async () => new Float32Array(192 ** 3) })).toBe('none');
    // 60 of the brain's 96 rows.
    const most = answers(BRAIN[0], [BRAIN[1][0], BRAIN[0][1] + 59, BRAIN[1][2]]);
    expect(await suggestLesion(scan, most)).toBe('extent');
  });

  it('says that there is no WebGPU without a worker, and passes on why a search did not end', async () => {
    expect(await suggestLesion(scan, null)).toBe('no-webgpu');
    for (const refusal of ['no-webgpu', 'download', 'checksum', 'failed', 'stopped'] as const)
      expect(await suggestLesion(scan, { run: async () => refusal })).toBe(refusal);
  });
});

describe('outlinedLesion', () => {
  // The plane is column 128 itself: column i mirrors 256 − i. Tissue is 50 on the left, 90 on the right.
  const { codes, centres } = pairedBrain([-1, 0, 0]);
  const t1 = fillBox(new Uint8Array(N ** 3).fill(90), [128, 0, 0], [255, 255, 255], 50);
  const scan = conformed(codes, t1);
  // 1,000 voxels on the left, clear of the structures.
  const lesion = () => maskOf([145, 85, 85], [154, 94, 94]);
  const mirrored = (voxels: number) => {
    const mask = lesion();
    let left = voxels;
    for (const [i, j, k] of boxVoxels([102, 85, 85], [111, 94, 94]))
      if (left-- > 0) mask[voxel(i, j, k)] = 1;
    return mask;
  };

  it('fills the lesion with the other hemisphere’s tissue, and leaves the scan as it was read', () => {
    const outline = lesion();
    const { filled, plane, ...rest } = outlinedLesion(scan, outline);
    expect(filled![voxel(150, 90, 90)]).toBe(90);
    expect(filled![voxel(170, 90, 90)]).toBe(50);
    expect(t1[voxel(150, 90, 90)]).toBe(50);
    expect(plane.normal[0]).toBeCloseTo(-1, 9);
    expect(plane.offset).toBeCloseTo(-128, 6);
    expect(rest).toEqual({ conformed: scan, outline, mirrored: 0 });
  });

  it('is not filled where over 10% of its mirror image is lesion', () => {
    // 2 × 52 of 1,052 voxels, and 2 × 53 of 1,053.
    const under = outlinedLesion(scan, mirrored(52));
    expect(under.mirrored).toBeCloseTo(104 / 1052, 12);
    expect(under.filled).not.toBeNull();
    const over = outlinedLesion(scan, mirrored(53));
    expect(over.mirrored).toBeCloseTo(106 / 1053, 12);
    expect(over.filled).toBeNull();
  });

  it('stops where nothing fixes the plane between the hemispheres', () => {
    const mask = new Uint8Array(N ** 3);
    for (const code of [10, 11, 12]) mask[voxel(...centres.get(code)!)] = 1;
    expect(() => outlinedLesion(scan, mask)).toThrow('No plane between the hemispheres');
  });
});
