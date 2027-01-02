import type { Region } from '../../types/index.ts';
import { encodeCsv } from '../csv.ts';
import type { MapRegionTable } from './region-table.ts';

/** mm³ under which a structure takes no value from a registered map: landing.py's SMALL_MM3. */
export const SMALL_MM3 = 100;

/** landing.py's `is_small`. */
export const isSmall = ({ segmentation_volume_mm3: volume, small }: Region): boolean =>
  small ?? (volume !== undefined && volume < SMALL_MM3);

/** A number as JavaScript writes it; none where it is NaN, never a 0 in its place. */
const cell = (value: number) => (Number.isNaN(value) ? '' : value);

/**
 * The map by region at full precision: one row per region, named as its atlas's own files name it. A
 * single map gives each region's mean, SD and median; a series gives each region's mean in each
 * volume, the region × volume matrix. A zero has no value, so each is over the region's non-zero
 * points, and coverage is their share (for a series, in the volume with fewest). A structure under
 * SMALL_MM3 has no value of a map a registration carried (`registered`), and `withheld` says so.
 */
export function regionCsv(
  { anatomy, regions, table: { volumes, points, counts, means, spread } }: MapRegionTable,
  {
    title,
    file,
    space,
    readAs,
    statistic,
    secondsPerVolume,
    registered,
    scan,
  }: {
    title: string;
    /** The map's file or its NeuroVault number, empty where the reader's title stands for the file. */
    file: string;
    /** The space chosen for the map: `unstated` where the reader named no template, `scanner` for the scan's own. */
    space: string;
    /** The space its coordinates were read in. */
    readAs: string;
    statistic: string | null;
    secondsPerVolume: number | null;
    registered: boolean;
    /** The file of the reader's scan the map is on; null on a published brain. */
    scan: string | null;
  },
): string {
  if (!regions.length || points.length !== regions.length) {
    throw new Error('A region table needs one row per region, and at least one.');
  }
  return encodeCsv(
    regions.map((region, r) => {
      const small = registered && isSmall(region);
      const read = (value: number) => (small ? '' : cell(value));
      const row = means.subarray(r * volumes, (r + 1) * volumes);
      const valued = Math.min(...counts.subarray(r * volumes, (r + 1) * volumes));
      const named = {
        atlas: region.atlas ?? '',
        hemisphere: region.hemisphere,
        region: region.label,
        source_name: region.source_name ?? '',
        source_code: region.source_label_id ?? '',
        points: points[r],
        points_nonzero: read(valued),
        coverage_nonzero: points[r] ? read(valued / points[r]!) : '',
      };
      const where = {
        withheld: small ? `under ${SMALL_MM3} mm3, registered map` : '',
        anatomy,
        ...(scan !== null && { scan }),
        statistic: statistic ?? '',
        space,
        read_as: readAs,
        title,
        file,
      };
      if (spread) {
        return {
          ...named,
          mean_nonzero: read(row[0]!),
          sd_nonzero: read(spread.sd[r]!),
          median_nonzero: read(spread.median[r]!),
          ...where,
        };
      }
      return {
        ...named,
        ...where,
        repetition_time_s: secondsPerVolume ?? '',
        ...Object.fromEntries(
          Array.from(row, (mean, v) => [`mean_nonzero_volume_${v + 1}`, read(mean)]),
        ),
      };
    }),
  );
}
