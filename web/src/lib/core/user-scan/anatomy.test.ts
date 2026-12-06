import { describe, expect, it } from 'vitest';
import { fittedCortex, GRID, limitJunctions } from './anatomy.ts';

describe('limitJunctions', () => {
  // Six triangles fanned around vertex 0, rim vertices 1–6.
  const fan = Uint32Array.from({ length: 18 }, (_, n) =>
    n % 3 === 0 ? 0 : 1 + ((((n / 3) | 0) + (n % 3) - 1) % 6),
  );
  const meeting = (labels: Int32Array) => new Set(labels).size;

  it('gives the least common parcel at a point of four the most common one, ties to the lower code', () => {
    const labels = Int32Array.of(5, 5, 7, 7, 9, 3);
    limitJunctions(fan, labels, 7);
    expect([...labels]).toEqual([5, 5, 7, 7, 5, 3]);
    expect(meeting(labels)).toBe(3);
  });

  it('leaves three parcels meeting where they are', () => {
    const labels = Int32Array.of(5, 5, 7, 7, 9, 9);
    limitJunctions(fan, labels, 7);
    expect([...labels]).toEqual([5, 5, 7, 7, 9, 9]);
  });
});

describe('fittedCortex', () => {
  const [nx, ny] = GRID;
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  // Four vertices, each spanning voxels x = 100 (white) to 104 (pial) on its own row y, at z = 100.
  const rows = [100, 110, 120, 130];
  const ras = (x: number, y: number) => [128 - x, 100 - 128, 128 - y];
  const surfaces = {
    white: Float32Array.from(rows.flatMap((y) => ras(100, y))),
    pial: Float32Array.from(rows.flatMap((y) => ras(104, y))),
    faces: Uint32Array.of(0, 1, 2, 0, 2, 3),
  };
  const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
  codes[at(102, 100, 100)] = 1024; // mid-depth wins over a shallower parcel
  codes[at(101, 100, 100)] = 1022;
  codes[at(102, 110, 100)] = 2; // white matter at mid-depth: the next depth's parcel
  codes[at(101, 110, 100)] = 1022;
  codes[at(102, 120, 100)] = 2024; // the other hemisphere's parcel is passed over
  codes[at(104, 120, 100)] = 1017;
  codes[at(102, 130, 100)] = 1000; // ctx-lh-unknown is no parcel
  const t1 = new Uint8Array(codes.length);
  for (const y of rows) for (let x = 99; x <= 105; x++) t1[at(x, y, 100)] = x + y - 100;

  it('takes the first of its side’s parcels along white to pial, and reads the scan at mid-depth', () => {
    const left = fittedCortex(codes, t1, surfaces, 'left');
    expect([...left.parcels]).toEqual([1024, 1022, 1017, 0]);
    expect([...left.t1]).toEqual([102, 112, 122, 132]);
    expect([...fittedCortex(codes, t1, surfaces, 'right').parcels]).toEqual([0, 0, 2024, 0]);
  });

  it('places surface RAS in world metres: x right, y superior, z posterior', () => {
    const { pial, white } = fittedCortex(codes, t1, surfaces, 'left');
    // Vertex 0's pial point is surface RAS (24, -28, 28).
    expect(Array.from(pial.positions.subarray(0, 3), (m) => m * 1000)).toEqual([
      expect.closeTo(24, 4),
      expect.closeTo(28, 4),
      expect.closeTo(28, 4),
    ]);
    expect(pial.index).toBe(surfaces.faces);
    expect(white.positions.length).toBe(pial.positions.length);
  });
});
