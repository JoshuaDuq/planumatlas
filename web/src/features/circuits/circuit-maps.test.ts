import { expect, test } from 'vitest';
import type { Language } from '../../lib/types/index.ts';
import { circuitMaps } from './circuit-maps.ts';
import type { CircuitExplorer } from './circuits-explorer.svelte.ts';

/** The three maps of a brain that publishes them all, but for those named. */
function found(query: string, lang: Language = 'en', missing: readonly string[] = []) {
  const control = (id: string) => ({ available: !missing.includes(id), open: false });
  const model = {
    lang,
    map: control('visual-field'),
    bodyMap: control('body-map'),
    languageNetwork: control('language-network'),
  } as unknown as CircuitExplorer;
  return circuitMaps(model, query).map(({ id, match }) => [id, match]);
}

test('a map is found by the other names readers know it by, and says which one matched', () => {
  expect(found('homunculus')).toEqual([['body-map', 'Homunculus']]);
  expect(found('somatotopy')).toEqual([['body-map', 'Somatotopy']]);
  expect(found('retinotop')).toEqual([['visual-field', 'Retinotopy']]);
  expect(found('language map')).toEqual([['language-network', 'Language map']]);
  expect(found('homoncule', 'fr')).toEqual([['body-map', 'Homoncule']]);
  expect(found('retinotopie', 'fr')).toEqual([['visual-field', 'Rétinotopie']]);
  expect(found('carte du langage', 'fr')).toEqual([['language-network', 'Carte du langage']]);
});

test('a map found by its own name or summary gives no other name', () => {
  expect(found('body map')).toEqual([['body-map', null]]);
  expect(found('tongue')).toEqual([['body-map', null]]);
  expect(found('')).toEqual([
    ['visual-field', null],
    ['body-map', null],
    ['language-network', null],
  ]);
});

test('another name matches from the start of a word, and never brings a map the brain lacks', () => {
  expect(found('unculus')).toEqual([]);
  expect(found('homunculus', 'en', ['body-map'])).toEqual([]);
});
