import { describe, expect, it } from 'vitest';
import {
  buildAnatomy,
  fittedCortex,
  GRID,
  limitJunctions,
  surfaceMeasures,
  type ScanAnatomy,
} from './anatomy.ts';
import {
  OLDER_FOLDER_COLUMNS,
  SCAN_SURFACE_COLUMNS,
  SUBJECT_SURFACE_COLUMNS,
  SURFACE_COLUMNS,
} from './curvature.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';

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

  it('keeps one parcel at a point the other hemisphere also holds', () => {
    const labels = Int32Array.of(5, 5, 7, 7, 9, 9);
    limitJunctions(fan, labels, 7, Uint8Array.of(1, 0, 0, 0, 0, 0, 0));
    expect([...labels]).toEqual([5, 5, 5, 5, 5, 5]);
  });

  it('ends where two neighbouring points would hand a triangle back and forth', () => {
    // Vertex 0 has nine triangles over rim 1–9 and vertex 1 six, over 0, 2, 10, 11, 12 and 9. The two
    // share the first triangle (0, 1, 2) and the ninth (0, 9, 1).
    const fan = Array.from({ length: 9 }, (_, i) => [0, 1 + i, 1 + ((i + 1) % 9)]).flat();
    const index = Uint32Array.from([...fan, 1, 2, 10, 1, 10, 11, 1, 11, 12, 1, 12, 9]);
    // Vertex 0 gives its one triangle of parcel 2 to parcel 9, its most common. Vertex 1 then has one
    // triangle of 9 among four parcels and gives it back to parcel 2, its own most common.
    const labels = Int32Array.of(2, 9, 9, 9, 9, 7, 7, 5, 5, 2, 2, 7, 5);
    limitJunctions(index, labels, 13);
    for (let vertex = 0; vertex < 13; vertex++) {
      const around = new Set<number>();
      index.forEach((corner, at) => corner === vertex && around.add(labels[(at / 3) | 0]!));
      expect(around.size).toBeLessThanOrEqual(3);
    }
    // Parcel 2, the lowest code at vertex 0, keeps the triangle and takes vertex 0's two of parcel 7,
    // the last of its four by count and code.
    expect([...labels]).toEqual([2, 9, 9, 9, 9, 2, 2, 5, 5, 2, 2, 7, 5]);
  });
});

const [nx, ny] = GRID;
const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);

describe('buildAnatomy', () => {
  // Each hemisphere a 16-voxel cube of white matter under two voxels of cortex, the left in three
  // parcels that meet along one edge.
  const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
  for (let z = 94; z < 114; z++)
    for (let y = 94; y < 114; y++)
      for (let x = 94; x < 114; x++) {
        const white = [x, y, z].every((v) => v >= 96 && v < 112);
        codes[at(x, y, z)] = white ? 2 : x < 104 ? 1003 : y < 104 ? 1008 : 1012;
        codes[at(x + 46, y, z)] = white ? 41 : 2003;
      }
  // One voxel on that edge, inside the left cortex, is labelled as the right hemisphere's.
  codes[at(104, 104, 112)] = 2010;

  it('lets no more than three parcels meet at a point, where both hemispheres’ surfaces hold it too', () => {
    const [desikan] = buildAnatomy(codes, new Uint8Array(codes.length)).atlases;
    const held = new Map<string, Set<string>>();
    for (const { region, positions } of desikan!.meshes) {
      const bits = new Uint32Array(positions.buffer, positions.byteOffset, positions.length);
      for (let v = 0; v < bits.length; v += 3) {
        const point = bits.subarray(v, v + 3).join();
        held.set(point, (held.get(point) ?? new Set()).add(region.id));
      }
    }
    const parcels = [...held.values()];
    // The voxel's six faces: the right surface around it, and the left surface's wall around it.
    const both = parcels.filter(
      (ids) => new Set([...ids].map((id) => id.split(':')[1])).size === 2,
    );
    expect(both).toHaveLength(6);
    expect(Math.max(...parcels.map((ids) => ids.size))).toBe(3);
    // One parcel of each hemisphere at such a point.
    expect(new Set(both.map((ids) => ids.size))).toEqual(new Set([2]));
  });
});

describe('fittedCortex', () => {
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

  it('measures a thickness where a parcel was found, and none on the medial wall', () => {
    // White and pial lie 4 voxels apart on every row.
    expect([...fittedCortex(codes, t1, surfaces, 'left').thickness!]).toEqual([4, 4, 4, 0]);
    expect([...fittedCortex(codes, t1, surfaces, 'right').thickness!]).toEqual([0, 0, 4, 0]);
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

describe('surfaceMeasures', () => {
  // A white surface of 1 mm²: two triangles over a unit square.
  const square = {
    white: Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0),
    pial: Float32Array.of(0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1),
    faces: Uint32Array.of(0, 1, 2, 0, 2, 3),
  };
  const surfaces = { lh: square, rh: square } as unknown as TopoFitSurfaces;
  const anatomy = {
    atlases: [
      {
        meshes: [
          {
            region: { id: 'a', hemisphere: 'left' },
            thickness: { vertices: Uint32Array.of(0, 1, 2, 3) },
          },
          { region: { id: 'b', hemisphere: 'right' }, thickness: { vertices: null } },
          { region: { id: 'c', hemisphere: 'right' } },
        ],
      },
    ],
  } as unknown as ScanAnatomy;

  it('gives the columns of aparc.stats asked for: every one on a subject’s own surfaces, of a scan its area alone', () => {
    const subject = surfaceMeasures(anatomy, surfaces, SUBJECT_SURFACE_COLUMNS);
    expect(Object.keys(subject)).toEqual(['a']);
    expect(Object.keys(subject['a']!)).toEqual(Object.keys(SURFACE_COLUMNS));
    expect(subject['a']).toMatchObject({ NumVert: 4, SurfArea: 1 });
    expect(surfaceMeasures(anatomy, surfaces, SCAN_SURFACE_COLUMNS)).toEqual({
      a: { SurfArea: 1 },
    });
    expect(surfaceMeasures(anatomy, surfaces, OLDER_FOLDER_COLUMNS)).toEqual({
      a: { NumVert: 4, SurfArea: 1 },
    });
  });
});
