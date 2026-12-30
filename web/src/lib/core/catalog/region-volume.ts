import type { Region } from '../../types/index.ts';

type Volumes = Pick<
  Region,
  'posterior_volume_mm3' | 'segmentation_volume_mm3' | 'whole_shape' | 'mostly_csf'
>;

/** A region's volume: NextBrain's own where it gives one, else the voxels of its label; none of a label mostly in CSF. */
export const regionVolume = (region: Volumes): number | undefined =>
  region.mostly_csf ? undefined : (region.posterior_volume_mm3 ?? region.segmentation_volume_mm3);

/**
 * The volume drawn, where it is under half of the region's own; null otherwise, and for a region
 * drawn whole, whose surface is not its label's.
 */
export function partlyDrawnVolume(region: Volumes): number | null {
  const { posterior_volume_mm3: own, segmentation_volume_mm3: drawn } = region;
  if (region.whole_shape) return null;
  return own !== undefined && drawn !== undefined && drawn < own / 2 ? drawn : null;
}
