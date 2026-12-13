import { expect, test } from 'vitest';
import { readRepoJson } from '../../../../test/repo.ts';
import { readModel } from './test-support.ts';
import type { Manifest } from '../../types/index.ts';
import { parseDonors, parsePlate } from './donor-sections.ts';
import {
  plateChoices,
  matchingPlates,
  commonField,
  plateWindow,
  pickPoint,
  panCentre,
  mark,
  spanMm,
  sectionLength,
} from './donor-pair.ts';

const base = 'public/histology/nextbrain-donors/';
const donors = parseDonors(readRepoJson(base + 'index.json'));
const sections = (brain: string) => readModel<Manifest>(brain + '/manifest.json').regions;
const choices = plateChoices(sections('cdmd'), donors, 'fr');
const red = parsePlate(readRepoJson(base + '385.json'), 385);
const small = { ...red, pixels: 1000, field_mm: 20 };
const large = { ...red, pixels: 800, field_mm: 64 };

test('the donor directory rejects numbers outside the five donors and agrees with published records', () => {
  for (const bad of [0, 6, 2.5, '3', null])
    expect(() => parseDonors({ plates: { 385: bad } })).toThrow(/donor/);
  expect(donors.get(385)).toBe(red.donor);
  expect(donors.get(79)).toBe(parsePlate(readRepoJson(base + '79.json'), 79).donor);
});
test('the two atlases list the same donor plates once per code, with neither separate side nor missing label', () => {
  expect(choices).toHaveLength(214);
  expect(choices.filter((c) => c.code === 385).map((c) => c.name)).toEqual(['Noyau rouge']);
  const mni = plateChoices(sections('mni152'), donors, 'en');
  expect(mni).toHaveLength(214);
  expect(new Set(mni.map((c) => c.code))).toEqual(new Set(donors.keys()));
});
test('donor filter, anchor exclusion and token search handle joined labels', () => {
  const matches = matchingPlates(choices, 385, 'noire substance', true, 'fr');
  expect(matches.map((c) => c.code)).toEqual([9001]);
  expect(matchingPlates(choices, 385, '385', false, 'fr')).toHaveLength(0);
  expect(matchingPlates(choices, 385, 'putamen', true, 'fr')).toHaveLength(0);
  expect(matchingPlates(choices, 385, 'putamen', false, 'fr').some((c) => c.code === 79)).toBe(
    true,
  );
});
test('common scale is order independent and never exceeds fourfold on either plate', () => {
  expect(commonField(small, large, -1)).toBe(64);
  expect(commonField(large, small, 2)).toBe(32);
  expect(commonField(small, large, 1)).toBeCloseTo(64 / Math.SQRT2);
  expect(commonField(large, small, 9)).toBe(16);
});
test('equal on-screen spans give equal millimetres at unequal pixel pitches', () => {
  const field = commonField(small, large, 2);
  for (const plate of [small, large]) {
    const view = plateWindow(plate, field, { x: 500, y: 500 });
    const a = pickPoint(view, plate.pixels, 0.25, 0.5)!;
    const b = pickPoint(view, plate.pixels, 0.75, 0.5)!;
    expect(spanMm(plate, a, b)).toBeCloseTo(16);
  }
});
test('a smaller plate is centred and cannot be measured in the margins', () => {
  const view = plateWindow(small, 40, { x: 0, y: -150 });
  expect(view).toEqual({ x: -500, y: -500, width: 2000 });
  expect(pickPoint(view, 1000, 0.5, 0.75)).toEqual({ x: 500, y: 1000 });
  expect(pickPoint(view, 1000, 0.76, 0.5)).toBeNull();
  expect(pickPoint(view, 1000, 0.5, 0.24)).toBeNull();
});
test('panning uses the displayed window and stops at each plate edge', () => {
  const view = plateWindow(large, 16, { x: -10, y: 800 });
  expect(view).toEqual({ x: 0, y: 600, width: 200 });
  const next = panCentre(view, 0.25, -0.5);
  expect(next).toEqual({ x: 150, y: 600 });
  expect(plateWindow(large, 16, next)).toEqual({ x: 50, y: 500, width: 200 });
  expect(pickPoint(view, 800, 1.1, 0.2)).toBeNull();
});
test('an invalid pick keeps the first mark and the third valid pick starts over', () => {
  const a = { x: 25, y: 40 },
    b = { x: 55, y: 80 };
  const first = mark([], a);
  expect(mark(first, null)).toEqual([a]);
  expect(mark(first, b)).toEqual([a, b]);
  expect(mark([a, b], b)).toEqual([b]);
});
test('a 3–4–5 distance is calibrated once in native pixels, preserving sub-tenth lengths', () => {
  const mm = spanMm(red, { x: 100, y: 100 }, { x: 532, y: 676 });
  expect(mm).toBeCloseTo(32.937 / 2, 8);
  expect(sectionLength(mm, 'fr')).toBe('16,5\u202fmm');
  expect(sectionLength(0.035, 'en')).toBe('<0.1\u202fmm');
  expect(sectionLength(0, 'en')).toBe('0.0\u202fmm');
});
