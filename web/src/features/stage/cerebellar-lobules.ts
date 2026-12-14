import type { CerebellarFunctions, Language, Manifest, Region } from '../../lib/types/index.ts';
import { encodeCsv } from '../../lib/core/csv.ts';
import { decimal, withUnit } from '../../lib/core/format.ts';
import { labelSources } from '../../lib/core/catalog/label-sources.ts';
import { anatomySource, shareText } from './territory-regions.ts';

export type Bounds = readonly [number, number];
export type Metric = 'ofSample' | 'ofLobule';
export type MapSide = 'both' | 'left' | 'right';
const sides = ['left', 'right'] as const;
const pair = (id: string) => sides.map((side) => 'nettekoven:' + side + ':' + id);

interface Lobule {
  region: Region;
  n: number;
  unassigned: number;
  reported: Map<string, number>;
  omitted: number;
  missing: number;
  cap: number;
}

function recover(fraction: number | undefined, n: number) {
  if (fraction === undefined || !Number.isFinite(fraction) || fraction < 0 || fraction > 1)
    return null;
  const count = fraction * n;
  return Math.abs(count - Math.round(count)) <= 1e-6 ? Math.round(count) : null;
}

/** Only disjoint CerebNet source labels. The two aseg cortex totals overlap these samples.
 * Reject missing lobules, unknown labels or a changed publishing rule rather than normalise
 * a partial sample. See cerebellar_functions.composition_of_counts and grid_counts.
 */
export function sampleLobules({ regions, cerebellar_functions: data }: Manifest): Lobule[] | null {
  if (!data) return null;
  const ids = new Set(data.regions.flatMap((entry) => pair(entry.id)));
  const actual = new Set(regions.filter((r) => r.atlas === data.id).map((r) => r.id));
  if (ids.size !== 32 || actual.size !== ids.size || [...ids].some((id) => !actual.has(id)))
    return null;
  const labels = new Set<number>();
  const units = regions.filter((r) => r.atlas === 'learning' && r.source_atlas === 'cerebnet');
  if (units.length !== 25 || new Set(units.map((r) => r.id)).size !== units.length) return null;
  const grid = units[0]!.voxel_size_mm;
  if (grid?.length !== 3 || grid.some((v) => !Number.isFinite(v) || v <= 0)) return null;
  const result: Lobule[] = [];
  for (const region of units) {
    const n = region.voxel_count;
    if (
      !n ||
      n < 0 ||
      !Number.isSafeInteger(n) ||
      !region.source_label_ids?.length ||
      region.voxel_size_mm?.length !== 3 ||
      grid.some((v, i) => v !== region.voxel_size_mm![i])
    )
      return null;
    for (const id of region.source_label_ids) {
      if (!Number.isInteger(id) || id <= 0 || labels.has(id)) return null;
      labels.add(id);
    }
    const unassigned = recover(region.cerebellar_functions_unassigned, n);
    if (unassigned === null || !region.cerebellar_functions?.length) return null;
    const reported = new Map<string, number>();
    let omitted = n - unassigned;
    for (const { region: id, fraction } of region.cerebellar_functions) {
      const count = recover(fraction, n);
      if (!ids.has(id) || reported.has(id) || count === null || count * 100 < n) return null;
      reported.set(id, count);
      omitted -= count;
    }
    // The publisher includes equality at 1%. Each other label holds strictly less.
    const cap = Math.floor((n - 1) / 100);
    const missing = ids.size - reported.size;
    if (omitted < 0 || omitted > missing * cap) return null;
    result.push({ region, n, unassigned, reported, omitted, missing, cap });
  }
  return result;
}

export function selection(data: CerebellarFunctions, value: string, side: MapSide) {
  const entries = data.regions.filter((r) => value === r.id || value === 'domain:' + r.domain);
  return new Set(
    entries.flatMap((r) => (side === 'both' ? pair(r.id) : ['nettekoven:' + side + ':' + r.id])),
  );
}

export function startingMap(region?: Region): { value: string; side: MapSide } {
  const id = region?.atlas === 'nettekoven' ? region.id : region?.cerebellar_functions?.[0]?.region;
  if (!id) return { value: 'm3', side: 'both' };
  const [, side, value] = id.split(':');
  return { value: value!, side: side === 'right' ? 'right' : 'left' };
}

/** Extreme allocations of the omitted counts. Each unreported label is a separate slot.
 * To minimise matches, first fill all slots outside the target, and conversely to maximise.
 */
function intersection(
  { reported, omitted, missing, cap }: Lobule,
  target: ReadonlySet<string>,
): Bounds {
  let known = 0;
  let slots = 0;
  for (const id of target) {
    const count = reported.get(id);
    if (count === undefined) slots++;
    else known += count;
  }
  return [
    known + Math.max(0, omitted - (missing - slots) * cap),
    known + Math.min(omitted, slots * cap),
  ];
}

export function compareLobules(sample: Lobule[], target: ReadonlySet<string>, sort: Metric) {
  const counts = sample.map((unit) => intersection(unit, target));
  const min = counts.reduce((sum, c) => sum + c[0], 0);
  const max = counts.reduce((sum, c) => sum + c[1], 0);
  const rows = sample.map((unit, i) => {
    const [low, high] = counts[i]!;
    const ofLobule: Bounds = [low / unit.n, high / unit.n];
    // The numerator also occurs in the denominator. Keep its own count fixed and
    // vary *other* lobules the opposite way. No fraction if an empty sample is possible.
    const ofSample: Bounds | null =
      min === 0 ? null : [low / (low + max - high), high / (high + min - low)];
    return { ...unit, matches: counts[i]!, ofLobule, ofSample };
  });
  rows.sort(
    (a, b) =>
      (b[sort]?.[0] ?? 0) - (a[sort]?.[0] ?? 0) || (b[sort]?.[1] ?? 0) - (a[sort]?.[1] ?? 0),
  );
  return { rows, total: [min, max] as Bounds, target };
}

export function displayBounds(range: Bounds | null, lang: Language) {
  if (!range) return '—';
  const [lo, hi] = range;
  if (lo === hi) return shareText(lo, lang);
  // Outwards to tenths of a percentage point, absorbing floating-point noise at integers.
  const low = decimal(Math.floor(lo * 1000 + 1e-10) / 10, 1, lang);
  const high = decimal(Math.ceil(hi * 1000 - 1e-10) / 10, 1, lang);
  return withUnit(low + '–' + high, '%', lang);
}

export function lobulesCsv(manifest: Manifest, result: ReturnType<typeof compareLobules>) {
  const data = manifest.cerebellar_functions!;
  return encodeCsv(
    result.rows.map(({ region, n, unassigned, omitted, matches, ofSample, ofLobule }) => ({
      anatomy: manifest.anatomy.id,
      sampled_grid: 'CerebNet teaching lobules',
      target_labels: [...result.target].join(' '),
      lobule: region.id,
      side: region.hemisphere,
      source_labels: region.source_label_ids!.join(' '),
      lobule_voxels: n,
      no_functional_label: unassigned,
      all_omitted_under_1_percent: omitted,
      matching_min: matches[0],
      matching_max: matches[1],
      sample_matching_min: result.total[0],
      sample_matching_max: result.total[1],
      fraction_of_lobule_min: ofLobule[0],
      fraction_of_lobule_max: ofLobule[1],
      fraction_of_sample_min: ofSample?.[0] ?? '',
      fraction_of_sample_max: ofSample?.[1] ?? '',
      anatomy_source: anatomySource(manifest),
      lobule_method: labelSources(manifest, region).join(' '),
      functional_source: data.citation,
      functional_license: data.license,
    })),
  );
}
