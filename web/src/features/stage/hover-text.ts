import { cabNpName, network17Name, networkName } from '../../lib/core/catalog/networks.ts';
import type { CabNpPartition } from '../../lib/core/catalog/networks.ts';
import type { Networks17Shares } from '../../lib/core/catalog/networks-17.ts';
import {
  ALL_DOMAINS,
  comparedIds,
  domainAreas,
  domainName,
  domainRecord,
  domainsOf,
  isTermId,
  overviewAt,
  scoredSource,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains, TermRecord } from '../../lib/core/catalog/neuropsych-domains.ts';
import { decimal, withUnit } from '../../lib/core/format.ts';
import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
import { paintKind } from '../../lib/core/state/paint.ts';
import type {
  HoverEvent,
  Language,
  ModelState,
  Region,
  SessionState,
} from '../../lib/types/index.ts';

/** What the hover chip reads from the reader's state. */
export type HoverView = Pick<ModelState, 'surfaceColor' | 'paint'> &
  Pick<SessionState, 'lang' | 'selectedFunction'>;

/** The published partitions and the model rules the chip names a region by. */
export interface HoverSources {
  regions: ReadonlyMap<string, Region>;
  cabNp: CabNpPartition | null;
  /** Each region's shares of Yeo's 17 networks, once they have downloaded. */
  networks17?: Networks17Shares | null;
  domains: NeuropsychDomains | null;
  /** The catalog's label for a region in the view's language, where it has one. */
  catalogName(id: string): string | undefined;
  canSelect(region: Region): boolean;
}

/**
 * The functions the painted area belongs to: those of a comparison that reach it, the open term's name
 * when the area carries it, else the overview's (or the one shown alone) domain names.
 */
function domainNames(
  region: Region,
  { selectedFunction, lang }: HoverView & { lang: Language },
  domains: NeuropsychDomains,
): string {
  const scored = scoredSource(domains, region.id);
  const reaches = (id: string) => domainAreas(domains, id).some((area) => area.region === scored);
  const compared = comparedIds(selectedFunction);
  if (compared) {
    return compared
      .filter(reaches)
      .map((id) => domainName(domainRecord(domains, id)!, lang))
      .join(', ');
  }
  if (isTermId(selectedFunction)) {
    const term = domainRecord(domains, selectedFunction) as TermRecord;
    const areas = (region.atlas && term.atlasAreas[region.atlas]) || term.areas;
    return areas.some((area) => area.region === scored) ? term.term : '';
  }
  const shown =
    selectedFunction === ALL_DOMAINS
      ? overviewAt(domains, region.id)
      : domainsOf(domains, region.id).find((record) => record.id === selectedFunction);
  return shown ? domainName(shown, lang) : '';
}

/** What the chip says of cerebral white matter that belongs to no region. */
export const whiteMatterText = (side: 'left' | 'right', lang: Language): string =>
  `${t(lang, 'viewport').cerebralWhiteMatter} · ${t(lang, 'sides').capitalized[side]}`;

/**
 * What the chip says about the region under the pointer, or null where the model does not let it be
 * selected. Both hemispheres share every name, so the chip says which side as well.
 * While another atlas's borders are drawn, `borders` is its region at the point, named after the shown
 * atlas's, each with its atlas. A cortex coloured by thickness or sulcal depth adds the value there.
 */
export function hoverText(
  region: Region,
  view: HoverView,
  sources: HoverSources,
  { borders, measure }: Pick<HoverEvent, 'borders' | 'measure'> = {},
): string | null {
  if (!sources.canSelect(region)) return null;
  const { lang, surfaceColor, paint } = view;
  const own = sources.catalogName(region.id) ?? region.label;
  const name = borders
    ? t(lang, 'display').bordersHover(
        atlasSwitchLabel(region.atlas!, lang),
        own,
        atlasSwitchLabel(borders.atlas!, lang),
        sources.catalogName(borders.id) ?? borders.label,
      )
    : own;
  // The network a colour stands for, where one network holds the whole region: every CAB-NP area; a
  // Yeo 7 or Yeo 17 region only when all its assigned vertices share one network.
  const cabNp = surfaceColor === 'cab-np' ? sources.cabNp?.regions[region.id] : undefined;
  const yeo = surfaceColor === 'network' ? sources.regions.get(region.id)?.networks : undefined;
  const yeo17 = surfaceColor === 'network-17' ? sources.networks17?.get(region.id) : undefined;
  const network = cabNp
    ? cabNpName(cabNp, lang)
    : yeo?.length === 1
      ? networkName(yeo[0]!.network, lang)
      : yeo17?.length === 1
        ? network17Name(yeo17[0]!.network, lang)
        : null;
  // While the functions are painted: the functions the area reaches.
  let functions = '';
  if (paintKind(paint) === 'function') {
    if (!sources.domains) throw new Error('A function is painted but no domains are published.');
    functions = domainNames(region, view, sources.domains);
  }
  const side = t(lang, 'sides').capitalized[region.hemisphere];
  const value =
    measure &&
    withUnit(decimal(measure.mm, 1, lang, { signed: measure.kind === 'sulc' }), 'mm', lang);
  return [name, network, functions, side, value].filter(Boolean).join(' · ');
}
