import type { Region } from '../../types/index.ts';
import { belongsToDetail } from './visibility.ts';

type Regions = ReadonlyMap<string, Region>;

/** The structure a teaching unit is the whole of: its one source, at the same volume. */
function wholeOf(unit: Region, regions: Regions): Region | null {
  const sources = unit.constituent_regions;
  if (sources?.length !== 1) return null;
  const source = regions.get(sources[0]!)!;
  // The caudal medulla has one source too, but is only a part of FreeSurfer's brainstem.
  return unit.segmentation_volume_mm3 === source.segmentation_volume_mm3 ? source : null;
}

/** The region that draws this same structure on an internal anatomy level under another id, if one does. */
export function counterpartOn(region: Region, detail: string, regions: Regions): Region | null {
  const whole = wholeOf(region, regions);
  if (whole) return belongsToDetail(whole, detail) ? whole : null;
  for (const unit of regions.values())
    if (belongsToDetail(unit, detail) && wholeOf(unit, regions) === region) return unit;
  return null;
}

/**
 * How many parts a level draws a unit as, counted as the profile lists them: a part another one
 * gathers is that one's. None when the level draws the unit itself, or not all of it.
 */
export function partsOn(unit: Region, detail: string, regions: Regions): number {
  const parts = (unit.constituent_regions ?? []).map((id) => regions.get(id)!);
  if (belongsToDetail(unit, detail) || !parts.every((part) => belongsToDetail(part, detail)))
    return 0;
  const gathered = new Set(parts.flatMap((part) => part.constituent_regions ?? []));
  return parts.filter((part) => !gathered.has(part.id)).length;
}
