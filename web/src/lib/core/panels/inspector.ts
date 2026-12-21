import type { Explorer, Language, Region } from '../../types/index.ts';
import { count } from '../format.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';

/**
 * What the inspector shows when a region is or is not selected.
 *
 * The empty anatomy panel is a hint. It does not repeat atlas, surface,
 * hemisphere or cut — those belong to the View and Sections tasks.
 */
export function inspectorEmptyChrome({
  selectedRegion,
  explorer,
}: {
  selectedRegion: Region | null;
  explorer: Explorer;
}) {
  const hasRegion = Boolean(selectedRegion);
  const quiet = !hasRegion && explorer !== 'anatomy';
  return {
    hideTitle: !hasRegion,
    hideHint: quiet,
    hideFacts: !hasRegion,
    hideActions: !hasRegion,
  };
}

/** A learning-atlas union can carry fifty source ids; past this many they are counted. */
const MAX_LISTED_SOURCE_IDS = 8;

export interface SourceLabel {
  atlas: string;
  ids: string | null;
  stacked: boolean;
  /** The complete id list, when the row counts them instead of listing them. */
  all?: string;
}

/**
 * The source label row: the source atlas, then its label ids in the code voice. Two ids
 * share the label's line; a longer list, or a reference with no id, takes the line under it.
 */
export function sourceLabel(
  region: Pick<Region, 'source_atlas' | 'source_label_id' | 'source_label_ids'> & {
    atlas: string;
  },
  lang: Language,
): SourceLabel {
  const ids = region.source_label_ids;
  const sourceAtlas = atlasSwitchLabel(region.source_atlas ?? region.atlas, lang);
  if (!ids && region.source_label_id == null) {
    const atlases: Record<string, string | undefined> = t(lang, 'atlases');
    return { atlas: atlases[region.atlas] ?? sourceAtlas, ids: null, stacked: true };
  }
  if (!ids) return { atlas: sourceAtlas, ids: String(region.source_label_id), stacked: false };
  if (ids.length > MAX_LISTED_SOURCE_IDS) {
    return {
      atlas: `${sourceAtlas} · ${count(ids.length, 'label', lang)}`,
      ids: null,
      stacked: false,
      all: ids.join(', '),
    };
  }
  return { atlas: sourceAtlas, ids: ids.join(', '), stacked: ids.length > 2 };
}

/** How many names a closed section gives; opened, it lists them all. */
const NAMES_SHOWN = 2;

/**
 * A closed section's value: its first names, then how many it lists where that is more.
 * Names that hold commas themselves are parted by another `separator`. Null with nothing to name.
 */
export function namesValue(names: readonly string[], separator = ', '): string | null {
  if (!names.length) return null;
  const named = names.slice(0, NAMES_SHOWN).join(separator);
  return names.length > NAMES_SHOWN ? `${named}\u00a0·\u00a0${names.length}` : named;
}
