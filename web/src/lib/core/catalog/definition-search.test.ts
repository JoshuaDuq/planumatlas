import { expect, test } from 'vitest';
import type { Language, Manifest } from '../../types/index.ts';
import { searchStructures } from '../panels/navigator.ts';
import { createCatalog } from './catalog.ts';
import namedInDefinitions from './definition-search.ts';
import { asSettings, readModel } from './test-support.ts';

const catalog = createCatalog(readModel<Manifest>('cdmd/manifest.json'));
const settings = asSettings({
  atlas: 'destrieux',
  detail: 'learning',
  hemisphere: 'both',
  cortexVisible: true,
  cortexOpacity: 1,
  isolatedRegion: null,
});
const find = (query: string, lang: Language = 'en') =>
  namedInDefinitions(
    searchStructures(catalog.groups({ ...settings, lang }).flatMap((group) => group.rows)),
    query,
    lang,
  ).map(({ sides, sentence }) => ({ id: sides[0]!.region.id, sentence }));

test.each([
  ["wernicke's area", 'en'],
  ['Wernicke', 'en'],
  ['wernicke area', 'en'],
  ['aire de Wernicke', 'fr'],
] as const)('%s finds the planum temporale, with the sentence that names it', (query, lang) => {
  const found = find(query, lang);
  expect(found.map(({ id }) => id)).toContain('destrieux:left:36');
  for (const { sentence } of found) expect(sentence).toMatch(/Wernicke/);
});

test('a term is found as whole words only', () => {
  // The definitions hold “premotor”, never “remotor”; one letter names nothing.
  expect(find('premotor cortex')).not.toEqual([]);
  expect(find('remotor cortex')).toEqual([]);
  expect(find('a')).toEqual([]);
});

test('the regions whose sentence opens with the words come first', () => {
  const sentences = find('visual cortex').map(({ sentence }) => sentence);
  // The lateral geniculate nucleus only projects to it.
  const projection = sentences.findIndex((sentence) => /projects to/.test(sentence));
  expect(sentences[0]).toMatch(/^Visual cortex lies in this region/);
  expect(projection).toBeGreaterThan(0);
});
