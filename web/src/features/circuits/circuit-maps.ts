import { startsAWord } from '../../lib/core/catalog/catalog.ts';
import { t } from '../../lib/core/i18n/index.ts';
import { foldForSearch } from '../../lib/core/tracts.ts';
import type { Language } from '../../lib/types/index.ts';
import type { CircuitExplorer } from './circuits-explorer.svelte.ts';

/** Other names readers search a map by. The list prints the one that matched, as its reason. */
const SEARCH_WORDS: Record<
  'visual-field' | 'body-map' | 'language-network',
  Record<Language, readonly string[]>
> = {
  'visual-field': {
    en: ['Retinotopy', 'Retinotopic map'],
    fr: ['Rétinotopie', 'Carte rétinotopique'],
  },
  'body-map': {
    en: ['Homunculus', 'Somatotopy', 'Somatotopic map'],
    fr: ['Homoncule', 'Homunculus', 'Somatotopie', 'Carte somatotopique'],
  },
  'language-network': {
    en: ['Language map'],
    fr: ['Carte du langage'],
  },
};

/**
 * The same available maps, in display order, for the list and links from other tabs. `match` is the
 * other name a search found a map by, null when its own name or summary has the words.
 */
export function circuitMaps(model: CircuitExplorer, query: string) {
  const { lang } = model;
  const needle = foldForSearch(query.trim(), lang);
  return [
    {
      id: 'visual-field' as const,
      control: model.map,
      open: model.openMap,
      label: t(lang, 'visualField'),
    },
    {
      id: 'body-map' as const,
      control: model.bodyMap,
      open: model.openBodyMap,
      label: t(lang, 'bodyMap'),
    },
    {
      id: 'language-network' as const,
      control: model.languageNetwork,
      open: model.openLanguageNetwork,
      label: t(lang, 'languageNetwork'),
    },
  ].flatMap((map) => {
    if (!map.control.available) return [];
    const named = [map.label.name, map.label.summary].some((text) =>
      foldForSearch(text, lang).includes(needle),
    );
    const match = named
      ? null
      : SEARCH_WORDS[map.id][lang].find((word) => startsAWord(foldForSearch(word, lang), needle));
    return match === undefined ? [] : [{ ...map, match }];
  });
}
