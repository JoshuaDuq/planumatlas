import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { en, fr } from '../i18n/areas/brainstem-sections.ts';
import {
  brainstemLevelOf,
  parseBrainstemIndex,
  parseBrainstemLevel,
  structureAt,
  type BrainstemLevel,
} from './brainstem-sections.ts';
import { mayHaveDonorTissue } from './donor-region.ts';

const published = (file: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../public/histology/nextbrain-brainstem/${file}`, import.meta.url),
      'utf8',
    ),
  );
const region = (id: string, source_label_id: number | null = null) =>
  ({ id, atlas: id.split(':')[0], source_label_id }) as unknown as Region;

const INDEX = {
  levels: ['midbrain', 'medulla'],
  regions: {
    'learning:medulla': 'medulla',
    'nextbrain:384': 'midbrain',
    'aseg:midline:16': 'midbrain',
  },
};
const LEVEL: BrainstemLevel = {
  donor: 3,
  case: 'P58-16',
  side: 'right',
  block: 39,
  section: 6,
  pixels: 1440,
  field_mm: 15.9,
  structures: [{ id: 'hypoglossal', outline: 'M1.0,2.0L3.0,4.0L5.0,1.0Z', at: [2, 2] }],
};

test('either side of a region opens on its level; a region that is not listed has none', () => {
  expect(brainstemLevelOf(region('learning:left:medulla'), INDEX)).toBe('medulla');
  expect(brainstemLevelOf(region('learning:right:medulla'), INDEX)).toBe('medulla');
  expect(brainstemLevelOf(region('nextbrain:left:384', 384), INDEX)).toBe('midbrain');
  expect(brainstemLevelOf(region('nextbrain:right:10384', 10384), INDEX)).toBe('midbrain');
  expect(brainstemLevelOf(region('aseg:midline:16', 16), INDEX)).toBe('midbrain');
  expect(brainstemLevelOf(region('learning:left:pons'), INDEX)).toBeNull();
  expect(brainstemLevelOf(null, INDEX)).toBeNull();
});

test('a malformed index or level is refused', () => {
  expect(parseBrainstemIndex(INDEX)).toBe(INDEX);
  expect(() => parseBrainstemIndex({ ...INDEX, levels: [] })).toThrow('malformed');
  expect(() => parseBrainstemIndex({ ...INDEX, regions: { 'learning:pons': 'pons' } })).toThrow(
    'malformed',
  );
  expect(parseBrainstemLevel(LEVEL, 'medulla')).toBe(LEVEL);
  for (const broken of [
    null,
    { ...LEVEL, donor: 6 },
    { ...LEVEL, side: 'both' },
    { ...LEVEL, field_mm: 0 },
    { ...LEVEL, structures: [] },
    { ...LEVEL, structures: [{ ...LEVEL.structures[0], outline: '' }] },
    { ...LEVEL, structures: [{ ...LEVEL.structures[0], at: [2, 1441] }] },
  ])
    expect(() => parseBrainstemLevel(broken, 'medulla')).toThrow('medulla is malformed');
});

test('the smallest structure that holds a point is the one there, and a hole belongs to none', () => {
  const square = (from: number, to: number) =>
    `M${from},${from}L${to},${from}L${to},${to}L${from},${to}Z`;
  const structures = [
    { id: 'small', outline: square(10, 20), at: [15, 15] },
    { id: 'large', outline: square(0, 100) + square(40, 60), at: [30, 30] },
  ] as BrainstemLevel['structures'];
  for (const listed of [structures, structures.toReversed()]) {
    expect(structureAt(listed, 15, 15)).toBe('small');
    expect(structureAt(listed, 30, 30)).toBe('large');
    expect(structureAt(listed, 50, 50)).toBeNull();
    expect(structureAt(listed, 120, 15)).toBeNull();
  }
});

test('the number of every published structure stands on that structure', () => {
  for (const id of parseBrainstemIndex(published('index.json')).levels)
    for (const structure of parseBrainstemLevel(published(`${id}.json`), id).structures)
      expect(structureAt([structure], structure.at[0] + 0.5, structure.at[1] + 0.5)).toBe(
        structure.id,
      );
});

test('every published level and structure is named in both languages', () => {
  const index = parseBrainstemIndex(published('index.json'));
  for (const copy of [en, fr])
    for (const id of index.levels) {
      expect(copy.levels[id], id).toBeTruthy();
      for (const structure of parseBrainstemLevel(published(`${id}.json`), id).structures)
        expect(copy.structures[structure.id], structure.id).toBeTruthy();
    }
});

test('every region with brainstem sections asks for its donor tissue; a cortical region does not', () => {
  for (const key of Object.keys(parseBrainstemIndex(published('index.json')).regions)) {
    const [atlas, name] = key.split(/:(.*)/);
    const id = atlas === 'learning' && name !== 'caudal-medulla' ? `learning:left:${name}` : key;
    expect(mayHaveDonorTissue(region(id)), id).toBe(true);
  }
  expect(mayHaveDonorTissue(region('learning:left:red-nucleus'))).toBe(false);
  expect(mayHaveDonorTissue(region('destrieux:left:29'))).toBe(false);
  expect(mayHaveDonorTissue(null)).toBe(false);
});
