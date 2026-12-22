import { groupsByLobe } from '../catalog/lobes.ts';
import type { RegionOverlaps } from '../catalog/region-overlaps.ts';
import type { ClinicalCatalog } from '../clinical/catalog.ts';
import type {
  DisplaySettings,
  Hemisphere,
  Language,
  Region,
  SurfaceColor,
} from '../../types/index.ts';
import type { Translated } from '../clinical/types.ts';
import { failureNotice } from '../i18n/errors.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';

/** The display settings a deficit's reveal or a lesson step may change, as the notice compares them. */
export interface RevealSettings {
  cut: boolean;
  isolated: boolean;
  atlas: string;
  colour: SurfaceColor;
  detail: string;
  hemisphere: Hemisphere;
  cortex: boolean;
}

/** The reader's own settings a reveal can change, read before and after it to say which it did. */
export function revealSettings(settings: DisplaySettings): RevealSettings {
  const { atlas, surfaceColor, detail, cutActive, isolatedRegion, hemisphere, cortexVisible } =
    settings;
  return {
    atlas,
    colour: surfaceColor,
    detail,
    cut: cutActive,
    isolated: Boolean(isolatedRegion),
    hemisphere,
    cortex: cortexVisible,
  };
}

/** A published correction, in the reader's language, with its DOI link. */
export interface PublishedCorrection {
  doi: string;
  href: string;
  summary: string;
}

/** A reference's published corrections, in the reader's language, each with its DOI link. */
export function publishedCorrections(
  reference: { corrections?: readonly { doi: string; summary: Translated }[] },
  lang: Language,
): PublishedCorrection[] {
  return (reference.corrections ?? []).map(({ doi, summary }) => ({
    doi: `doi:${doi}`,
    href: `https://doi.org/${doi}`,
    summary: summary[lang],
  }));
}

/** The one side every association in a profile shares, said once under its title; null when they differ. */
export function sharedSide(lateralities: readonly string[]): string | null {
  return lateralities.length > 0 && lateralities.every((side) => side === lateralities[0])
    ? lateralities[0]
    : null;
}

/** Links under an association name their side only when the association's own side does not already. */
export function sideStated(laterality: string, hemispheres: readonly string[]): boolean {
  return hemispheres.length > 0 && hemispheres.every((hemisphere) => hemisphere === laterality);
}

/**
 * What revealing a deficit's regions changed in the reader's own settings, as one sentence for the
 * notice; null when nothing changed, so nothing is claimed that did not happen.
 */
export function revealNotice(
  lang: Language,
  before: RevealSettings,
  after: RevealSettings,
  { atlasInProfile = false }: { atlasInProfile?: boolean } = {},
): string | null {
  const said = t(lang, 'clinical').changed;
  const clauses: string[] = [];
  if (before.cut && !after.cut) clauses.push(said.cut);
  if (before.isolated && !after.isolated) clauses.push(said.isolation);
  const atlasMoved = before.atlas !== after.atlas;
  if (atlasMoved && !atlasInProfile) clauses.push(said.atlas(atlasSwitchLabel(after.atlas, lang)));
  // Lobes that gave way to an atlas without any are that atlas's doing, which its clause has said.
  const lobesGaveWay =
    atlasMoved &&
    (before.colour === 'lobe-regions' || (before.colour === 'lobe' && !groupsByLobe(after.atlas)));
  if (before.colour !== after.colour && (!lobesGaveWay || atlasInProfile)) {
    clauses.push(said.colour(t(lang, 'display').surfaceColors[after.colour]));
  }
  if (before.detail !== after.detail) {
    clauses.push(said.detail(atlasSwitchLabel(after.detail, lang)));
  }
  if (before.hemisphere !== after.hemisphere) clauses.push(said.hemisphere[after.hemisphere]);
  if (before.cortex !== after.cortex) {
    clauses.push(after.cortex ? said.cortexShown : said.cortexHidden);
  }
  if (!clauses.length) return null;
  const sentence = new Intl.ListFormat(lang, { type: 'conjunction' }).format(clauses);
  return `${sentence.charAt(0).toLocaleUpperCase(lang)}${sentence.slice(1)}.`;
}

/**
 * The profile's meta line: work in progress, a failure, or what the stage shows.
 * A failure is worded for the reader: its own `failure` text, else what `operation` could not do.
 */
export function stageMessage<K extends string>(
  text: Readonly<Record<NoInfer<K>, string>>,
  {
    opening,
    busy,
    error,
    failure,
    operation,
    lang,
    status,
  }: {
    opening: boolean;
    busy: K;
    error: unknown;
    failure: K | null;
    operation: string;
    lang: Language;
    status: string;
  },
): string {
  if (opening) return text[busy];
  if (error) return failure ? text[failure] : failureNotice(error, lang, operation).text;
  return status;
}

/**
 * A region inspector does not title a Neuropsychology section that has nothing to report: `linked`
 * counts the deficits mapped on the region, or the regions with deficits it overlaps.
 */
export function relatedRegionVisible(
  selectedRegion: Pick<Region, 'id'> | null,
  linked: number,
): boolean {
  return Boolean(selectedRegion) && linked > 0;
}

/** The deficits explorer's members that find a region's deficits. */
interface RegionDeficits<Clinical> {
  involved: (id: string) => Iterable<string>;
  deps: { clinical: Clinical };
}

/**
 * The deficits mapped on a region or on anatomy it shares, each once, in the order the mappings give
 * them.
 */
export function deficitsForRegion(
  explorer: RegionDeficits<{ forRegion: (id: string) => readonly { deficit: string }[] }>,
  regionId: string,
): string[] {
  return [
    ...new Set(
      [...explorer.involved(regionId)].flatMap((id) =>
        explorer.deps.clinical.forRegion(id).map((association) => association.deficit),
      ),
    ),
  ];
}

type DeficitGroups = ReturnType<ClinicalCatalog['grouped']>;

/** A region's deficits as the Deficits tab lists them: under its groups, in its order. */
export function groupedDeficitsForRegion(
  explorer: RegionDeficits<Pick<ClinicalCatalog, 'forRegion' | 'grouped'>>,
  regionId: string,
  lang: Language,
): DeficitGroups {
  const mapped = new Set(deficitsForRegion(explorer, regionId));
  return explorer.deps.clinical
    .grouped('', lang)
    .map(({ group, deficits }) => ({
      group,
      deficits: deficits.filter(({ id }) => mapped.has(id)),
    }))
    .filter(({ deficits }) => deficits.length > 0);
}

/** How many groups the closed section's names come from. */
const GROUPS_NAMED = 2;

/**
 * Every name once, starting with one from each of the first groups, so that the few a closed section
 * shows give the breadth of the list.
 */
export function deficitNames(groups: DeficitGroups, lang: Language): string[] {
  const names = groups.map(({ deficits }) => deficits.map(({ name }) => name[lang]));
  return [
    ...names.slice(0, GROUPS_NAMED).map(([first]) => first!),
    ...names.flatMap((list, index) => (index < GROUPS_NAMED ? list.slice(1) : list)),
  ];
}

/**
 * The regions with deficits mapped on them that a region of another atlas overlaps, largest share
 * first, each with that share and how many deficits its own page lists.
 */
export function overlappingEvidence(
  explorer: Parameters<typeof deficitsForRegion>[0],
  overlaps: Pick<RegionOverlaps, 'evidence'> | null,
  regionId: string,
): { region: string; share: number; deficits: number }[] {
  return (overlaps?.evidence[regionId] ?? []).flatMap(([region, share]) => {
    const deficits = deficitsForRegion(explorer, region).length;
    // Every finding on it may name a structure this brain lacks.
    return deficits ? [{ region, share, deficits }] : [];
  });
}
