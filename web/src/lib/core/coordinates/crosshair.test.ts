import assert from 'node:assert/strict';
import { test } from 'vitest';
import { crosshairThrough } from './crosshair.ts';

const RANGE = [-128, 128] as const;

test('a cut through a point inside the range keeps the point', () => {
  assert.deepEqual(crosshairThrough([30, -10, 20], [1, 0, 0], RANGE), [30, -10, 20]);
  assert.deepEqual(crosshairThrough([30, -10, 20], [0, 1, 0], RANGE), [30, -10, 20]);
});

test('a point beyond the range moves along the normal alone', () => {
  assert.deepEqual(crosshairThrough([200, 5, 7], [1, 0, 0], RANGE), [128, 5, 7]);
  assert.deepEqual(crosshairThrough([-200, 5, 7], [1, 0, 0], RANGE), [-128, 5, 7]);
  // Along (0.6, 0.8, 0) the point lies at 100 mm: brought to 50, it moves by -50 times the normal.
  assert.deepEqual(crosshairThrough([60, 80, 9], [0.6, 0.8, 0], [-50, 50]), [30, 40, 9]);
});

test('RENDER-41 a cut through a point refuses non-finite coordinates or ranges', () => {
  const error = new Error('A cut through a point needs finite coordinates and a finite range.');
  assert.throws(() => crosshairThrough([Infinity, 0, 0], [1, 0, 0], RANGE), error);
  assert.throws(() => crosshairThrough([0, 0, 0], [1, 0, 0], [NaN, 128]), error);
  assert.throws(() => crosshairThrough([0, 0, 0], [1, 0, 0], [-128, NaN]), error);
});
