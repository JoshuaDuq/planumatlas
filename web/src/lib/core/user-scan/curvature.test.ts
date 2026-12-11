import { describe, expect, it } from 'vitest';
import {
  givenSurface,
  OLDER_FOLDER_COLUMNS,
  regionSurface,
  SCAN_SURFACE_COLUMNS,
  SUBJECT_SURFACE_COLUMNS,
  surfaceCurvature,
  type SurfaceCurvature,
} from './curvature.ts';

/**
 * z = a x² + 2b xy + c y² on a 7 × 7 grid of 1 mm centred on vertex 24, every square split along
 * the same diagonal and wound so the normals point up. The grid is symmetric through its centre,
 * so the centre's normal is +z exactly and the quadratic fit there is exact.
 */
function quadraticPatch(a: number, b: number, c: number, rotate = (p: number[]) => p) {
  const positions: number[] = [];
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 7; i++) {
      const [x, y] = [i - 3, j - 3];
      positions.push(...rotate([x, y, a * x * x + 2 * b * x * y + c * y * y]));
    }
  }
  const faces: number[] = [];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 6; i++) {
      const v = j * 7 + i;
      faces.push(v, v + 1, v + 8, v, v + 8, v + 7);
    }
  }
  return surfaceCurvature(Float32Array.from(positions), Uint32Array.from(faces));
}

const CENTRE = 24;

describe('surfaceCurvature', () => {
  it('gives an exact quadratic its principal curvatures, the larger in magnitude first', () => {
    // 2 [[0.1, 0.05], [0.05, −0.3]] has eigenvalues −0.2 ± √0.17.
    const curvature = quadraticPatch(0.1, 0.05, -0.3);
    const [high, low] = [-0.2 - Math.sqrt(0.17), -0.2 + Math.sqrt(0.17)];
    expect(curvature.k1[CENTRE]).toBeCloseTo(high, 5);
    expect(curvature.k2[CENTRE]).toBeCloseTo(low, 5);
    expect(curvature.mean[CENTRE]).toBeCloseTo(-0.2, 5);
    expect(curvature.gaussian[CENTRE]).toBeCloseTo(4 * (0.1 * -0.3 - 0.05 * 0.05), 5);
  });

  it('takes the mean curvature as positive where the surface bends towards its outward normal', () => {
    // A bowl opening along the normal is a sulcus; a dome, a gyral crown.
    expect(quadraticPatch(0.1, 0, 0.1).mean[CENTRE]).toBeCloseTo(0.2, 5);
    expect(quadraticPatch(-0.1, 0, -0.1).mean[CENTRE]).toBeCloseTo(-0.2, 5);
  });

  it('fits in a tangent frame where the normal lies along (1, 1, 1)', () => {
    // Rotates +z onto (1, 1, 1) / √3: there n × (ny, nz, nx) vanishes and FreeSurfer takes n × (ny, −nz, nx).
    const s = 1 / Math.sqrt(3);
    const axes = [
      [1 / Math.sqrt(2), -1 / Math.sqrt(2), 0],
      [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)],
      [s, s, s],
    ];
    const rotate = ([x, y, z]: number[]) =>
      [0, 1, 2].map((k) => x! * axes[0]![k]! + y! * axes[1]![k]! + z! * axes[2]![k]!);
    const curvature = quadraticPatch(0.1, 0.05, -0.3, rotate);
    expect(curvature.mean[CENTRE]).toBeCloseTo(-0.2, 4);
    expect(curvature.gaussian[CENTRE]).toBeCloseTo(4 * (0.1 * -0.3 - 0.05 * 0.05), 4);
  });

  it('takes the extreme height ratios where the fit cannot be solved', () => {
    // Vertex 0 at the origin, its neighbours at (±1, 0, 0.3) and (0, 1, 0): two of the three rows
    // of the fit are the same, so its normal matrix is singular.
    const curvature = surfaceCurvature(
      Float32Array.of(0, 0, 0, 1, 0, 0.3, 0, 1, 0, -1, 0, 0.3),
      Uint32Array.of(0, 1, 2, 0, 2, 3),
    );
    expect(curvature.k1[0]).toBeCloseTo(0.3, 6);
    expect(curvature.k2[0]).toBe(0);
    expect(curvature.mean[0]).toBeCloseTo(0.15, 6);
    expect(curvature.gaussian[0]).toBe(0);
  });

  it('gives every vertex of a closed sphere a negative mean and a positive Gaussian curvature', () => {
    // An octahedron subdivided twice, its vertices pushed onto a sphere of 10 mm.
    let positions = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
    let faces = [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5];
    for (let level = 0; level < 2; level++) {
      const middle = new Map<string, number>();
      const at = (a: number, b: number) => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        if (!middle.has(key)) {
          middle.set(key, positions.length / 3);
          positions.push(
            ...[0, 1, 2].map((k) => (positions[a * 3 + k]! + positions[b * 3 + k]!) / 2),
          );
        }
        return middle.get(key)!;
      };
      const next: number[] = [];
      for (let f = 0; f < faces.length; f += 3) {
        const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
        const [ab, bc, ca] = [at(a, b), at(b, c), at(c, a)];
        next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      }
      faces = next;
    }
    for (let v = 0; v < positions.length; v += 3) {
      const length = Math.hypot(positions[v]!, positions[v + 1]!, positions[v + 2]!);
      for (let k = 0; k < 3; k++) positions[v + k] = (positions[v + k]! / length) * 10;
    }
    const curvature = surfaceCurvature(Float32Array.from(positions), Uint32Array.from(faces));
    expect(curvature.mean.every((h) => h < 0)).toBe(true);
    expect(curvature.gaussian.every((k) => k > 0)).toBe(true);
  });

  it('gives each vertex a third of its triangles’ area', () => {
    const { area } = surfaceCurvature(
      Float32Array.of(0, 0, 0, 2, 0, 0, 0, 3, 0, 2, 3, 0),
      Uint32Array.of(0, 1, 2, 1, 3, 2),
    );
    expect([...area]).toEqual([1, 2, 2, 1]);
  });

  it('refuses a face naming no vertex', () => {
    expect(() =>
      surfaceCurvature(Float32Array.of(0, 0, 0, 1, 0, 0), Uint32Array.of(0, 1, 2)),
    ).toThrow('A face names no vertex');
  });
});

describe('regionSurface', () => {
  // A crown, a saddle, and an ill-conditioned vertex whose k2 (the smallest ratio) exceeds k1 in magnitude.
  const curvature: SurfaceCurvature = {
    mean: Float32Array.of(-0.25, 0.05, -0.5),
    gaussian: Float32Array.of(0.0625, -0.06, -2),
    k1: Float32Array.of(-0.25, 0.3, 1),
    k2: Float32Array.of(-0.25, -0.2, -2),
    area: Float32Array.of(2, 1, 4),
  };

  it('gives aparc.stats’s columns over the region’s vertices alone', () => {
    const columns = regionSurface(curvature, [0, 1]);
    expect(columns.NumVert).toBe(2);
    expect(columns.SurfArea).toBe(3);
    expect(columns.MeanCurv).toBeCloseTo((0.25 * 2 + 0.05 * 1) / 2, 7);
    expect(columns.GausCurv).toBeCloseTo((0.0625 * 2 + 0.06 * 1) / 2, 7);
    // |k1| (|k1| − |k2|) times the area: 0 at the crown, 0.3 × 0.1 at the saddle.
    expect(columns.FoldInd).toBeCloseTo(0.03 / (4 * Math.PI), 7);
    // The positive Gaussian curvature alone.
    expect(columns.CurvInd).toBeCloseTo((0.0625 * 2) / (4 * Math.PI), 7);
  });

  it('gives the vertex count and the area alone from the vertices’ areas', () => {
    expect(regionSurface({ area: curvature.area }, [0, 2])).toEqual({ NumVert: 2, SurfArea: 6 });
  });

  it('counts a folding term below zero where |k2| exceeds |k1|', () => {
    expect(regionSurface(curvature, [2]).FoldInd).toBeCloseTo((4 * 1 * (1 - 2)) / (4 * Math.PI), 7);
  });
});

describe('givenSurface', () => {
  const columns = {
    NumVert: 1150,
    SurfArea: 853.2149,
    MeanCurv: 0.132849,
    GausCurv: 0.028149,
    FoldInd: 12.8449,
    CurvInd: 1.42449,
  };

  it('keeps every column of a subject at the CSV’s decimals', () => {
    expect(givenSurface(columns, SUBJECT_SURFACE_COLUMNS)).toEqual({
      NumVert: 1150,
      SurfArea: 853.21,
      MeanCurv: 0.1328,
      GausCurv: 0.0281,
      FoldInd: 12.84,
      CurvInd: 1.42,
    });
  });

  it('keeps of a scan the white surface’s area alone, the one column that agreed with FreeSurfer', () => {
    expect(givenSurface(columns, SCAN_SURFACE_COLUMNS)).toEqual({ SurfArea: 853.21 });
  });

  it('keeps of a folder an earlier FreeSurfer wrote the vertex count and the area, without curvature', () => {
    expect(givenSurface(columns, OLDER_FOLDER_COLUMNS)).toEqual({
      NumVert: 1150,
      SurfArea: 853.21,
    });
  });

  it('refuses a subject region without a column', () => {
    expect(() =>
      givenSurface({ NumVert: 1150, SurfArea: 853.21 }, SUBJECT_SURFACE_COLUMNS),
    ).toThrow('MeanCurv was not measured');
  });
});
