import { describe, expect, it } from 'vitest';
import { labelPlanes, VIEW_EDGES, VIEW_PLANES, type ViewPlane } from '../view.ts';
import { fillBox, maskOf, N, voxel, type Point } from './lesion-test-support.ts';
import { fieldAbout, outlineEdges, outlineSlices, planeOf, slicesThrough } from './planes.ts';

/** One conformed step towards each side: i runs left, j inferior and k anterior. */
const TOWARDS: Record<string, Point> = {
  R: [-1, 0, 0],
  L: [1, 0, 0],
  S: [0, -1, 0],
  I: [0, 1, 0],
  A: [0, 0, 1],
  P: [0, 0, -1],
};
const AT: Point = [100, 120, 150];
const shifted = (side: string, by: number, from = AT) =>
  from.map((x, axis) => x + by * TOWARDS[side]![axis]!) as Point;

describe('the planes an outline is checked on', () => {
  it('show what view.ts draws through the same voxel', () => {
    const t1 = Uint8Array.from({ length: N ** 3 }, (_, v) => (v * 2654435761) >>> 24);
    const drawn = labelPlanes(t1, new Uint16Array(N ** 3), AT).t1;
    const slices = slicesThrough(AT);
    for (const plane of VIEW_PLANES)
      expect(Buffer.compare(planeOf(t1, plane, slices[plane]), drawn[plane]), plane).toBe(0);
  });

  it('place what lies towards a side at the edge with its letter', () => {
    // Top, right, bottom and left, as a step on the screen in columns and rows.
    const screen = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    const pixelOf = (at: Point, plane: ViewPlane) => {
      const t1 = new Uint8Array(N ** 3);
      t1[voxel(...at)] = 1;
      const pixel = planeOf(t1, plane, slicesThrough(AT)[plane]).indexOf(1);
      return [pixel % N, Math.floor(pixel / N)];
    };
    for (const plane of VIEW_PLANES) {
      const [col, row] = pixelOf(AT, plane);
      VIEW_EDGES[plane].forEach((letter, edge) => {
        const [right, down] = screen[edge]!;
        expect(pixelOf(shifted(letter, 20), plane), `${plane} ${letter}`).toEqual([
          col! + 20 * right!,
          row! + 20 * down!,
        ]);
      });
    }
  });

  it('move rightward, forward and upward as their sliders rise', () => {
    const start = slicesThrough(AT);
    const rises = { sagittal: 'R', coronal: 'A', axial: 'S' } as const;
    for (const plane of VIEW_PLANES) {
      expect(slicesThrough(shifted(rises[plane], 7))[plane]).toBe(start[plane] + 7);
      const t1 = new Uint8Array(N ** 3);
      t1[voxel(...shifted(rises[plane], 7))] = 1;
      expect(planeOf(t1, plane, start[plane])).not.toContain(1);
      expect(planeOf(t1, plane, start[plane] + 7)).toContain(1);
    }
  });

  it('open where the outline is largest', () => {
    // Three plates of 15 × 15 voxels, each across one axis: no other slice holds as many.
    const outline = maskOf([130, 96, 84], [130, 110, 98]);
    fillBox(outline, [100, 60, 84], [114, 60, 98]);
    fillBox(outline, [60, 96, 200], [74, 110, 200]);
    // Right is 255 − i, and up 255 − j.
    expect(outlineSlices(outline)).toEqual({
      sagittal: { first: 125, last: 195, largest: 125 },
      coronal: { first: 84, last: 200, largest: 200 },
      axial: { first: 145, last: 195, largest: 195 },
    });
  });
});

describe('fieldAbout', () => {
  /** The pixel of a voxel on each plane, and its slider position, counted from the field's own first. */
  const within = (at: Point, { from, corner }: ReturnType<typeof fieldAbout>) =>
    VIEW_PLANES.map((plane) => {
      const volume = new Uint8Array(N ** 3);
      volume[voxel(...at)] = 1;
      const slice = slicesThrough(at)[plane];
      const pixel = planeOf(volume, plane, slice).indexOf(1);
      const [col, row] = corner[plane];
      return [(pixel % N) - col, Math.floor(pixel / N) - row, slice - from[plane]];
    });

  it('holds a brain of 200 mm whose middle lies 110 mm behind its front', () => {
    const middle: Point = [128, 120, 130];
    const field = fieldAbout(middle, null);
    expect(field.side).toBeLessThan(N);
    for (const at of [shifted('A', 109, middle), shifted('P', 90, middle)])
      for (const place of within(at, field).flat()) {
        expect(place).toBeGreaterThanOrEqual(0);
        expect(place).toBeLessThan(field.side);
      }
  });

  it('stays on the grid about a brain near its border', () => {
    const { side, from, corner } = fieldAbout([20, 128, 240], null);
    for (const start of [...Object.values(from), ...Object.values(corner).flat()]) {
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start + side).toBeLessThanOrEqual(N);
    }
  });

  it('widens to hold an outline that passes it', () => {
    const outline = maskOf([128, 120, 10], [130, 122, 12]);
    const field = fieldAbout([128, 128, 128], outlineSlices(outline));
    for (const place of within([129, 121, 10], field).flat()) {
      expect(place).toBeGreaterThanOrEqual(0);
      expect(place).toBeLessThan(field.side);
    }
  });
});

describe('outlineEdges', () => {
  const slice = (pixels: readonly (readonly [number, number])[]) => {
    const out = new Uint8Array(N * N);
    for (const [col, row] of pixels) out[col + N * row] = 1;
    return out;
  };
  /** Each edge as x0,y0-x1,y1, in no order. */
  const edges = (pixels: readonly (readonly [number, number])[]) => {
    const flat = [...outlineEdges(slice(pixels))];
    return Array.from({ length: flat.length / 4 }, (_, e) => {
      const [x0, y0, x1, y1] = flat.slice(4 * e, 4 * e + 4);
      return `${x0},${y0}-${x1},${y1}`;
    }).sort();
  };

  it('bounds a pixel by its four sides', () => {
    expect(edges([[10, 20]])).toEqual(
      ['10,20-11,20', '10,20-10,21', '10,21-11,21', '11,20-11,21'].sort(),
    );
  });

  it('draws no edge between two pixels of the outline, and one on each side of a hole', () => {
    expect(
      edges([
        [10, 20],
        [11, 20],
      ]),
    ).toHaveLength(6);
    const ring = [0, 1, 2].flatMap((row) =>
      [0, 1, 2].filter((col) => row !== 1 || col !== 1).map((col) => [col + 5, row + 5] as const),
    );
    expect(edges(ring)).toHaveLength(12 + 4);
  });

  it('closes the outline at the slice’s own border', () => {
    expect(edges([[0, 0]])).toHaveLength(4);
    expect(edges([[N - 1, N - 1]])).toEqual(
      ['255,255-256,255', '255,255-255,256', '255,256-256,256', '256,255-256,256'].sort(),
    );
  });
});
