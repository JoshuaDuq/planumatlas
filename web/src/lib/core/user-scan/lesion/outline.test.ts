import { beforeAll, describe, expect, it } from 'vitest';
import { closedBrain, networkInput, SIDE, suggestedOutline, type NetworkInput } from './outline.ts';
import {
  boxVoxels,
  count,
  fillBox,
  maskOf,
  N,
  placeInBox,
  voxel,
  type Point,
} from './lesion-test-support.ts';

const brainOf = (lower: Point, upper: Point) => fillBox(new Uint16Array(N ** 3), lower, upper, 2);

describe('closedBrain', () => {
  // The closing of a box by a ball is the box, so what the closing adds is the cavities'.
  const [lower, upper]: [Point, Point] = [
    [100, 100, 100],
    [159, 159, 159],
  ];

  it('is the labelled brain with its enclosed cavities, whatever their size', () => {
    const codes = brainOf(lower, upper);
    fillBox(codes, [115, 115, 115], [139, 139, 139], 0);
    const closed = closedBrain(codes);
    expect(Buffer.compare(closed, maskOf(lower, upper))).toBe(0);
  });

  it('closes a cleft 12 mm wide and leaves one 14 mm wide open', () => {
    const cleft = (width: number) =>
      fillBox(brainOf(lower, upper), [120, 100, 100], [119 + width, 159, 139], 0);
    // Deep in the cleft, and in its middle.
    expect(closedBrain(cleft(12))[voxel(125, 130, 135)]).toBe(1);
    expect(closedBrain(cleft(14))[voxel(126, 130, 135)]).toBe(0);
  });

  it('is the labelled brain where that fills the grid’s corner', () => {
    const [from, to]: [Point, Point] = [
      [0, 0, 0],
      [20, 20, 20],
    ];
    expect(Buffer.compare(closedBrain(brainOf(from, to)), maskOf(from, to))).toBe(0);
  });

  it('refuses labels that hold no brain', () => {
    expect(() => closedBrain(new Uint16Array(N ** 3))).toThrow('labels no brain');
  });
});

describe('networkInput', () => {
  // Right 116–155, anterior 110–200 and superior 105–165: middles 136, 155 and 135, less 96.
  const codes = brainOf([100, 90, 110], [139, 150, 200]);
  const corner: Point = [40, 59, 39];
  // Bytes 10, 110 and 210 over half, a quarter and a quarter of the box, by anterior planes, with one
  // voxel of the brightest in the darkest half and one of the darkest in the brightest quarter. The
  // rest of the scan, outside the box, is brighter still.
  const bright: Point = [120, 100, 70];
  const dark: Point = [210, 60, 240];
  let input: NetworkInput;
  beforeAll(() => {
    const t1 = new Uint8Array(N ** 3).fill(255);
    const planes = (from: number, planeCount: number, byte: number) =>
      fillBox(t1, [255 - 40 - 191, 255 - 39 - 191, from], [215, 216, from + planeCount - 1], byte);
    planes(59, 96, 10);
    planes(155, 48, 110);
    planes(203, 48, 210);
    t1[voxel(...bright)] = 210;
    t1[voxel(...dark)] = 10;
    input = networkInput(t1, codes);
  });

  // MATLAB's histeq to 64 levels gives a bin the least level n whose (n + 1) / 64 reaches the share of
  // voxels up to it, less half its own share unless it is the first or the last bin: 31 of 63 for 1/2,
  // 39 for 3/4 − 1/8, and 63 for 1. Their mean is 41 of 63 and their variance 172 of 63².
  const LEVELS = [31, 39, 63].map((level) => (level - 41) / Math.sqrt(172));

  it('is a box of 192 mm about the middle of the labelled brain', () => {
    expect(input.corner).toEqual(corner);
    expect(input.values).toHaveLength(SIDE ** 3);
  });

  it('stays inside the grid beside a brain at its edge', () => {
    const t1 = new Uint8Array(N ** 3);
    t1[voxel(128, 128, 128)] = 1;
    expect(networkInput(t1, brainOf([0, 200, 0], [60, 255, 60])).corner).toEqual([64, 0, 0]);
  });

  it('runs rightward, then forward, then upward', () => {
    expect(input.values[placeInBox(bright, corner)]).toBeCloseTo(LEVELS[2]!, 5);
    expect(input.values[placeInBox(dark, corner)]).toBeCloseTo(LEVELS[0]!, 5);
    expect(input.values[placeInBox([bright[0] - 1, bright[1], bright[2]], corner)]).toBeCloseTo(
      LEVELS[0]!,
      5,
    );
  });

  it('holds the box’s bytes with their histogram equalized, then z-scored', () => {
    for (const [k, level] of [
      [59, 0],
      [154, 0],
      [155, 1],
      [202, 1],
      [203, 2],
      [250, 2],
    ] as const)
      expect(input.values[placeInBox([130, 128, k], corner)], `${k}`).toBeCloseTo(
        LEVELS[level]!,
        5,
      );
  });

  it('refuses a uniform scan', () => {
    expect(() => networkInput(new Uint8Array(N ** 3).fill(9), codes)).toThrow('uniform');
  });
});

describe('suggestedOutline', () => {
  const [lower, upper]: [Point, Point] = [
    [100, 90, 80],
    [159, 149, 139],
  ];
  const codes = brainOf(lower, upper);
  const corner: Point = [20, 10, 30];
  // Just over and exactly at the toolbox's threshold, 0.167.
  const OVER = 0.16701;
  const probabilityOf = (boxes: readonly (readonly [Point, Point, number])[]) => {
    const out = new Float32Array(SIDE ** 3);
    for (const [from, to, p] of boxes)
      for (const at of boxVoxels(from, to)) out[placeInBox(at, corner)] = p;
    return out;
  };
  const suggested = (...boxes: (readonly [Point, Point, number])[]) =>
    suggestedOutline(probabilityOf(boxes), corner, codes);
  const same = (outline: Uint8Array | null, expected: Uint8Array) => {
    expect(outline).not.toBeNull();
    expect(Buffer.compare(outline!, expected)).toBe(0);
  };

  it('lays the voxels over 0.167 back on the scan’s grid', () => {
    const [from, to]: [Point, Point] = [
      [110, 100, 90],
      [115, 110, 104],
    ];
    same(suggested([from, to, OVER], [[130, 100, 90], [139, 109, 99], 0.167]), maskOf(from, to));
  });

  it('is null under 500 voxels in all, and adds up separate pieces', () => {
    const piece = (i: number, voxels: number): readonly [Point, Point, number] => [
      [i, 100, 90],
      [i + 4, 104, 89 + voxels / 25],
      1,
    ];
    const two = suggested(piece(110, 250), piece(120, 250));
    expect(two && count(two)).toBe(500);
    expect(suggested(piece(110, 250), piece(120, 225))).toBeNull();
  });

  it('keeps a piece at least half in the brain whole, and drops one less than half in it', () => {
    // The brain ends at i = 159: ten columns inside it, and ten or eleven outside.
    const [from, half]: [Point, Point] = [
      [150, 100, 90],
      [169, 109, 99],
    ];
    same(suggested([from, half, 1]), maskOf(from, half));
    expect(suggested([from, [170, 109, 99], 1])).toBeNull();
    // Each piece is kept or dropped by itself.
    const inside: [Point, Point] = [
      [110, 100, 90],
      [119, 109, 99],
    ];
    same(suggested([...inside, 1], [from, [170, 109, 99], 1]), maskOf(...inside));
  });

  it('keeps a piece in a cavity the labels leave out', () => {
    const cavity: [Point, Point] = [
      [120, 110, 100],
      [139, 129, 119],
    ];
    const hollow = fillBox(codes.slice(), ...cavity, 0);
    same(suggestedOutline(probabilityOf([[...cavity, 1]]), corner, hollow), maskOf(...cavity));
  });
});
