import { afterAll, describe, expect, test, vi } from 'vitest';
import type { Region } from '../../types/index.ts';
import { readHistologyAsset } from '../assets/histology-assets.ts';
import {
  donorCode,
  donorSectionCodes,
  outlineCentre,
  parseIndex,
  parsePlate,
  scaleBarMm,
  type DonorPlate,
} from './donor-sections.ts';

// The index is cached in the module, and the unit files share one module cache (isolate: false):
// this file reads the module afresh and leaves none built on it to the next.
vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});
vi.mock('../assets/histology-assets.ts', () => ({ readHistologyAsset: vi.fn() }));

const PLATE: DonorPlate = {
  donor: 3,
  case: 'P58-16',
  side: 'right',
  block: 32,
  section: 30,
  orientation: 'coronal',
  up: 'S',
  right: 'R',
  pixels: 720,
  field_mm: 16.2,
  outline: 'M1.0,2.0L3.0,4.0L5.0,1.0Z',
};

test('a region is filed under its NextBrain code, either side; other atlases have none', () => {
  const region = (atlas: string, source_label_id: number) =>
    ({ atlas, source_label_id }) as unknown as Region;
  expect(donorCode(region('nextbrain', 385))).toBe(385);
  expect(donorCode(region('nextbrain', 10385))).toBe(385);
  expect(donorCode(region('destrieux', 385))).toBeNull();
  expect(donorCode(null)).toBeNull();
});

test('the index lists positive integer codes', () => {
  expect([...parseIndex({ plates: { '79': 1, '385': 3 } })]).toEqual([79, 385]);
  expect(() => parseIndex({ plates: { 'red-nucleus': 3 } })).toThrow('lists red-nucleus');
  expect(() => parseIndex({})).toThrow('no plates');
});

test('a failed read of the index is not kept: the next call reads it again', async () => {
  const read = vi.mocked(readHistologyAsset);
  read.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(donorSectionCodes()).rejects.toThrow('Failed to fetch');
  read.mockResolvedValueOnce(
    new TextEncoder().encode(JSON.stringify({ plates: { '385': 3 } })).buffer,
  );
  expect([...(await donorSectionCodes())]).toEqual([385]);
  expect(read).toHaveBeenCalledTimes(2);
});

describe('a plate is refused when', () => {
  test.each([
    ['its donor is not one of the five', { donor: 6 }],
    ['its side is unknown', { side: 'both' }],
    ['it names no case', { case: '' }],
    ['its block is not a number', { block: '32' }],
    ['its slice is not a whole number', { section: 30.5 }],
    ['its plane is unknown', { orientation: 'oblique' }],
    ['it has no field', { field_mm: 0 }],
    ['it has no outline', { outline: '' }],
    ['it joins a single label', { joins: [352] }],
  ])('%s', (_, change) => {
    expect(() => parsePlate({ ...PLATE, ...change }, 385)).toThrow(
      'Donor section 385 is malformed',
    );
  });
});

test('a well-formed plate is read as it is, a merged region’s with the labels it joins', () => {
  expect(parsePlate(structuredClone(PLATE), 385)).toEqual(PLATE);
  const nigra = { ...PLATE, joins: [352, 310] };
  expect(parsePlate(structuredClone(nigra), 9001)).toEqual(nigra);
});

test('an outline’s centre is the middle of its box, over all its rings', () => {
  expect(outlineCentre('M1.0,2.0L3.0,4.0L5.0,1.0Z')).toEqual({ x: 3, y: 2.5 });
  expect(
    outlineCentre('M10.0,10.0L20.0,10.0L20.0,20.0ZM100.0,40.0L110.0,40.0L110.0,60.0Z'),
  ).toEqual({ x: 60, y: 35 });
});

test('the scale bar is the shortest listed length at least 22% of the field in view', () => {
  expect(scaleBarMm(16.2)).toBe(5);
  expect(scaleBarMm(8.1)).toBe(2);
  expect(scaleBarMm(4.05)).toBe(1);
  expect(scaleBarMm(400)).toBe(20);
});
