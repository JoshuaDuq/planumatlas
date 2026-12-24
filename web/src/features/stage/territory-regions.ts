import type { ArterialTerritories, Language, Manifest, Region } from '../../lib/types/index.ts';
import { HIPPOCAMPAL_PROJECTIONS } from '../../lib/core/catalog/hippocampal-projection.ts';
import { labelOf } from '../../lib/core/catalog/labels.ts';
import { belongsToDetail } from '../../lib/core/catalog/visibility.ts';
import { encodeCsv } from '../../lib/core/csv.ts';
import { decimal, withUnit } from '../../lib/core/format.ts';
import { foldForSearch } from '../../lib/core/tracts.ts';
import { labelSources } from '../../lib/core/catalog/label-sources.ts';

export interface TerritoryChoice {
  value: string;
  label: string;
  ids: string[];
}

export function territoryChoices(data: ArterialTerritories, lang: Language, all: string) {
  const key = lang === 'fr' ? 'name_fr' : 'name';
  return Object.entries(data.major).map(([id, major]) => {
    const branches = data.territories.filter((branch) => branch.major === id);
    return {
      label: major.short + ' · ' + major[key],
      options: [
        // The ACA branch and the ACA group have different extents.
        { value: 'group:' + id, label: major.short + ' · ' + all, ids: branches.map((b) => b.id) },
        ...branches.map((b) => ({ value: b.id, label: b[key], ids: [b.id] })),
      ],
    };
  });
}

export function partners(groups: ReturnType<typeof territoryChoices>, first: TerritoryChoice) {
  return groups
    .map(({ label, options }) => ({
      label,
      options: options.filter((other) => other.ids.every((id) => !first.ids.includes(id))),
    }))
    .filter((group) => group.options.length);
}

/** A numerical row is always a fraction of the entire region. A nearby label has no share. */
export interface TerritoryRow {
  region: Region;
  name: string;
  a: number | null;
  b: number | null;
  omitted: number | null;
}

export type Section = 'cortex' | 'structures' | 'near';

function reported(region: Region, choice: TerritoryChoice) {
  return region.territories!.reduce(
    (sum, { territory, fraction }) => (choice.ids.includes(territory) ? sum + fraction : sum),
    0,
  );
}

export function territoryRegions(
  manifest: Manifest,
  atlas: string,
  detail: string,
  lang: Language,
  first: TerritoryChoice,
  second?: TerritoryChoice,
) {
  const sections: Record<Section, TerritoryRow[]> = { cortex: [], structures: [], near: [] };
  for (const region of manifest.regions) {
    const cortex = region.kind === 'cortex' && region.atlas === atlas;
    if (HIPPOCAMPAL_PROJECTIONS.has(region.id)) continue;
    if (!cortex && !(region.kind === 'structure' && belongsToDetail(region, detail))) continue;
    if (region.territories?.length) {
      const a = reported(region, first);
      const b = second ? reported(region, second) : null;
      if (!a || b === 0) continue;
      // Small branch shares are suppressed individually. The measured zero-label bin is distinct.
      const remainder =
        1 -
        region.territory_unassigned! -
        region.territories.reduce((sum, entry) => sum + entry.fraction, 0);
      sections[cortex ? 'cortex' : 'structures'].push({
        region,
        name: labelOf(region, lang)!.name,
        a,
        b,
        omitted: remainder > 1e-12 ? remainder : 0,
      });
    } else if (region.territories_near && manifest.arterial_territories?.small) {
      const has = (choice: TerritoryChoice) =>
        choice.ids.some((id) => region.territories_near!.includes(id));
      if (!has(first) || (second && !has(second))) continue;
      sections.near.push({
        region,
        name: labelOf(region, lang)!.name,
        a: null,
        b: null,
        omitted: null,
      });
    }
  }
  const collator = new Intl.Collator(lang, { numeric: true });
  const rank = (row: TerritoryRow) => Math.min(row.a ?? 0, row.b ?? 1);
  for (const rows of Object.values(sections)) {
    rows.sort(
      (a, b) =>
        rank(b) - rank(a) ||
        collator.compare(a.name, b.name) ||
        collator.compare(a.region.id, b.region.id),
    );
  }
  return sections;
}

export function filterTerritories(
  rows: TerritoryRow[],
  query: string,
  side: string,
  lang: Language,
) {
  const key = foldForSearch(query.trim(), lang);
  return rows.filter(
    ({ region, name }) =>
      (!side || region.hemisphere === side) &&
      (!key || foldForSearch(name + ' ' + (region.source_name ?? ''), lang).includes(key)),
  );
}

export function shareText(fraction: number, lang: Language) {
  if (fraction > 0 && fraction < 0.0005) return '<' + withUnit(decimal(0.1, 1, lang), '%', lang);
  if (fraction < 1 - 1e-12 && fraction >= 0.9995)
    return '>' + withUnit(decimal(99.9, 1, lang), '%', lang);
  return withUnit(decimal(fraction * 100, 1, lang), '%', lang);
}

export function anatomySource(manifest: Manifest) {
  return (
    manifest.coordinate_spaces?.spaces.find((s) => s.native)?.doi ?? manifest.anatomy.source_url!
  );
}

/** One record per reported branch. Repeating the region totals makes the denominator explicit. */
export function territoriesCsv(
  manifest: Manifest,
  rows: TerritoryRow[],
  first: TerritoryChoice,
  second?: TerritoryChoice,
) {
  const data = manifest.arterial_territories!;
  const branches = new Map(data.territories.map((b) => [b.id, b]));
  return encodeCsv(
    rows.flatMap(({ region, name, a, b, omitted }) => {
      const entries =
        region.territories ??
        region.territories_near!.map((territory) => ({ territory, fraction: '' }));
      return entries.map(({ territory, fraction }) => {
        const branch = branches.get(territory)!;
        return {
          anatomy: manifest.anatomy.id,
          atlas: region.atlas,
          region_id: region.id,
          region: name,
          side: region.hemisphere,
          basis: a === null ? 'nearby' : region.kind === 'cortex' ? 'vertices' : 'voxels',
          radius_mm: a === null ? data.small!.radius_mm : '',
          filter_a: first.value,
          fraction_a: a ?? '',
          filter_b: second?.value ?? '',
          fraction_b: b ?? '',
          branch: territory,
          branch_name: branch.name,
          major: branch.major,
          branch_fraction: fraction,
          unassigned_fraction: region.territory_unassigned ?? '',
          omitted_fraction: omitted ?? '',
          territory_source: data.citation,
          territory_license: data.license,
          anatomy_source: anatomySource(manifest),
          label_sources: labelSources(manifest, region).join(' '),
        };
      });
    }),
  );
}
