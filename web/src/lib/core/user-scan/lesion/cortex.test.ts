import { describe, expect, it } from 'vitest';
import type { Dims } from '../mesh.ts';
import { lesionDistance, lesionSystems, takeCutOff, withoutHindbrainLesion } from './cortex.ts';
import type { Point } from './lesion-test-support.ts';

describe('lesionDistance', () => {
  const dims: Dims = [20, 8, 16];
  const at = (i: number, j: number, k: number) => i + dims[0] * (j + dims[1] * k);

  it('is each voxel’s distance from the nearest lesion of either side, up to 10 mm', () => {
    // FreeSurferColorLUT's Left-Lesion and Right-Lesion, among a left thalamus.
    const codes = new Uint16Array(20 * 8 * 16).fill(10);
    codes[at(2, 1, 1)] = 25;
    codes[at(17, 1, 1)] = 57;
    const distance = lesionDistance(codes, dims)!;
    expect(distance[at(2, 1, 1)]).toBe(0);
    expect(distance[at(17, 1, 1)]).toBe(0);
    expect(distance[at(5, 5, 1)]).toBe(5);
    expect(distance[at(16, 3, 3)]).toBe(3);
    expect(distance[at(2, 1, 10)]).toBe(9);
    expect(distance[at(2, 1, 15)]).toBe(10);
  });

  it('is null where the labels hold no lesion', () => {
    expect(lesionDistance(new Uint16Array(20 * 8 * 16).fill(10), dims)).toBeNull();
  });
});

describe('withoutHindbrainLesion', () => {
  const dims: Dims = [12, 12, 12];
  const at = (i: number, j: number, k: number) => i + dims[0] * (j + dims[1] * k);
  // FreeSurferColorLUT's Left-Lesion and Right-Lesion.
  const [LEFT, RIGHT] = [25, 57];
  const [WHITE, UNLABELLED] = [2, 0];
  /** Labels of `around` alone but for rows of voxels along i, each from `from` with its codes. */
  const labels = (around: number, ...rows: [from: Point, codes: number[]][]) => {
    const codes = new Uint16Array(12 ** 3).fill(around);
    for (const [from, row] of rows) codes.set(row, at(...from));
    return codes;
  };

  it('removes a piece in the brainstem or cerebellum, and keeps one in the cerebrum', () => {
    for (const code of [7, 8, 16, 46, 47]) {
      const codes = labels(code, [
        [4, 5, 5],
        [LEFT, RIGHT, RIGHT],
      ]);
      expect([...withoutHindbrainLesion(codes, dims)], `${code}`).toEqual([
        ...labels(code, [
          [4, 5, 5],
          [UNLABELLED, UNLABELLED, UNLABELLED],
        ]),
      ]);
      expect(codes[at(4, 5, 5)]).toBe(LEFT);
    }
    const cerebral = labels(WHITE, [
      [4, 5, 5],
      [LEFT, LEFT, LEFT],
    ]);
    expect([...withoutHindbrainLesion(cerebral, dims)]).toEqual([...cerebral]);
  });

  it('goes by the side most of a piece’s surface touches, unlabelled voxels aside', () => {
    // A voxel with its two neighbours along i and one along j; the other three are unlabelled.
    const [BRAINSTEM, LESION] = [16, LEFT];
    const between = (before: number, after: number, below: number) =>
      withoutHindbrainLesion(
        labels(
          UNLABELLED,
          [
            [4, 5, 5],
            [before, LESION, after],
          ],
          [[5, 6, 5], [below]],
        ),
        dims,
      )[at(5, 5, 5)];
    expect(between(BRAINSTEM, WHITE, BRAINSTEM)).toBe(UNLABELLED);
    expect(between(BRAINSTEM, WHITE, WHITE)).toBe(LESION);
    expect(between(BRAINSTEM, WHITE, UNLABELLED)).toBe(LESION);
    expect(between(BRAINSTEM, UNLABELLED, UNLABELLED)).toBe(UNLABELLED);
    // The fourth ventricle and the CSF lie beside a cavity of either.
    for (const fluid of [15, 24]) {
      expect(between(BRAINSTEM, fluid, fluid), `${fluid}`).toBe(UNLABELLED);
      expect(between(WHITE, fluid, fluid), `${fluid}`).toBe(LESION);
    }
  });

  it('decides each piece by itself', () => {
    const codes = labels(8);
    codes.fill(WHITE, at(0, 0, 6));
    codes[at(5, 5, 2)] = codes[at(5, 5, 9)] = RIGHT;
    const out = withoutHindbrainLesion(codes, dims);
    expect([out[at(5, 5, 2)], out[at(5, 5, 9)]]).toEqual([UNLABELLED, RIGHT]);
  });

  it('gives labels without a lesion back as they are', () => {
    const codes = labels(8);
    expect(withoutHindbrainLesion(codes, dims)).toBe(codes);
  });

  it('names the hindbrain structure each side’s lesion lies in, and none for the cerebrum', () => {
    const lesion: [from: Point, codes: number[]] = [
      [4, 5, 5],
      [LEFT, LEFT],
    ];
    for (const [code, system] of [
      [7, 'Cerebellum'],
      [8, 'Cerebellum'],
      [16, 'Brainstem'],
      [46, 'Cerebellum'],
      [47, 'Cerebellum'],
    ] as const)
      expect([...lesionSystems(labels(code, lesion), dims)], `${code}`).toEqual([[LEFT, system]]);
    expect(lesionSystems(labels(WHITE, lesion), dims).size).toBe(0);
    expect(lesionSystems(labels(8), dims).size).toBe(0);
  });

  it('goes by where most of a side’s lesion lies when its pieces are apart', () => {
    const codes = labels(8);
    codes.fill(WHITE, at(0, 0, 6));
    codes.set([LEFT, LEFT, LEFT], at(4, 5, 9));
    codes[at(5, 5, 2)] = LEFT;
    codes.set([RIGHT, RIGHT], at(8, 5, 2));
    codes[at(9, 5, 9)] = RIGHT;
    expect([...lesionSystems(codes, dims)]).toEqual([[RIGHT, 'Cerebellum']]);
  });
});

describe('takeCutOff', () => {
  /** A strip of cortex two vertices wide: vertices 2c and 2c + 1 are its column c. */
  function strip(columns: number) {
    const faces: number[] = [];
    for (let c = 0; c + 1 < columns; c++)
      faces.push(2 * c, 2 * c + 1, 2 * c + 2, 2 * c + 1, 2 * c + 3, 2 * c + 2);
    return Uint32Array.from(faces);
  }
  /** The columns the lesion holds once it has taken what it cuts off. */
  function taken(columns: number, lesion: readonly number[]) {
    const inLesion = new Uint8Array(2 * columns);
    for (const c of lesion) inLesion.fill(1, 2 * c, 2 * c + 2);
    takeCutOff(strip(columns), inLesion);
    return Array.from({ length: columns }, (_, c) => c).filter(
      (c) => inLesion[2 * c] && inLesion[2 * c + 1],
    );
  }

  it('gives the lesion a piece under 1% of the hemisphere’s vertices, and leaves one of 1%', () => {
    // Of 2,000 vertices, 9 columns hold 18 and 10 hold 20.
    expect(taken(1000, [9])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(taken(1000, [10])).toEqual([10]);
  });

  it('takes each small piece between two parts of the lesion, and no larger one', () => {
    expect(taken(1000, [500, 503, 520])).toEqual([500, 501, 502, 503, 520]);
    expect(taken(1000, [500, 503, 510])).toEqual([
      500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510,
    ]);
  });

  it('leaves small cortex joined to the rest beside the lesion by one edge', () => {
    // The lesion takes one vertex of column 3, so columns 0 to 2 stay joined through the other.
    const inLesion = new Uint8Array(2000);
    inLesion[6] = 1;
    takeCutOff(strip(1000), inLesion);
    expect(inLesion.reduce((sum, value) => sum + value, 0)).toBe(1);
  });
});
