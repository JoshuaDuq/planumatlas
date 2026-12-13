import type { InverseField } from './inverse-field.ts';
import { volumeOf } from './nifti.ts';
import type { NiftiImage } from './nifti.ts';
import { createSampler, valueOf } from './sampling.ts';

/** A region's mean value in each volume of a map. */
export interface MapCourse {
  /** NaN in a volume where none of the region's points has a value. */
  means: Float32Array;
  /** The region's points with a value, per volume. */
  counts: Uint32Array;
  points: number;
}

/**
 * Each of a region's points (surface RAS mm, xyz interleaved) read in a volume of a map, as a cut face
 * reads the map at a centre of its 1 mm grid: NaN where it has no value. The points' template
 * millimetres are found once for every volume; each call writes over the values of the last.
 */
export function pointValues(
  image: NiftiImage,
  inverse: InverseField,
  points: Float32Array,
): (volume: number) => Float64Array {
  if (points.length % 3) throw new Error('Region points are xyz triples.');
  const count = points.length / 3;
  const template = new Float64Array(points.length);
  const placed: number[] = [];
  const at = new Float64Array(3);
  for (let p = 0; p < count; p++) {
    if (!inverse.map(points[3 * p]!, points[3 * p + 1]!, points[3 * p + 2]!, at)) continue;
    template.set(at, 3 * p);
    placed.push(p);
  }
  const values = new Float64Array(count);
  const out = new Float64Array(2);
  return (volume) => {
    const sample = createSampler(volumeOf(image, volume));
    values.fill(Number.NaN);
    for (const p of placed) {
      sample(template[3 * p]!, template[3 * p + 1]!, template[3 * p + 2]!, out);
      values[p] = valueOf(out[0]!, out[1]!);
    }
    return values;
  };
}

/** A region's mean in each volume over its points (surface RAS mm, xyz interleaved) that have a value there. */
export function regionCourse(
  image: NiftiImage,
  inverse: InverseField,
  points: Float32Array,
): MapCourse {
  const read = pointValues(image, inverse, points);
  const means = new Float32Array(image.volumes.length);
  const counts = new Uint32Array(image.volumes.length);
  for (let v = 0; v < image.volumes.length; v++) {
    let sum = 0;
    let valued = 0;
    for (const value of read(v)) {
      if (Number.isNaN(value)) continue;
      sum += value;
      valued++;
    }
    means[v] = valued ? sum / valued : Number.NaN;
    counts[v] = valued;
  }
  return { means, counts, points: points.length / 3 };
}
