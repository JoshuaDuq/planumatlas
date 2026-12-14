import type { Language, Manifest } from '../../types/index.ts';
import { encodeCsv } from '../csv.ts';
import { t } from '../i18n/index.ts';
import { foldForSearch } from '../tracts.ts';
import {
  LAYERS,
  LAYER_IV,
  cellsOf,
  type CorticalLayers,
  type CellDataset,
} from './cortical-layers.ts';
import { labelOf } from './labels.ts';

export const PROFILE_LIMIT = 6;
export const BIGBRAIN_TERMS = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';

/** Keep the published integer thousandths throughout. A boundary between layers
 * belongs to the deeper nonempty band. The final point closes the last band. */
export function layerBands(shares: readonly number[]) {
  let end = 0;
  return LAYERS.map((layer, i) => {
    const start = end;
    const width = shares[i]!;
    end += width;
    return { layer, start, end, width };
  });
}

export function atDepth(bands: ReturnType<typeof layerBands>, depth: number) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 1000)
    throw new RangeError('Invalid relative depth');
  const point = Math.min(999, depth);
  return bands.find((b) => point < b.end)!;
}

export function layerProfiles(
  data: CorticalLayers,
  manifest: Pick<Manifest, 'regions'>,
  atlas: string,
  lang: Language,
) {
  return manifest.regions.flatMap((region) => {
    const shares = data.regions[region.id];
    if (region.atlas !== atlas || region.kind !== 'cortex' || !shares) return [];
    const label = labelOf(region, lang)!;
    const side = t(lang, 'sides').words[region.hemisphere];
    const name = label.name + ' · ' + side;
    const search = foldForSearch(
      [name, label.code, ...label.aliases, region.source_name].join(' '),
      lang,
    );
    return [
      {
        id: region.id,
        side: region.hemisphere,
        name,
        search,
        source: region.source_name ?? region.label,
        bands: layerBands(shares),
        cells: cellsOf(data, region.id),
      },
    ];
  });
}
export type LayerProfile = ReturnType<typeof layerProfiles>[number];

/** A starting contrast for the layer that the atlas already paints. */
export function initialContrast(profiles: LayerProfile[], anchor: LayerProfile) {
  const distance = (p: LayerProfile) =>
    Math.abs(p.bands[LAYER_IV]!.width - anchor.bands[LAYER_IV]!.width);
  return profiles
    .filter((p) => p.id !== anchor.id)
    .sort((a, b) => distance(b) - distance(a) || a.id.localeCompare(b.id))[0];
}

export function filterProfiles(
  profiles: LayerProfile[],
  lang: Language,
  layer: number,
  query: string,
  side: string,
  cellsOnly: boolean,
  ascending: boolean,
) {
  const words = foldForSearch(query.trim(), lang).split(/\s+/u);
  return profiles
    .filter(
      (p) =>
        (!side || p.side === side) &&
        (!cellsOnly || p.cells) &&
        words.every((word) => p.search.includes(word)),
    )
    .sort(
      (a, b) =>
        (ascending ? 1 : -1) * (a.bands[layer]!.width - b.bands[layer]!.width) ||
        a.name.localeCompare(b.name, lang),
    );
}

/** The reference stays in place and at least one profile always remains. */
export function toggleProfile(ids: readonly string[], id: string) {
  if (ids[0] === id) return ids;
  if (ids.includes(id)) return ids.filter((i) => i !== id);
  return ids.length < PROFILE_LIMIT ? [...ids, id] : ids;
}

/** The same area-level measurement can be attached to both hemispheres. */
export function patchSamples(profiles: LayerProfile[]) {
  const samples = new Map<string, { dataset: CellDataset; names: string[] }>();
  for (const { cells, name } of profiles) {
    if (!cells) continue;
    const sample = samples.get(cells.key) ?? { dataset: cells, names: [] };
    sample.names.push(name);
    samples.set(cells.key, sample);
  }
  return [...samples.values()];
}

export const differencePoints = (p: LayerProfile, anchor: LayerProfile, i: number) =>
  (p.bands[i]!.width - anchor.bands[i]!.width) / 10;

export function profilesCsv(
  data: CorticalLayers,
  citation: string,
  profiles: LayerProfile[],
  depth: number,
) {
  const reference = profiles[0]!;
  return encodeCsv(
    profiles.flatMap((p) =>
      p.bands.map((b, i) => ({
        region_id: p.id,
        source_name: p.source,
        hemisphere: p.side,
        layer: b.layer,
        share_percent: b.width / 10,
        start_percent_from_pia: b.start / 10,
        end_percent_from_pia: b.end / 10,
        reference_id: reference.id,
        difference_percentage_points: differencePoints(p, reference, i),
        cursor_percent_from_pia: depth / 10,
        cursor_layer: atDepth(p.bands, depth).layer,
        cell_dataset_shared_across_sides: p.cells?.key ?? '',
        patches: p.cells?.patches ?? '',
        cells_mean_per_0_001_mm3: p.cells?.mean[i] ?? '',
        cells_sample_sd_per_0_001_mm3: p.cells?.sd[i] ?? '',
        cells_doi: p.cells?.doi ?? '',
        atlas_doi: citation,
        layers_doi: data.source.paper,
        registration_doi: data.source.collection,
        measurements: 'BigBrain, one donor. Parcel means on fsaverage. Relative thickness only.',
        attribution:
          'Wagstyl et al., Paquola et al. and (where sampled) Dickscheid et al. (EBRAINS). Tabulated by Planum.',
        bigbrain_and_cells_licence: BIGBRAIN_TERMS,
      })),
    ),
  );
}
