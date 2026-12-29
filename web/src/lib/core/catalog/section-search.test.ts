import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoJson } from '../../../../test/repo.ts';
import type { Language, Manifest } from '../../types/index.ts';
import type { BrainstemIndex, BrainstemLevel } from './brainstem-sections.ts';
import { createCatalog } from './catalog.ts';
import sectionsNamed, { LEVEL_REGIONS, STRUCTURE_LEVELS } from './section-search.ts';
import { asSettings, readModel } from './test-support.ts';

const published = <T>(file: string) =>
  readRepoJson<T>(`public/histology/nextbrain-brainstem/${file}.json`);
const index = published<BrainstemIndex>('index');
const outlined = new Map(
  index.levels.map((level) => [
    level,
    published<BrainstemLevel>(level).structures.map(({ id }) => id),
  ]),
);

const catalogs = {
  cdmd: createCatalog(readModel<Manifest>('cdmd/manifest.json')),
  mni152: createCatalog(readModel<Manifest>('mni152/manifest.json')),
};
function find(query: string, lang: Language = 'en', detail = 'learning', anatomy = 'cdmd') {
  const settings = asSettings({
    lang,
    detail,
    atlas: 'destrieux',
    hemisphere: 'both',
    cortexVisible: true,
    cortexOpacity: 1,
    isolatedRegion: null,
  });
  const groups = catalogs[anatomy as keyof typeof catalogs].groups(settings);
  return sectionsNamed(
    groups.flatMap((group) => group.rows),
    query,
    lang,
  ).results;
}
const structures = (query: string, lang: Language = 'en') =>
  find(query, lang).map(({ structure }) => structure);

test('every published structure opens on a level that outlines it', () => {
  assert.deepEqual(new Set(Object.keys(STRUCTURE_LEVELS)), new Set([...outlined.values()].flat()));
  for (const [structure, level] of Object.entries(STRUCTURE_LEVELS)) {
    assert.ok(outlined.get(level)?.includes(structure), `${structure} on ${level}`);
  }
});

test('every level has a region on screen that shows the sections, in each internal anatomy', () => {
  assert.deepEqual(Object.keys(LEVEL_REGIONS), index.levels);
  for (const key of Object.values(LEVEL_REGIONS).flat()) assert.ok(index.regions[key], key);
  for (const anatomy of Object.keys(catalogs)) {
    for (const detail of ['learning', 'aseg', 'nextbrain']) {
      for (const [structure, name] of [
        ['oculomotor', 'oculomotor nucleus'],
        ['abducens', 'abducens nucleus'],
        ['hypoglossal', 'hypoglossal nucleus'],
        ['gracile', 'gracile nucleus'],
      ] as const) {
        const [found] = find(name, 'en', detail, anatomy);
        assert.equal(found?.structure, structure);
        assert.equal(found.row.visible, true, `${name}, ${detail}, ${anatomy}`);
      }
    }
  }
});

test('a structure is found by its label or another name, in the reader’s language', () => {
  assert.deepEqual(structures('hypoglossal'), ['hypoglossal']);
  assert.deepEqual(structures('nucleus of the hypoglossal nerve'), ['hypoglossal']);
  assert.deepEqual(structures('Nucleus of the solitary tract'), ['solitary']);
  assert.deepEqual(structures('NTS'), ['solitary']);
  assert.deepEqual(structures('spinal trigeminal nucleus'), ['spinal_trigeminal']);
  assert.deepEqual(
    new Set(structures('vestibular nuclei')),
    new Set(['lateral_vestibular', 'medial_vestibular', 'inferior_vestibular']),
  );
  assert.deepEqual(new Set(structures('dorsal column nuclei')), new Set(['gracile', 'cuneate']));
  assert.deepEqual(structures('noyau du nerf hypoglosse', 'fr'), ['hypoglossal']);
  assert.deepEqual(structures('noyau ambigu', 'fr'), ['ambiguus']);
  assert.deepEqual(structures('noyau du faisceau solitaire', 'fr'), ['solitary']);
  assert.deepEqual(structures('hypoglosse'), []);
});

test('a nerve or a tract is not found as its nucleus', () => {
  assert.deepEqual(structures('hypoglossal nerve'), []);
  assert.deepEqual(structures('nerf hypoglosse', 'fr'), []);
  assert.deepEqual(structures('solitary tract'), []);
  assert.deepEqual(structures('the'), []);
});
