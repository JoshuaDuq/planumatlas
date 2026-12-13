import type { Language, Manifest } from '../../types/index.ts';
import { labelOf } from '../catalog/labels.ts';
import { t } from '../i18n/index.ts';
import { bundleName, foldForSearch } from '../tracts.ts';
import { encodeCsv } from '../csv.ts';
import { withUnit, decimal } from '../format.ts';
import type { TractCatalog } from './catalogs.ts';
import type { TractEnds } from './ends.ts';

export const MAX_COLUMNS = 3;
export const MAX_DRAWN = 4;
export const ENDPOINT_METHODS = {
  RecoBundles: 'https://doi.org/10.1016/j.neuroimage.2017.07.015',
  TractSeg: 'https://doi.org/10.1016/j.neuroimage.2018.07.070',
} as const;

export interface EndpointRegion {
  id: string;
  name: string;
  side: string;
  source: string;
  search: string;
  count: number;
}
export interface EndpointBundle {
  id: string;
  name: string;
  method: keyof typeof ENDPOINT_METHODS;
  ends: number;
  shares: Map<string, number>;
}
export type Scope = 'any' | 'each' | 'all';
export interface EndpointRow {
  bundle: EndpointBundle;
  values: (number | null)[];
  matches: number;
}

/** The published percentages use all first and last points. The display filters cannot
 * change the denominator. Refuse a mismatched catalog, file, count or cortical label. */
/** One file of the tracking run's record (the catalogue's `provenance`, its `files`). */
export interface TractRun {
  file: string;
  method?: string;
  streamlines?: number;
}

export function endpointIndex(
  manifest: Manifest,
  catalog: TractCatalog,
  ends: TractEnds,
  runs: readonly TractRun[],
  lang: Language,
) {
  if (catalog.id !== 'cdmd-sub-013' || manifest.anatomy.id !== catalog.anatomy) return null;
  const atlas = manifest.atlases.find((a) => a.id === 'destrieux');
  if (!atlas?.citation) return null;
  const regions: EndpointRegion[] = [];
  const sides = t(lang, 'sides').capitalized;
  for (const region of manifest.regions) {
    if (region.atlas !== 'destrieux' || region.kind !== 'cortex') continue;
    const label = labelOf(region, lang);
    if (!label || !region.source_name || region.hemisphere === 'midline') return null;
    const side = sides[region.hemisphere];
    const name = label.name + ' · ' + side;
    regions.push({
      id: region.id,
      name,
      side: region.hemisphere,
      source: region.source_name,
      count: 0,
      search: foldForSearch(
        [name, region.source_name, label.code, label.group, ...label.aliases].join(' '),
        lang,
      ),
    });
  }
  const byId = new Map(regions.map((region) => [region.id, region]));
  const bundles: EndpointBundle[] = [];
  for (const bundle of catalog.bundles) {
    const record = ends.bundles[bundle.id];
    const run = runs.find((x) => catalog.id + '/' + x.file === bundle.file);
    const method = run?.method;
    if (
      !record ||
      !run?.streamlines ||
      record.ends !== 2 * run.streamlines ||
      (method !== 'RecoBundles' && method !== 'TractSeg')
    )
      return null;
    const shares = new Map(record.regions);
    if (shares.size !== record.regions.length) return null;
    for (const [id, share] of shares) {
      const region = byId.get(id);
      if (!region || !Number.isFinite(share) || share < ends.minimum_share || share > 1)
        return null;
      region.count++;
    }
    bundles.push({
      id: bundle.id,
      name: bundleName(bundle, lang),
      ends: record.ends,
      method,
      shares,
    });
  }
  regions.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, lang));
  return {
    regions,
    bundles,
    atlas: atlas.citation,
    radius: ends.radius_mm,
    floor: ends.minimum_share,
    catalog: catalog.id,
    source: catalog.source,
    licence: catalog.license,
    provenance: catalog.provenance,
  };
}
export type EndpointIndex = NonNullable<ReturnType<typeof endpointIndex>>;

export function findRegions(
  regions: EndpointRegion[],
  query: string,
  side: string,
  selected: string[],
  lang: Language,
) {
  const words = foldForSearch(query.trim(), lang).split(/\s+/);
  return regions.filter(
    (r) =>
      !selected.includes(r.id) &&
      (!side || r.side === side) &&
      words.every((w) => r.search.includes(w)),
  );
}

export function opposite(regions: EndpointRegion[], region: EndpointRegion) {
  return regions.find((r) => r.source === region.source && r.side !== region.side);
}

/** These are independent marginal shares. Never add them or infer paired ends. */
export function endpointRows(
  bundles: EndpointBundle[],
  regions: EndpointRegion[],
  scope: Scope,
  sortColumn = 0,
): EndpointRow[] {
  const rows = bundles.map((bundle) => {
    const values = regions.map((r) => bundle.shares.get(r.id) ?? null);
    return { bundle, values, matches: values.filter((v) => v !== null).length };
  });
  const filtered = rows.filter(
    (r) => scope === 'all' || (scope === 'each' ? r.matches === regions.length : r.matches > 0),
  );
  return filtered.sort(
    (a, b) =>
      (b.values[sortColumn] ?? -1) - (a.values[sortColumn] ?? -1) ||
      b.matches - a.matches ||
      a.bundle.id.localeCompare(b.bundle.id),
  );
}

export function endpointShare(value: number | null, floor: number, lang: Language) {
  return (
    (value === null ? '<' : '') +
    withUnit(decimal((value ?? floor) * 100, 1, lang, { trim: true }), '%', lang)
  );
}

export function toggleDrawn(selected: string[], id: string) {
  if (selected.includes(id)) return selected.filter((item) => item !== id);
  return selected.length >= MAX_DRAWN ? selected : [...selected, id];
}

/** Always export every bundle, including omitted shares, for auditable denominators. */
export function endpointsCsv(index: EndpointIndex, regions: EndpointRegion[]) {
  return encodeCsv(
    endpointRows(index.bundles, regions, 'all').flatMap(({ bundle, values }) =>
      regions.map((r, i) => ({
        bundle_id: bundle.id,
        bundle: bundle.name,
        method: bundle.method,
        total_endpoints: bundle.ends,
        cortical_id: r.id,
        region: r.name,
        hemisphere: r.side,
        destrieux_label: r.source,
        endpoint_share: values[i] ?? '',
        below_reporting_threshold: values[i] === null,
        minimum_share: index.floor,
        radius_mm: index.radius,
        scope: 'full_bundle_unpaired_endpoints',
        distance_origin: 'nearest_voxel_centre',
        catalog: index.catalog,
        source: index.source,
        source_licence: index.licence,
        parcellation: index.atlas,
        method_citation: ENDPOINT_METHODS[bundle.method],
        data: 'diffusion/' + index.catalog + '/tract-ends.json',
        provenance: 'diffusion/' + index.provenance,
      })),
    ),
  );
}
