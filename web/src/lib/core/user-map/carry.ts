import type { MapSummary } from './display.ts';
import { MapFileError } from './map-file-error.ts';
import type { InverseField } from './inverse-field.ts';
import { volumeOf } from './nifti.ts';
import type { NiftiImage, NiftiVolume } from './nifti.ts';
import {
  createSampler,
  hasGridSupport,
  resample,
  sampleCortex,
  sampleThrough,
  volumeGrid,
} from './sampling.ts';
import type { Grid, Sampler } from './sampling.ts';

/** One hemisphere's native pial and white vertices, surface RAS mm, xyz interleaved. */
export interface CortexSurfaces {
  pial: Float32Array;
  white: Float32Array;
}

/** A volume carried onto this brain: on a 1 mm grid for the cuts, and per native cortical vertex. */
export interface CarriedMap {
  grid: Grid;
  /** x fastest, per voxel the sum over the map's voxels with a value and their share (`resample`). */
  volume: Float32Array;
  cortex: { left: Float32Array; right: Float32Array };
}

/** As the sampler counts a voxel: zero and NaN have no value. */
const valued = (value: number) => value !== 0 && !Number.isNaN(value);

function sourceSummary({
  shape,
  voxelToWorld,
  volumes,
  secondsPerVolume,
  timeOffsetSeconds = 0,
  xform,
  intent,
  description,
}: NiftiImage) {
  let low = Infinity;
  let high = -Infinity;
  let binary = true;
  for (const data of volumes) {
    for (const value of data) {
      if (Number.isNaN(value)) continue;
      if (value < low) low = value;
      if (value > high) high = value;
      if (value !== 0 && value !== 1) binary = false;
    }
  }
  if (low === Infinity) throw new MapFileError('noFinite');
  if (low === 0 && high === 0) throw new MapFileError('zeros');
  const voxelMm = [0, 1, 2].map((axis) =>
    Math.hypot(voxelToWorld[0]![axis]!, voxelToWorld[1]![axis]!, voxelToWorld[2]![axis]!),
  ) as [number, number, number];
  return {
    shape,
    voxelMm,
    range: [low, high] as [number, number],
    binary,
    intent,
    description,
    volumes: volumes.length,
    secondsPerVolume,
    timeOffsetSeconds,
    xform,
  };
}

function sampleSurfaces(cortex: { left: CortexSurfaces; right: CortexSurfaces }, sample: Sampler) {
  return {
    left: sampleCortex(cortex.left.pial, cortex.left.white, sample),
    right: sampleCortex(cortex.right.pial, cortex.right.white, sample),
  };
}

/** Carry one volume of a template-space map onto this brain through the template's inverted field. */
export function carryVolume(
  map: NiftiVolume,
  inverse: InverseField,
  cortex: { left: CortexSurfaces; right: CortexSurfaces },
): CarriedMap {
  const sample = sampleThrough(inverse, createSampler(map));
  const grid = volumeGrid(inverse);
  return {
    grid,
    volume: resample(grid, sample),
    cortex: sampleSurfaces(cortex, sample),
  };
}

/** Whether any one volume reaches a sample. The union can only rule a point out. */
function seriesSupport(image: NiftiImage): Sampler {
  const data = new Uint8Array(image.volumes[0]!.length);
  for (const volume of image.volumes) {
    for (let i = 0; i < data.length; i++) if (valued(volume[i]!)) data[i] = 1;
  }
  const union = createSampler({ ...image, data });
  const samples = image.volumes.map((_, index) => createSampler(volumeOf(image, index)));
  let rows = new Uint32Array();
  let pending = new Float64Array();
  let found = new Float64Array();
  return (points, count, out) => {
    if (rows.length < count) {
      rows = new Uint32Array(count);
      pending = new Float64Array(3 * count);
      found = new Float64Array(2 * count);
    }
    union(points, count, out);
    let left = 0;
    for (let n = 0; n < count; n++) {
      // Skip empty space. Near an outer edge, a tiny negative weight can lower the union's share.
      if (out[2 * n + 1] === 0) continue;
      out[2 * n] = out[2 * n + 1] = 0;
      rows[left] = n;
      for (let axis = 0; axis < 3; axis++) pending[3 * left + axis] = points[3 * n + axis]!;
      left++;
    }
    // Each volume is read only at the points that no earlier one reached.
    for (const sample of samples) {
      if (!left) return;
      sample(pending, left, found);
      let kept = 0;
      for (let p = 0; p < left; p++) {
        const n = rows[p]!;
        const share = Math.max(out[2 * n + 1]!, found[2 * p + 1]!);
        // The cut grid rounds weights to float32. The cortex compares the unrounded weight.
        out[2 * n] = out[2 * n + 1] = share;
        if (share >= 0.5) continue;
        rows[kept] = n;
        pending.copyWithin(3 * kept, 3 * p, 3 * p + 3);
        kept++;
      }
      left = kept;
    }
  };
}

/**
 * Carry volume `index` of an image onto this brain, with what the reader is told of the image: its
 * range over every volume, and the share of the cortex its voxels reach in any of them. Refused when
 * none reaches this brain.
 */
export function carryImage(
  image: NiftiImage,
  index: number,
  inverse: InverseField,
  cortex: { left: CortexSurfaces; right: CortexSurfaces },
): { map: CarriedMap; summary: MapSummary } {
  const source = sourceSummary(image);
  const map = carryVolume(volumeOf(image, index), inverse, cortex);
  const support = image.volumes.length > 1 ? sampleThrough(inverse, seriesSupport(image)) : null;
  const reach = support ? sampleSurfaces(cortex, support) : map.cortex;
  let covered = 0;
  for (const value of reach.left) if (!Number.isNaN(value)) covered++;
  for (const value of reach.right) if (!Number.isNaN(value)) covered++;
  if (!covered) {
    const inside = support
      ? hasGridSupport(map.grid, support)
      : map.volume.some((value, n) => n % 2 === 1 && value >= 0.5);
    if (!inside) throw new MapFileError('outside');
  }
  const vertices = reach.left.length + reach.right.length;
  return { map, summary: { ...source, cortexCovered: covered / vertices } };
}
