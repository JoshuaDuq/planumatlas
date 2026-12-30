import { expect, test } from 'vitest';
import type { Envelope, ScanAtlas } from './anatomy.ts';
import { IN_LESION } from './lesion/cortex.ts';
import { checkRibbonCut, scanRibbonLabels } from './ribbon-labels.ts';

/** Two triangles a hemisphere, over vertices 0–2 and 3–5. */
const envelope = (hemisphere: 'left' | 'right', boundary: 'pial' | 'white', count: number) =>
  ({
    hemisphere,
    boundary,
    positions: new Float32Array(count * 3),
    index: Uint32Array.of(0, 1, 2, 3, 4, 5),
  }) as Envelope;

const envelopes = (left: number, right = left, white = left) => [
  envelope('left', 'pial', left),
  envelope('left', 'white', white),
  envelope('right', 'pial', right),
  envelope('right', 'white', right),
];

/** A parcel mesh of one triangle over three surface vertices. */
const mesh = (id: string, side: 'left' | 'right', native: number[]) => ({
  region: { id, hemisphere: side },
  index: Uint32Array.of(0, 1, 2),
  native: Uint32Array.from(native),
});

/** Six vertices a hemisphere: on the left label 5 on the first triangle and 9 on the second. */
const atlas = (left: number[], first = mesh('x:left:5', 'left', [0, 1, 2])) =>
  ({
    entry: { id: 'x' },
    meshes: [
      first,
      mesh('x:left:9', 'left', [3, 4, 5]),
      mesh('x:right:-1', 'right', [3, 4, 5]),
      mesh('x:right:7', 'right', [0, 1, 2]),
    ],
    vertexLabels: {
      left: Int16Array.from(left),
      right: Int16Array.of(7, 7, 7, -1, -1, -1),
    },
  }) as unknown as ScanAtlas;

test('indexes each vertex’s region, left then right, the unlabelled ones by their own id', () => {
  const { labels, vertex_counts, region_ids } = scanRibbonLabels(
    atlas([5, 5, 5, 9, 9, 9]),
    envelopes(6),
  );
  expect(region_ids).toEqual(['x:left:5', 'x:left:9', 'x:right:7', 'x:right:-1']);
  expect([...labels]).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  expect(vertex_counts).toEqual({ left: 6, right: 6 });
});

test('refuses labels that do not hold one value per vertex of both envelopes', () => {
  expect(() => scanRibbonLabels(atlas([5, 5, 5, 9, 9, 9]), envelopes(6, 6, 5))).toThrow(
    'x: 6 left labels for 5 vertices of the white envelope',
  );
  expect(() => scanRibbonLabels(atlas([5, 5, 5, 9, 9, 9]), envelopes(6, 7))).toThrow(
    'x: 6 right labels for 7 vertices of the pial envelope',
  );
});

test('a lesion’s vertices are no parcel’s: they have an id of their own, and no parcel drawn is cut there', () => {
  const inLesion = atlas([5, 5, 5, IN_LESION, IN_LESION, IN_LESION]);
  inLesion.meshes.splice(1, 1);
  const { labels, region_ids } = scanRibbonLabels(inLesion, envelopes(6));
  const [, id] = region_ids as [string, string];
  expect([...labels].slice(3, 6)).toEqual([1, 1, 1]);
  expect(inLesion.meshes.map(({ region }) => region.id)).not.toContain(id);
  expect(id).not.toBe('x:left:-1');
  expect(() => checkRibbonCut(inLesion, envelopes(6))).not.toThrow();
  // A parcel still drawn where the lesion took its vertices is refused.
  expect(() =>
    checkRibbonCut(atlas([5, 5, 5, IN_LESION, IN_LESION, IN_LESION]), envelopes(6)),
  ).toThrow('x: the left labels do not cut the parcels drawn');
});

test('refuses labels that do not cut the parcels drawn: another vertex order, or another id', () => {
  expect(() => checkRibbonCut(atlas([5, 5, 5, 9, 9, 9]), envelopes(6))).not.toThrow();
  expect(() => checkRibbonCut(atlas([9, 9, 9, 5, 5, 5]), envelopes(6))).toThrow(
    'x: the left labels do not cut the parcels drawn',
  );
  expect(() =>
    checkRibbonCut(
      atlas([5, 5, 5, 9, 9, 9], mesh('x:left:other', 'left', [0, 1, 2])),
      envelopes(6),
    ),
  ).toThrow('x: the left labels do not cut the parcels drawn');
});
