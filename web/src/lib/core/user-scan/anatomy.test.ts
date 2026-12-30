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
import { icosphere } from './files-test-support.ts';
import { checkRibbonCut } from './ribbon-labels.ts';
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

describe('a cortex beside a lesion', () => {
  // Five vertices as above, each on its own row y: the first in the lesion, then 9 mm, 10 mm, 20 mm and
  // 60 mm from it. Every one has a parcel beside it.
  const rows = [100, 109, 110, 120, 160];
  const ras = (x: number, y: number) => [128 - x, 100 - 128, 128 - y];
  const surfaces = {
    white: Float32Array.from(rows.flatMap((y) => ras(100, y))),
    pial: Float32Array.from(rows.flatMap((y) => ras(104, y))),
    faces: Uint32Array.of(0, 1, 2, 0, 2, 3, 0, 3, 4),
  };
  const labelled = (lesion: number) => {
    const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
    for (const y of rows) codes[at(101, y, 100)] = 1024;
    codes[at(102, 100, 100)] = lesion;
    return codes;
  };
  const t1 = new Uint8Array(GRID[0] * GRID[1] * GRID[2]).fill(7);

  it('is the lesion’s at mid-thickness inside it, and has no thickness within 10 mm of it', () => {
    const left = fittedCortex(labelled(25), t1, surfaces, 'left');
    expect([...left.parcels]).toEqual([25, 1024, 1024, 1024, 1024]);
    expect([...left.thickness!]).toEqual([0, 0, 4, 4, 4]);
    // The scan is read there as elsewhere.
    expect([...left.t1]).toEqual([7, 7, 7, 7, 7]);
    // The hemisphere, not the voxel's own side, names the lesion.
    expect(fittedCortex(labelled(57), t1, surfaces, 'left').parcels[0]).toBe(25);
    // Without a lesion there, the parcel beyond mid-thickness and its thickness.
    const whole = fittedCortex(labelled(2), t1, surfaces, 'left');
    expect([...whole.parcels]).toEqual([1024, 1024, 1024, 1024, 1024]);
    expect([...whole.thickness!]).toEqual([4, 4, 4, 4, 4]);
  });

  it('keeps the thickness it was given beyond 10 mm alone, and all of it without a lesion', () => {
    const given = { ...surfaces, thickness: Float32Array.of(1, 2, 3, 0, 5) };
    expect([...fittedCortex(labelled(25), t1, given, 'left').thickness!]).toEqual([0, 0, 3, 0, 5]);
    // Without a lesion a vertex with no cortical label keeps its thickness too.
    for (const codes of [labelled(2), new Uint16Array(t1.length)])
      expect([...fittedCortex(codes, t1, given, 'left').thickness!]).toEqual([1, 2, 3, 0, 5]);
  });

  it('is the lesion’s too on a piece of cortex the lesion cuts off, of under 1% of the hemisphere', () => {
    const { vertices, faces } = icosphere(3);
    const shell = (radius: number) =>
      Float32Array.from(
        vertices.flatMap(([x, y, z]) => [radius * x! - 40, radius * y!, radius * z!]),
      );
    // One vertex of 642, all its neighbours in the lesion.
    const alone = 100;
    const around = new Set<number>();
    for (let f = 0; f < faces.length; f += 3) {
      const corners = [...faces.subarray(f, f + 3)];
      if (corners.includes(alone)) for (const v of corners) if (v !== alone) around.add(v);
    }
    const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
    const mid = shell(21);
    for (const v of around) {
      const [r, a, s] = [mid[v * 3]!, mid[v * 3 + 1]!, mid[v * 3 + 2]!];
      codes[at(Math.round(128 - r), Math.round(128 - s), Math.round(128 + a))] = 25;
    }
    const cortex = { white: shell(19), pial: shell(23), faces };
    const { parcels } = fittedCortex(codes, t1, cortex, 'left');
    expect([...parcels].flatMap((code, v) => (code === 25 ? [v] : []))).toEqual(
      [...around, alone].sort((a, b) => a - b),
    );
  });

  it('is open where the lesion is, on the surfaces and in the labels at each vertex', () => {
    const codes = labelled(25);
    for (const y of rows) codes[at(103, y, 100)] = 2024;
    const both = { lh: surfaces, rh: surfaces } as TopoFitSurfaces;
    const { atlases, inLesion, structures } = buildAnatomy(codes, t1, both);
    const [desikan] = atlases;
    expect(inLesion!.left).toEqual(Uint8Array.of(1, 0, 0, 0, 0));
    expect([...desikan!.vertexLabels!.left]).toEqual([-2, 24, 24, 24, 24]);
    expect(
      desikan!.meshes
        .filter(({ region }) => region.hemisphere === 'left')
        .map(({ region }) => region.id),
    ).toEqual(['desikan:left:24']);
    expect(structures.map(({ region }) => [region.id, region.voxel_count])).toEqual([
      ['aseg:left:25', 1],
    ]);
    const without = codes.map((code) => (code === 25 ? 1024 : code));
    expect(buildAnatomy(without, t1, both)).not.toHaveProperty('inLesion');
  });
});

describe('the anatomy of a cortex beside a lesion', () => {
  const t1 = new Uint8Array(GRID[0] * GRID[1] * GRID[2]);
  /** A flat cortex of these voxels, 4 mm thick, each labelled by its code beyond mid-thickness: the
   * left hemisphere's on `faces`, the right one's on `right`. */
  const flat = (
    points: [x: number, y: number, code: number][],
    faces: Uint32Array,
    right = points,
  ) => {
    const codes = new Uint16Array(t1.length);
    for (const [x, y, code] of [...points, ...right]) codes[at(x, y, 102)] = code;
    const cortex = (of: typeof points) => {
      const surface = (z: number) =>
        Float32Array.from(of.flatMap(([x, y]) => [128 - x, z - 128, 128 - y]));
      return { white: surface(100), pial: surface(104), faces };
    };
    return buildAnatomy(codes, t1, { lh: cortex(points), rh: cortex(right) } as TopoFitSurfaces);
  };

  it('draws the parcels its vertex labels cut where the wall, the lesion and two parcels meet', () => {
    // Around one vertex of parcel 3: the wall and the lesion on two vertices each, parcel 8 on three.
    const rim = [0, 0, 25, 25, 1008, 1008, 1008];
    const points = rim.map((code, n): [number, number, number] => [
      Math.round(100 + 30 * Math.cos((2 * Math.PI * n) / 7)),
      Math.round(100 + 30 * Math.sin((2 * Math.PI * n) / 7)),
      code,
    ]);
    const { atlases, envelopes } = flat(
      [[100, 100, 1003], ...points],
      Uint32Array.from(rim.flatMap((_, n) => [0, 1 + n, 1 + ((n + 1) % 7)])),
    );
    expect([...atlases[0]!.vertexLabels!.left]).toEqual([3, -1, -1, -2, -2, 8, 8, 8]);
    expect(() => checkRibbonCut(atlases[0]!, envelopes)).not.toThrow();
  });

  it('counts the cortex without a parcel over the pial area outside the lesion', () => {
    // Three triangles of 200, 400 and 600 mm²: the wall's, the lesion's and a parcel's.
    const triangle = (y: number, height: number, code: number): [number, number, number][] => [
      [100, y, code],
      [120, y, code],
      [100, y + height, code],
    ];
    const { unparcelled } = flat(
      [...triangle(20, 20, 0), ...triangle(60, 40, 25), ...triangle(120, 60, 1003)],
      Uint32Array.from({ length: 9 }, (_, n) => n),
    );
    expect(unparcelled!.left).toBeCloseTo(200 / 800, 6);
  });

  it('marks the regions it touches, and those with cortex within 10 mm of it', () => {
    // Rows of the surface 6 mm apart from the lesion's: parcels 3, 8, then 9, whose last vertex is 26 mm away.
    const { atlases } = flat(
      [
        [100, 100, 25],
        [100, 106, 1003],
        [106, 106, 1003],
        [100, 109, 1008],
        [106, 130, 1008],
        [100, 126, 1009],
      ],
      Uint32Array.of(0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5),
      [
        [50, 200, 2003],
        [55, 200, 2003],
        [50, 205, 2003],
        [55, 205, 2003],
        [50, 210, 2003],
        [55, 210, 2003],
      ],
    );
    const reach = Object.fromEntries(
      atlases[0]!.meshes.map(({ region }) => [region.id, region.lesion]),
    );
    expect(reach['desikan:left:3']).toBe('touches');
    expect(reach['desikan:left:8']).toBe('near');
    expect(reach['desikan:right:3']).toBeUndefined();
  });

  it('gives a hemisphere no mean thickness where all its cortex is within 10 mm of the lesion', () => {
    const { thickness } = flat(
      [
        [100, 100, 25],
        [105, 100, 1003],
        [100, 105, 1003],
      ],
      Uint32Array.of(0, 1, 2),
      [
        [50, 200, 2003],
        [55, 200, 2003],
        [50, 205, 2003],
      ],
    );
    expect(thickness!.hemispheres).toEqual({
      left: { mean_mm: null, vertices: 0 },
      right: { mean_mm: 4, vertices: 3 },
    });
  });
});

describe('a cortex meshed around a lesion', () => {
  // A hemisphere as above, a 6-voxel cube of its outer corner taken by the lesion.
  const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
  for (let z = 94; z < 114; z++)
    for (let y = 94; y < 114; y++)
      for (let x = 94; x < 114; x++) {
        const white = [x, y, z].every((v) => v >= 96 && v < 112);
        const taken = [x, y, z].every((v) => v >= 108);
        codes[at(x, y, z)] = taken ? 25 : white ? 2 : 1003;
        codes[at(x + 46, y, z)] = white ? 41 : 2003;
      }

  /** How many vertices lie in the lesion's outer corner, 3 voxels or more from its edges. */
  const inside = (positions: Float32Array) => {
    let count = 0;
    for (let v = 0; v < positions.length; v += 3) {
      const [x, y, z] = [
        128 - 1000 * positions[v]!,
        128 - 1000 * positions[v + 1]!,
        128 - 1000 * positions[v + 2]!,
      ];
      if (x > 111 && y > 111 && z > 111) count++;
    }
    return count;
  };

  it('leaves its surface open there, and draws the lesion as a structure of its voxels', () => {
    const { atlases, structures } = buildAnatomy(codes, new Uint8Array(codes.length));
    const [desikan] = atlases;
    expect(desikan!.meshes.map(({ region }) => region.id)).toEqual([
      'desikan:left:3',
      'desikan:right:3',
    ]);
    expect(structures.map(({ region }) => region.id)).toEqual(['aseg:left:25']);
    expect(structures[0]!.region.voxel_count).toBe(6 ** 3);
    const [left] = desikan!.meshes;
    expect(inside(left!.positions)).toBe(0);
    expect(inside(structures[0]!.positions)).toBeGreaterThan(0);
  });

  it('encloses it in the hemisphere’s surface where it lies in the cerebrum, not in the brainstem', () => {
    // A brainstem below the hemisphere, 4 voxels of it across taken by a second piece of the lesion.
    const withStem = codes.slice();
    for (let z = 100; z < 110; z++)
      for (let y = 160; y < 180; y++)
        for (let x = 100; x < 110; x++) {
          const taken = [x, y - 65, z].every((v) => v >= 103 && v < 107);
          withStem[at(x, y, z)] = taken ? 25 : 16;
        }
    const { envelopes, structures } = buildAnatomy(withStem, new Uint8Array(codes.length));
    const { positions } = envelopes.find(
      ({ hemisphere, boundary }) => hemisphere === 'left' && boundary === 'pial',
    )!;
    // The pial surface reaches the lesion's outer corner, which the cortex left does not.
    expect(inside(positions)).toBeGreaterThan(0);
    // None reaches the brainstem, from row 160: y is superior, in metres.
    for (const envelope of envelopes)
      expect(Math.min(...envelope.positions.filter((_, c) => c % 3 === 1))).toBeGreaterThan(
        (128 - 120) / 1000,
      );
    expect(structures.find(({ region }) => region.id === 'aseg:left:25')!.region.voxel_count).toBe(
      6 ** 3 + 4 ** 3,
    );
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
