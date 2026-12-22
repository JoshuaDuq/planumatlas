import type { Region } from '../../types/index.ts';
import { pointValues } from './course.ts';
import type { InverseField } from './inverse-field.ts';
import type { NiftiImage } from './nifti.ts';

/**
 * Every region's values of a map, over each region's points read as its course reads them. Per region
 * and volume, region r's volume v at `r * volumes + v`.
 */
export interface RegionTable {
  volumes: number;
  /** Each region's whole millimetres. */
  points: Uint32Array;
  /** Its points with a value, per volume: a zero has none. */
  counts: Uint32Array;
  /** Their mean, NaN where none has one. */
  means: Float64Array;
  /** For a single volume, their population SD and median (NaN where none has a value); null for a series. */
  spread: { sd: Float64Array; median: Float64Array } | null;
}

/**
 * A map's table on a brain: the anatomy and its cortical atlas shown, the regions in the table's order,
 * and their values.
 */
export interface MapRegionTable {
  anatomy: string;
  atlas: string;
  regions: Region[];
  table: RegionTable;
}

/** The median of values sorted ascending, as numpy's: the mean of the two middle values of an even count. */
function median(sorted: Float64Array): number {
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** Each region's points (surface RAS mm, xyz interleaved) summarised in every volume of a map. */
export function regionTable(
  image: NiftiImage,
  inverse: InverseField,
  regions: readonly Float32Array[],
): RegionTable {
  const volumes = image.volumes.length;
  const cells = regions.length * volumes;
  const table: RegionTable = {
    volumes,
    points: new Uint32Array(regions.length),
    counts: new Uint32Array(cells),
    means: new Float64Array(cells),
    spread:
      volumes === 1
        ? { sd: new Float64Array(regions.length), median: new Float64Array(regions.length) }
        : null,
  };
  for (const [r, points] of regions.entries()) {
    const read = pointValues(image, inverse, points);
    table.points[r] = points.length / 3;
    for (let v = 0; v < volumes; v++) {
      const values = read(v);
      let sum = 0;
      let valued = 0;
      for (const value of values) {
        if (Number.isNaN(value)) continue;
        sum += value;
        valued++;
      }
      const mean = valued ? sum / valued : Number.NaN;
      table.counts[r * volumes + v] = valued;
      table.means[r * volumes + v] = mean;
      if (!table.spread) continue;
      const kept = values.filter((value) => !Number.isNaN(value)).sort();
      let squares = 0;
      for (const value of kept) squares += (value - mean) ** 2;
      table.spread.sd[r] = valued ? Math.sqrt(squares / valued) : Number.NaN;
      table.spread.median[r] = valued ? median(kept) : Number.NaN;
    }
  }
  return table;
}
