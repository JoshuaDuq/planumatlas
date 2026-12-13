import type { Comparison, ComparisonData } from './catalog.ts';
import type { Language } from '../../types/index.ts';
import { decimal } from '../format.ts';

export const DICE_SOURCE = 'https://doi.org/10.2307/1932409';

/** A sliver must not round to absence or a small uncovered patch to a perfect match. */
export function matchFigure(fraction: number, kind: 'dice' | 'percent', lang: Language) {
  const scale = kind === 'dice' ? 1 : 100;
  const format = (value: number) => decimal(value * scale, kind === 'dice' ? 3 : 1, lang);
  if (fraction > 0 && fraction < 0.001) return '<' + format(0.001);
  if (fraction < 1 && fraction > 0.999) return '>' + format(0.999);
  return format(fraction);
}

/** The catalog has checked the pair, conserved both margins and excluded non-region targets. */
export function parcelChoices(comparison: Comparison, totals: ComparisonData['totals']) {
  return comparison.rows.map((row) => ({
    ...row,
    wholeMm2: totals[row.regionId]!,
    inside: row.areaMm2 / totals[row.regionId]!,
  }));
}

type Parcel = ReturnType<typeof parcelChoices>[number];

const dice = (shared: number, source: number, target: number) =>
  Math.min(1, (2 * shared) / (source + target));

/**
 * At the optimal Dice D, adding a parcel with overlap/area > D/2 would improve
 * the score, as would dropping one below D/2. Thus one of the prefixes in
 * descending order of that ratio is optimal. Equal scores keep the smaller set.
 * The best SINGLE parcel need not be the first in that order.
 */
export function bestParcels(sourceMm2: number, parcels: readonly Parcel[]) {
  const ordered = [...parcels].sort((a, b) => b.inside - a.inside);
  let area = 0;
  let shared = 0;
  let maximum = 0;
  let length = 0;
  let single = 0;
  let best = '';
  for (const [index, parcel] of ordered.entries()) {
    shared += parcel.areaMm2;
    area += parcel.wholeMm2;
    const score = dice(shared, sourceMm2, area);
    if (score > maximum) {
      maximum = score;
      length = index + 1;
    }
    const alone = dice(parcel.areaMm2, sourceMm2, parcel.wholeMm2);
    if (alone > single) {
      single = alone;
      best = parcel.regionId;
    }
  }
  return {
    set: ordered.slice(0, length).map((parcel) => parcel.regionId),
    single: best ? [best] : [],
  };
}

export type MatchPart = 'shared' | 'missed' | 'extra';

function part() {
  return { areaMm2: 0, meshes: [] as string[] };
}

/** Partition the actual joint cells, including unassigned cortex on either side.
 * Summing the pieces directly avoids tiny nonzero remainders from subtraction. */
export function measureMatch(
  comparison: Comparison,
  pairs: ComparisonData['pairs'],
  selected: readonly string[],
) {
  const ids = new Set(selected);
  if (comparison.rows.filter((row) => ids.has(row.regionId)).length !== ids.size) {
    throw new Error('Only overlapping cortical parcels can be selected.');
  }
  const parts = { shared: part(), missed: part(), extra: part() };
  for (const cell of pairs) {
    const source = cell.region_ids.includes(comparison.sourceRegionId);
    const target = cell.region_ids.some((id) => ids.has(id));
    if (!source && !target) continue;
    const bucket = source ? (target ? parts.shared : parts.missed) : parts.extra;
    bucket.areaMm2 += cell.area_mm2;
    bucket.meshes.push(cell.mesh_id);
  }
  const shared = parts.shared.areaMm2;
  const targetMm2 = shared + parts.extra.areaMm2;
  return {
    parts,
    targetMm2,
    coverage: shared / (shared + parts.missed.areaMm2),
    inside: targetMm2 ? shared / targetMm2 : null,
    dice: dice(shared, shared + parts.missed.areaMm2, targetMm2),
  };
}
