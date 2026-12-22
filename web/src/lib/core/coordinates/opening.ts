import type { Region, Vec3 } from '../../types/index.ts';

/** FreeSurfer's left and right thalamus, which every published brain and reader's scan has. */
const THALAMI = ['aseg:left:10', 'aseg:right:49'] as const;

/**
 * Where a brain's cuts and Linked MRI open with nothing selected: midway between its thalami, in whole
 * millimetres of surface RAS. The deep nuclei are on all three planes there; the origin of surface
 * RAS is only the centre of the conformed volume. That centre stands in where neither is described.
 */
export function openingPoint(regions: ReadonlyMap<string, Pick<Region, 'centroid_ras_mm'>>): Vec3 {
  const [left, right] = THALAMI.map((id) => regions.get(id)?.centroid_ras_mm);
  if (!left || !right) return [0, 0, 0];
  const middle = (axis: 0 | 1 | 2) => Math.round((left[axis] + right[axis]) / 2) || 0;
  return [middle(0), middle(1), middle(2)];
}
