import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cutSurface, predicted } from './shared-surface.ts';

// Two triangles on the edge 1-2. Vertex 3 alone has label 1, so the second triangle is cut and the
// first is whole.
//
//   0 --- 1
//    \  /  \
//     2 --- 3
const INDEX = Uint32Array.from([0, 2, 1, 1, 2, 3]);
const LABELS = Uint8Array.from([0, 0, 0, 1]);

test('BUILD-14 a triangle between labels is cut as brain_model cuts it: midpoints, then its centre, two pieces a corner', () => {
  const { edges, mixed, parcels } = cutSurface(INDEX, LABELS, 2);
  // np.unique's order: by the lower end, then the higher.
  assert.deepEqual([...edges], [1, 2, 1, 3, 2, 3]);
  assert.deepEqual([...mixed], [1, 2, 3]);
  // Points 4, 5 and 6 are the midpoints of 1-2, 1-3 and 2-3; 7 is the centre.
  assert.deepEqual([...parcels[0]!.points], [0, 1, 2, 4, 5, 6, 7]);
  assert.deepEqual([...parcels[1]!.points], [3, 5, 6, 7]);
  const named = parcels.map(({ points, triangles }) => [...triangles].map((at) => points[at]));
  assert.deepEqual(named, [
    [0, 2, 1, 1, 4, 7, 1, 7, 5, 2, 6, 7, 2, 7, 4],
    [3, 5, 7, 3, 7, 6],
  ]);
});

test('BUILD-14 a hemisphere of more than 256 parcels is cut by 16-bit labels', () => {
  // As above, with the labels 0 and 1 named 0 and 256, which one byte would hold as one label.
  const { edges, parcels } = cutSurface(INDEX, Uint16Array.from([0, 0, 0, 256]), 257);
  assert.deepEqual([...edges], [1, 2, 1, 3, 2, 3]);
  assert.deepEqual([...parcels[0]!.points], [0, 1, 2, 4, 5, 6, 7]);
  assert.deepEqual([...parcels[256]!.points], [3, 5, 6, 7]);
  assert.deepEqual([...parcels[256]!.triangles], [0, 1, 3, 0, 3, 2]);
});

test('BUILD-14 an added point is predicted from its corners by the kind of value it holds', () => {
  const cut = cutSurface(INDEX, LABELS, 2);
  // partition_vertex_labels: the most frequent code, the lowest where they tie.
  assert.deepEqual([...predicted(Uint8Array.from([9, 7, 4, 7]), cut)], [4, 7, 4, 7]);
  assert.deepEqual([...predicted(Uint8Array.from([9, 7, 4, 5]), cut)], [4, 5, 4, 4]);
  assert.deepEqual([...predicted(Uint16Array.from([0, 10, 20, 60]), cut)], [15, 35, 40, 30]);
  const normals = Int16Array.from([0, 0, 0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767]);
  const [half, third] = [Math.round(32767 / Math.SQRT2), Math.round(32767 / Math.sqrt(3))];
  assert.deepEqual(
    [...predicted(normals, cut)],
    [half, half, 0, half, 0, half, 0, half, half, third, third, third],
  );
  const metres = Float32Array.from([0, 0, 0, 0.001, 0, 0, 0, 0.002, 0, 0, 0, 0.003]);
  assert.deepEqual(
    [...predicted(metres, cut)],
    [0.0005, 0.001, 0, 0.0005, 0, 0.0015, 0, 0.001, 0.0015, 1 / 3000, 2 / 3000, 0.001].map(
      Math.fround,
    ),
  );
});
