import { t } from '../../lib/core/i18n/index.ts';
import { foldForSearch } from '../../lib/core/tracts.ts';
import type { CircuitExplorer } from './circuits-explorer.svelte.ts';

/** The same available maps, in display order, for the list and links from other tabs. */
export function circuitMaps(model: CircuitExplorer, query: string) {
  const { lang } = model;
  const needle = foldForSearch(query.trim(), lang);
  const matches = (text: string) => foldForSearch(text, lang).includes(needle);
  return [
    {
      id: 'visual-field',
      control: model.map,
      open: model.openMap,
      label: t(lang, 'visualField'),
    },
    {
      id: 'body-map',
      control: model.bodyMap,
      open: model.openBodyMap,
      label: t(lang, 'bodyMap'),
    },
    {
      id: 'language-network',
      control: model.languageNetwork,
      open: model.openLanguageNetwork,
      label: t(lang, 'languageNetwork'),
    },
  ].filter(
    ({ control, label }) =>
      control.available && (!needle || matches(label.name) || matches(label.summary)),
  );
}
