import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoJson } from '../../../../test/repo.ts';
import type { Language, Manifest } from '../../types/index.ts';
import { brainstemKey, type BrainstemIndex } from './brainstem-sections.ts';
import { createCatalog } from './catalog.ts';
import sectionsNamed, { STRUCTURE_LEVELS } from './section-search.ts';
import { asSettings, readModel } from './test-support.ts';

const published = <T>(file: string) =>
  readRepoJson<T>(`public/histology/nextbrain-brainstem/${file}.json`);
const index = published<BrainstemIndex>('index');
const { plates } = readRepoJson<{
  plates: Record<string, { structures: Record<string, { area_mm2: number }> }>;
}>('data/brainstem-sections.json');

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

test('every structure opens on the level where its outline is largest', () => {
  const largest: Record<string, { level: string; area: number }> = {};
  for (const [level, { structures }] of Object.entries(plates)) {
    for (const [structure, { area_mm2: area }] of Object.entries(structures)) {
      if (area > (largest[structure]?.area ?? 0)) largest[structure] = { level, area };
    }
  }
  assert.deepEqual(
    { ...STRUCTURE_LEVELS },
    Object.fromEntries(Object.entries(largest).map(([structure, { level }]) => [structure, level])),
  );
});

test('every level selects its part of the brainstem, on screen in each internal anatomy', () => {
  // By level: a structure that opens it, and the regions selected. 384, 580 and 662 are what
  // NextBrain leaves of the midbrain, pons and medulla. It borrows the caudal medulla of the
  // teaching set, and aseg has one brainstem.
  const expected: Record<string, [name: string, learning: string, nextbrain: string]> = {
    'superior-colliculus': ['oculomotor nucleus', 'learning:midbrain', 'nextbrain:384'],
    'rostral-pons': ['lateral lemniscus', 'learning:pons', 'nextbrain:580'],
    trigeminal: ['motor trigeminal nucleus', 'learning:pons', 'nextbrain:580'],
    'abducens-facial': ['abducens nucleus', 'learning:pons', 'nextbrain:580'],
    pontomedullary: ['ventral cochlear nucleus', 'learning:medulla', 'nextbrain:662'],
    'open-medulla': ['hypoglossal nucleus', 'learning:medulla', 'nextbrain:662'],
    'dorsal-column-nuclei': [
      'gracile nucleus',
      'learning:caudal-medulla',
      'learning:caudal-medulla',
    ],
  };
  assert.deepEqual(Object.keys(expected), index.levels);
  for (const anatomy of Object.keys(catalogs)) {
    for (const [level, [name, learning, nextbrain]] of Object.entries(expected)) {
      for (const [detail, region] of Object.entries({
        learning,
        nextbrain,
        aseg: 'aseg:midline:16',
      })) {
        const said = `${name}, ${detail}, ${anatomy}`;
        const [found] = find(name, 'en', detail, anatomy);
        assert.equal(found?.level, level, said);
        assert.equal(brainstemKey(found.row.region), region, said);
        assert.equal(found.row.visible, true, said);
        assert.ok(index.regions[region], region);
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

test('a level is found by its name and opens with no structure marked', () => {
  const named = (query: string, lang: Language = 'en') =>
    find(query, lang).map(({ level, structure, label, exact }) => [level, structure, label, exact]);
  assert.deepEqual(named('open medulla'), [['open-medulla', null, 'Open medulla', true]]);
  assert.deepEqual(named('pontomedullary junction'), [
    ['pontomedullary', null, 'Pontomedullary junction', true],
  ]);
  assert.deepEqual(named('bulbe ouvert', 'fr'), [
    ['open-medulla', null, 'Bulbe rachidien ouvert', false],
  ]);
  assert.deepEqual(named('jonction pontomédullaire', 'fr'), [
    ['pontomedullary', null, 'Jonction pontomédullaire', true],
  ]);
  assert.deepEqual(
    find('pons').map(({ level }) => level),
    ['rostral-pons', 'trigeminal', 'abducens-facial'],
  );
  assert.equal(find('open medulla')[0]!.place, 'Brainstem level');
  assert.equal(brainstemKey(find('open medulla')[0]!.row.region), 'learning:medulla');
});

test('a level named after the structures found is not listed beside them', () => {
  assert.deepEqual(structures('facial nucleus'), ['facial']);
  assert.deepEqual(structures('abducens'), ['abducens']);
});

test('the substantia nigra and the inferior olive have in French the names of the rest of the atlas', () => {
  assert.deepEqual(
    find('substance noire', 'fr').map(({ label }) => label),
    ['Substance noire'],
  );
  for (const query of ['substantia nigra', 'locus niger']) {
    assert.deepEqual(structures(query, 'fr'), ['substantia_nigra'], query);
  }
  for (const query of ['olive inférieure', 'noyau olivaire inférieur principal']) {
    assert.deepEqual(
      find(query, 'fr').map(({ label }) => label),
      ['Olive inférieure, noyau principal'],
      query,
    );
  }
});

test('a nerve or a tract is not found as its nucleus', () => {
  assert.deepEqual(structures('hypoglossal nerve'), []);
  assert.deepEqual(structures('nerf hypoglosse', 'fr'), []);
  assert.deepEqual(structures('solitary tract'), []);
  assert.deepEqual(structures('the'), []);
});
