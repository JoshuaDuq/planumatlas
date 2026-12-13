import assert from 'node:assert/strict';
import { test } from 'vitest';
import { overlapArea, overlapShare } from './comparison-format.ts';

test('positive overlaps below display precision never appear as zero', () => {
  assert.equal(overlapArea(0.0003), '<0.1');
  assert.equal(overlapShare(0.000001), '<0.1');
  assert.equal(overlapShare(0.000001, 'fr'), '<0,1');
  assert.equal(overlapArea(0.08), '<0.1');
  assert.equal(overlapShare(0.0008), '<0.1');
});

test('a second positive overlap keeps the largest share below complete coverage', () => {
  // CDMD right MT spans two Schaefer parcels. The smaller one contains vertex 15044.
  const total = 290.82186527333437;
  const largest = 290.73903622376065 / total;
  assert.equal(overlapShare(largest), '>99.9');
  assert.equal(overlapShare(largest, 'fr'), '>99,9');
  assert.equal(overlapShare(0.0828290495737202 / total), '<0.1');
  assert.equal(overlapShare(0.9994), '99.9');
  assert.equal(overlapShare(1), '100.0');
  assert.equal(overlapShare(1, 'fr'), '100,0');
});

test('0.1 is the first figure shown as itself', () => {
  assert.equal(overlapArea(0.1), '0.1');
  assert.equal(overlapShare(0.001), '0.1');
});

test('zero and finite shares retain locale notation and one decimal, without units', () => {
  assert.equal(overlapArea(0), '0.0');
  assert.equal(overlapArea(25.36, 'fr'), '25,4');
  assert.equal(overlapShare(0.1536), '15.4');
  assert.equal(overlapShare(0.1536, 'fr'), '15,4');
  assert.equal(overlapShare(0), '0.0');
});

test('INSP-27: edge figures round to one decimal and only a positive part below 0.1 is "<0.1"', () => {
  for (const [area, expected] of [
    [-0, '0.0'],
    [0.05, '<0.1'],
    [0.0500001, '<0.1'],
    [0.0999999, '<0.1'],
    [Number.MIN_VALUE, '<0.1'],
    [0.95, '0.9'],
    [1, '1.0'],
    [99.95, '100.0'],
    [100, '100.0'],
    [-1, '−1.0'],
  ] as const) {
    assert.equal(overlapArea(area), expected, `area ${area}`);
  }
  assert.equal(overlapShare(Number.MIN_VALUE / 100), '0.0');
});
