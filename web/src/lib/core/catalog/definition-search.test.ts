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

const sourceName = (id: string) => catalog.get(id)!.region.source_name;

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

test.each([
  ['visual cortex', 'en', 'calcarine'],
  ['auditory cortex', 'en', 'G_temp_sup-G_T_transv'],
  ['motor cortex', 'en', 'G_precentral'],
  ['somatosensory cortex', 'en', 'G_postcentral'],
  ['cortex visuel', 'fr', 'calcarine'],
  ['cortex auditif', 'fr', 'G_temp_sup-G_T_transv'],
  ['cortex moteur', 'fr', 'G_precentral'],
  ['cortex somatosensoriel', 'fr', 'G_postcentral'],
] as const)('%s finds the region of the primary area first', (query, lang, source) => {
  expect(sourceName(find(query, lang)[0]!.id)).toContain(source);
});

test('a cortex is looked for in the cortex before the structures connected with it', () => {
  const kinds = find('prefrontal cortex').map(({ id }) => catalog.get(id)!.region.kind);
  // Crus II and the corpus callosum only connect with it.
  expect(kinds).toContain('structure');
  expect(kinds.lastIndexOf('cortex')).toBeLessThan(kinds.indexOf('structure'));
});

test('a term that names no cortex keeps the order in which the sentences name it', () => {
  const found = find('reward');
  // The nucleus accumbens before the cingulate gyrus, which names reward later.
  expect(catalog.get(found[0]!.id)!.region.kind).toBe('structure');
});

test('a tract named in a connection finds the region it connects', () => {
  const found = find('uncinate fasciculus').find(({ id }) => id === 'destrieux:left:44');
  expect(found?.sentence).toBe(
    'The uncinate fasciculus connects the temporal pole with the orbital gyri.',
  );
});
