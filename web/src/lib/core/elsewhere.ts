// A search typed in one tab, run against the other tabs' catalogues: each tab that finds
// something is offered under the field as a way on, with the count it would list. Region aliases
// stay nomenclature (destrieux-labels.ts), so a symptom or a tract is found where it is catalogued,
// not as a region.
import { MODES } from '../types/constants.ts';
import type { Explorer, Language } from '../types/index.ts';
import { t } from './i18n/index.ts';
import type { Circuit, CircuitData, Landmark } from './learning/catalog.ts';
import { spellings } from './spellings.ts';
import { foldForSearch } from './tracts.ts';

/** Another tab's matches for the same words. */
export interface Elsewhere {
  mode: Explorer;
  count: number;
  /** How many of the Circuits results are interactive maps. */
  maps?: number;
  /** How many of the Anatomy results are groups of its tree. */
  groups?: number;
}

/** The other tabs that find something, in tab order. Only their counts are computed. */
export function elsewhere(
  from: Explorer,
  counts: Record<Explorer, () => number | Omit<Elsewhere, 'mode'>>,
): Elsewhere[] {
  return MODES.filter((mode) => mode !== from)
    .map((mode) => {
      const result = counts[mode]();
      return typeof result === 'number' ? { mode, count: result } : { mode, ...result };
    })
    .filter(({ count }) => count > 0);
}

type SearchableCircuit = Pick<Circuit, 'name' | 'route' | 'group'> & {
  steps: readonly Pick<Landmark, 'name'>[];
};

/**
 * Keep the first reason to show a circuit: its name, its route, the step index of an unlisted
 * landmark, or the group it is listed under. Hyphens and dashes count as spaces.
 */
export function circuitsMatching<C extends SearchableCircuit>(
  circuits: readonly C[],
  groups: CircuitData['groups'],
  query: string,
  lang: Language,
) {
  const fold = (text: string) => foldForSearch(text, lang).replace(/[-–]/g, ' ').trim();
  const needles = spellings(query).map(fold);
  const results: { circuit: C; match: 'name' | 'route' | 'group' | number }[] = [];
  if (!needles[0]) return results;
  const matches = (text: string) => needles.some((needle) => fold(text).includes(needle));
  const listed = new Set(groups.filter(({ name }) => matches(name[lang])).map(({ id }) => id));
  for (const circuit of circuits) {
    if (matches(circuit.name[lang])) results.push({ circuit, match: 'name' });
    else if (matches(circuit.route[lang])) results.push({ circuit, match: 'route' });
    else {
      const index = circuit.steps.findIndex((step) => matches(step.name[lang]));
      if (index !== -1) results.push({ circuit, match: index });
      else if (listed.has(circuit.group)) results.push({ circuit, match: 'group' });
    }
  }
  return results;
}

/** What an empty list is titled: only this tab found nothing when another one is offered. */
export function noMatchText(
  lang: Language,
  mode: Explorer,
  others: readonly Elsewhere[],
  query: string,
): string {
  const copy = t(lang, 'navigator');
  return others.length
    ? copy.noMatchInTab(query, t(lang, 'workspace').modes[mode])
    : copy.noMatch(query);
}

/** What another tab finds, as it is announced: "Deficits: 5 lesion profiles match “aphasia”". */
export function bridgeText(
  lang: Language,
  { mode, count, maps, groups }: Elsewhere,
  query: string,
): string {
  if (mode === 'functions') return t(lang, 'clinical').functionBridge(count, query);
  if (mode === 'deficits') return t(lang, 'functions').deficitBridge(count, query);
  if (mode === 'circuits' && maps) return t(lang, 'circuits').mapBridge(count - maps, maps, query);
  if (mode === 'anatomy' && groups) {
    return t(lang, 'workspace').groupBridge(groups, count - groups, query);
  }
  return t(lang, 'workspace').bridges[mode](count, query);
}
