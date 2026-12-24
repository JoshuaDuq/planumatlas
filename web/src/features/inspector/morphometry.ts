import type { Language, Manifest, Region } from '../../lib/types/index.ts';
import type { RegionThickness } from '../../lib/core/catalog/cortical-thickness.ts';
import { labelOf } from '../../lib/core/catalog/labels.ts';
import { HIPPOCAMPAL_PROJECTIONS } from '../../lib/core/catalog/hippocampal-projection.ts';
import { regionVolume } from '../../lib/core/catalog/region-volume.ts';
import { encodeCsv } from '../../lib/core/csv.ts';
import { cortical, sets } from './morphometry-atlases.ts';

export { sets };
export const units = { area: 'mm²', thickness: 'mm', volume: 'mm³' };
export type Measure = keyof typeof units;
export type Order = 'current' | 'name' | 'magnitude' | 'difference' | 'left' | 'right';
export type Reason = 'midline' | 'label' | 'unpaired' | 'invalid';
export interface Pair {
  left: Region;
  right: Region;
  name: string;
  search: string;
  a: number;
  b: number;
  delta: number;
  index: number;
  sd?: readonly [number, number];
}
export interface Comparison {
  atlas: string;
  measure: Measure;
  pairs: Pair[];
  omitted: { region: Region; reason: Reason }[];
  extent: number;
}
export function measures(manifest: Manifest, atlas: string): Measure[] {
  if (!sets.includes(atlas)) return [];
  if (!cortical.includes(atlas)) return ['volume'];
  return manifest.cortical_thickness ? ['area', 'thickness'] : ['area'];
}

// A network and an ordinal, as in Schaefer, never enter the key. In the teaching
// set require the same underlying segmentation as well as the same unit name.
function pairKey(r: Region) {
  const raw = r.source_name;
  if (!raw) return null;
  const left = r.hemisphere === 'left';
  if (r.atlas === 'learning') return r.source_atlas ? r.source_atlas + '/' + raw : null;
  const prefix =
    r.atlas === 'hcp-mmp'
      ? left
        ? 'L_'
        : 'R_'
      : r.atlas === 'aseg'
        ? left
          ? 'Left-'
          : 'Right-'
        : '';
  if (!raw.startsWith(prefix) || raw === prefix) return null;
  return raw.slice(prefix.length);
}
const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‘’]/g, "'");
const positive = (x: number | undefined): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x > 0;

function sample(
  region: Region,
  measure: Measure,
  thickness: RegionThickness | undefined,
  maximum: number | undefined,
) {
  if (measure === 'thickness') {
    const value = thickness?.get(region.id);
    if (
      !value ||
      !positive(value.mean) ||
      !positive(maximum) ||
      value.mean > maximum ||
      !Number.isFinite(value.sd) ||
      value.sd < 0
    )
      return null;
    return { value: value.mean, sd: value.sd };
  }
  if (measure === 'area' && HIPPOCAMPAL_PROJECTIONS.has(region.id)) return null;
  const value = measure === 'area' ? region.surface_area_mm2 : regionVolume(region);
  return positive(value) ? { value, sd: undefined } : null;
}

/** Exact bilateral labels among regions with their own surface. Join before
 * checking the measurement, so a missing value cannot disambiguate a duplicate.
 * The signed index follows Kong et al. (2018), here expressed as a percentage. */
export function compareSides(
  m: Manifest,
  atlas: string,
  measure: Measure,
  lang: Language,
  thickness?: RegionThickness,
): Comparison {
  if (!measures(m, atlas).includes(measure) || (measure === 'thickness' && !thickness))
    throw new RangeError('Unavailable bilateral measurement');
  const groups = new Map<string, Region[]>();
  const result: Comparison = { atlas, measure, pairs: [], omitted: [], extent: 0 };
  const kind = cortical.includes(atlas) ? 'cortex' : 'structure';
  for (const region of m.regions) {
    if (region.atlas !== atlas || region.kind !== kind) continue;
    if (region.hemisphere === 'midline') {
      result.omitted.push({ region, reason: 'midline' });
      continue;
    }
    const key = pairKey(region);
    if (key === null) {
      result.omitted.push({ region, reason: 'label' });
      continue;
    }
    const group = groups.get(key) ?? [];
    group.push(region);
    groups.set(key, group);
  }
  const maximum = m.cortical_thickness?.encoding.maximum_mm;
  for (const group of groups.values()) {
    const left = group.find((r) => r.hemisphere === 'left');
    const right = group.find((r) => r.hemisphere === 'right');
    if (group.length !== 2 || !left || !right) {
      for (const region of group) result.omitted.push({ region, reason: 'unpaired' });
      continue;
    }
    const l = sample(left, measure, thickness, maximum);
    const r = sample(right, measure, thickness, maximum);
    if (!l || !r) {
      for (const region of group) result.omitted.push({ region, reason: 'invalid' });
      continue;
    }
    const a = l.value,
      b = r.value;
    const delta = a - b;
    const index = (100 * delta) / ((a + b) / 2);
    const lookup = [left, right].flatMap((region) => [
      region.id,
      region.source_name,
      ...(['en', 'fr'] as const).map((language) => labelOf(region, language)?.name),
    ]);
    const name = labelOf(left, lang)?.name ?? left.source_name!;
    result.pairs.push({
      left,
      right,
      name,
      a,
      b,
      delta,
      index,
      search: fold(lookup.join(' ')),
      ...(l.sd !== undefined && r.sd !== undefined ? { sd: [l.sd, r.sd] as const } : {}),
    });
    result.extent = Math.max(result.extent, Math.abs(index));
  }
  return result;
}

/** Either side may identify the pair. Report every unrecognised ID and never
 * treat an empty match as a request for the full table. Only IDs are parsed. */
export function selectPairs(
  result: Comparison,
  query: string,
  ids: string,
  order: Order,
  lang: Language,
  selected?: string,
) {
  const filter = ids.trim();
  const keys = filter.split(/[\s,;]+/).filter(Boolean);
  if (keys[0] === 'id' || keys[0] === 'region_id') keys.shift();
  const wanted = new Set(keys);
  const pending = new Set(keys);
  const terms = fold(query.trim()).split(/\s+/).filter(Boolean);
  const byName = new Intl.Collator(lang, { numeric: true });
  function rank(row: Pair) {
    switch (order) {
      case 'current':
        return Number(row.left.id === selected || row.right.id === selected);
      case 'magnitude':
        return Math.abs(row.index);
      case 'difference':
        return Math.abs(row.delta);
      case 'left':
        return row.index;
      case 'right':
        return -row.index;
      case 'name':
        return 0;
    }
  }
  const rows = result.pairs
    .filter((row) => {
      pending.delete(row.left.id);
      pending.delete(row.right.id);
      if (filter && !wanted.has(row.left.id) && !wanted.has(row.right.id)) return false;
      return terms.every((term) => row.search.includes(term));
    })
    .sort(
      (x, y) =>
        rank(y) - rank(x) || byName.compare(x.name, y.name) || x.left.id.localeCompare(y.left.id),
    );
  return { rows, missing: [...pending], requested: wanted.size };
}

export const kong = 'https://doi.org/10.1073/pnas.1718418115';
export const bias = 'https://doi.org/10.1007/s00429-025-02989-3';
export function morphometrySources(m: Manifest, atlas: string, measure: Measure) {
  const references = [
    m.anatomy.individual ? m.anatomy.source_url! : 'https://doi.org/10.1016/S1053-8119(09)70884-5',
    kong,
  ];
  if (cortical.includes(atlas)) {
    references.push(
      m.atlases.find((a) => a.id === atlas)!.citation,
      'https://doi.org/10.1006/nimg.1998.0395',
    );
    if (measure === 'thickness') references.push('https://doi.org/10.1073/pnas.200033797');
    else references.push(bias);
  }
  if (atlas === 'learning' || atlas === 'aseg')
    references.push('https://doi.org/10.1016/S0896-6273(02)00569-X');
  if (atlas === 'learning' || atlas === 'nextbrain')
    references.push(
      'https://doi.org/10.1038/s41586-025-09708-2',
      'https://doi.org/10.1162/imag.a.1244',
    );
  if (atlas === 'learning') references.push('https://doi.org/10.1016/j.neuroimage.2022.119703');
  return references;
}

export function pairsCsv(m: Manifest, result: Comparison, rows: readonly Pair[], credit: string) {
  if (!rows.length) return '';
  const { atlas, measure } = result;
  if (atlas === 'hcp-mmp' && !credit.trim()) throw new Error('Missing HCP credit');
  const references = morphometrySources(m, atlas, measure).join(' ');
  const file = measure === 'thickness' ? m.cortical_thickness!.file : 'manifest.json';
  return encodeCsv(
    rows.map((row) => ({
      anatomy: m.anatomy.id,
      subject: m.anatomy.subject,
      reconstruction: m.anatomy.display_name,
      atlas,
      source_atlas: row.left.source_atlas ?? atlas,
      left_id: row.left.id,
      right_id: row.right.id,
      left_source: row.left.source_name,
      right_source: row.right.source_name,
      measure,
      unit: units[measure],
      left: row.a,
      right: row.b,
      left_minus_right: row.delta,
      index_percent: row.index,
      formula: '100 * (left - right) / ((left + right) / 2)',
      left_vertex_sd_mm: row.sd?.[0] ?? '',
      right_vertex_sd_mm: row.sd?.[1] ?? '',
      source_file: 'models/' + m.anatomy.id + '/' + file,
      references,
      interpretation:
        'Descriptive measurements on this reconstruction. Atlas boundaries can influence differences.',
      hcp_acknowledgement: atlas === 'hcp-mmp' ? credit : '',
    })),
  );
}
