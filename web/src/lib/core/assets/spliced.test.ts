import assert from 'node:assert/strict';
import { test } from 'vitest';
import { spliced } from './spliced.ts';

/** The table's numbers, then the layer's own bytes. */
const partOf = (table: number[], own: number[]) =>
  new Uint8Array(Buffer.concat([new Uint8Array(Uint32Array.from(table).buffer), Buffer.from(own)]));

test('BUILD-14 a layer’s shared pieces go back where they were, between its own bytes', () => {
  const shared = Uint8Array.from([10, 11, 12, 13, 14]);
  // Two pieces in a layer of nine bytes: 13 and 14 at 1, then 10, 11 and 12 at 4.
  const part = partOf([2, 9, 1, 3, 2, 4, 0, 3], [1, 2, 3, 4]);
  assert.deepEqual([...spliced(part, shared)], [1, 13, 14, 2, 10, 11, 12, 3, 4]);
});

test('BUILD-14 pieces that touch, start or end a layer go back too', () => {
  const part = partOf([2, 4, 0, 0, 2, 2, 2, 2], []);
  assert.deepEqual([...spliced(part, Uint8Array.from([5, 6, 7, 8]))], [5, 6, 7, 8]);
});
