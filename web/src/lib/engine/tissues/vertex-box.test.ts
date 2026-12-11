import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
} from 'three';
import { boundVertices } from './vertex-box.ts';

/** A geometry of these positions; `make` builds it again, so each bounding starts from the same. */
function boxes(make: () => BufferGeometry) {
  const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const mine = make();
    boundVertices(mine);
    const mineReported = reported.mock.calls.length;
    reported.mockClear();
    const theirs = make();
    theirs.computeBoundingBox();
    return { mine, theirs, mineReported, theirsReported: reported.mock.calls.length };
  } finally {
    reported.mockRestore();
  }
}

const numbers = ({ boundingBox }: BufferGeometry) => [
  ...boundingBox!.min.toArray(),
  ...boundingBox!.max.toArray(),
];

const plain =
  (values: ArrayLike<number>, itemSize = 3) =>
  () =>
    new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(Float32Array.from(values), itemSize),
    );

test('a geometry is bounded as three bounds it, to the last bit, however its vertices are held', () => {
  // A generator with a fixed seed: the same vertices every run.
  let seed = 0x1b873593;
  const random = () =>
    ((seed = Math.imul(seed ^ (seed >>> 13), 0x5bd1e995) >>> 0) / 2 ** 32) * 2 - 1;
  const scattered = Array.from(
    { length: 3 * 5000 },
    (_, at) => (at % 3 === 1 ? 0.11 : 0.07) * random(),
  );
  const cases: Record<string, () => BufferGeometry> = {
    'plain floats': plain(scattered),
    'one vertex': plain([0.25, -0.5, 0.125]),
    'no vertex': plain([]),
    'zeros of both signs': plain([0, -0, 0, -0, 0, -0, 0, 0, -0]),
    'a vertex that is no number': plain([1, 2, 3, 4, NaN, 6, 7, 8, 9]),
    'a vertex at infinity': plain([1, 2, 3, -Infinity, 5, Infinity]),
    'a list that is not whole vertices': plain([1, 2, 3, 4, 5]),
    'two numbers a vertex': plain([1, 2, 3, 4, 5, 6], 2),
    doubles: () =>
      new BufferGeometry().setAttribute(
        'position',
        new BufferAttribute(Float64Array.from(scattered.slice(0, 300)), 3),
      ),
    'normalised integers': () =>
      new BufferGeometry().setAttribute(
        'position',
        new BufferAttribute(Int16Array.of(-32768, 5, 32767, 12, -7, 0), 3, true),
      ),
    interleaved: () =>
      new BufferGeometry().setAttribute(
        'position',
        new InterleavedBufferAttribute(
          new InterleavedBuffer(Float32Array.of(1, 2, 3, 99, -4, 5, -6, 99), 4),
          3,
          0,
        ),
      ),
    'morphed positions': () => {
      const geometry = plain([0, 0, 0, 1, 1, 1])();
      geometry.morphAttributes['position'] = [
        new BufferAttribute(Float32Array.of(5, -5, 5, 0, 0, 0), 3),
      ];
      return geometry;
    },
  };
  for (const [name, make] of Object.entries(cases)) {
    const { mine, theirs, mineReported, theirsReported } = boxes(make);
    assert.equal(mineReported, theirsReported, `${name}: what three reports`);
    const wanted = numbers(theirs);
    numbers(mine).forEach((value, at) =>
      assert.ok(
        Object.is(value, wanted[at]),
        `${name}: number ${at} is ${value}, not ${wanted[at]}`,
      ),
    );
  }
});

test('a box the geometry already holds is the one written into, as three writes into it', () => {
  const geometry = plain([1, 2, 3, -1, -2, -3])();
  const held = new Box3();
  geometry.boundingBox = held;
  boundVertices(geometry);
  assert.equal(geometry.boundingBox, held);
  assert.deepEqual(numbers(geometry), [-1, -2, -3, 1, 2, 3]);
});
