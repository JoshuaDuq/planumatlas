import { expect, test } from 'vitest';
import { openingPoint } from './opening.ts';

const at = (centroid_ras_mm: [number, number, number]) => ({ centroid_ras_mm });

test('cuts open midway between the thalami, in whole millimetres', () => {
  const regions = new Map([
    ['aseg:left:10', at([-11.06, -12.23, 24.68])],
    ['aseg:right:49', at([9.46, -12.94, 23.85])],
  ]);
  expect(openingPoint(regions)).toEqual([-1, -13, 24]);
});

test('a brain that describes one thalamus or none opens at the centre of its volume', () => {
  expect(openingPoint(new Map())).toEqual([0, 0, 0]);
  expect(openingPoint(new Map([['aseg:left:10', at([-11, -12, 25])]]))).toEqual([0, 0, 0]);
});
