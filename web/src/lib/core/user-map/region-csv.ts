import { encodeCsv } from '../csv.ts';
import type { MapRegionTable } from './region-table.ts';

/** A number as JavaScript writes it; none where it is NaN, never a 0 in its place. */
const cell = (value: number) => (Number.isNaN(value) ? '' : value);

/**
 * The map by region at full precision: one row per region, named as its atlas's own files name it. A
 * single map gives each region's mean, SD and median; a series gives each region's mean in each
 * volume, the region × volume matrix. Coverage is the share of the region's points with a value (for a
 * series, in the volume with fewest).
 */
export function regionCsv(
  { anatomy, regions, table: { volumes, points, counts, means, spread } }: MapRegionTable,
  {
    file,
    template,
    secondsPerVolume,
  }: { file: string; template: string; secondsPerVolume: number | null },
): string {
  if (!regions.length || points.length !== regions.length) {
    throw new Error('A region table needs one row per region, and at least one.');
  }
  return encodeCsv(
    regions.map((region, r) => {
      const row = means.subarray(r * volumes, (r + 1) * volumes);
      const valued = Math.min(...counts.subarray(r * volumes, (r + 1) * volumes));
      const named = {
        atlas: region.atlas ?? '',
        hemisphere: region.hemisphere,
        region: region.label,
        source_name: region.source_name ?? '',
        source_code: region.source_label_id ?? '',
        points: points[r],
        points_with_value: valued,
        coverage: points[r] ? valued / points[r]! : '',
      };
      const where = { anatomy, template, file };
      if (spread) {
        return {
          ...named,
          mean: cell(row[0]!),
          sd: cell(spread.sd[r]!),
          median: cell(spread.median[r]!),
          ...where,
        };
      }
      return {
        ...named,
        ...where,
        repetition_time_s: secondsPerVolume ?? '',
        ...Object.fromEntries(Array.from(row, (mean, v) => [`volume_${v + 1}`, cell(mean)])),
      };
    }),
  );
}
