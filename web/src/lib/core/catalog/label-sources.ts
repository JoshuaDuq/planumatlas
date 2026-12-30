import type { Manifest, Region } from '../../types/index.ts';
import { isLesion } from './structure-groups.ts';

/** A cortical annotation cites its atlas. Teaching units cite their constituent segmentation.
 * A lesion outlined on a scan is no atlas's label, so it cites none.
 * The last two DOIs are the primary method references in docs/reference/references.md.
 */
export function labelSources(manifest: Manifest, region: Region): string[] {
  if (region.kind !== 'cortex' && region.kind !== 'structure') return [];
  if (isLesion(region)) return [];
  const atlas = region.atlas === 'learning' ? region.source_atlas : region.atlas;
  if (!atlas) return [];
  if (atlas === 'aseg') return ['https://doi.org/10.1016/S0896-6273(02)00569-X'];
  if (atlas === 'cerebnet') return ['https://doi.org/10.1016/j.neuroimage.2022.119703'];
  const citation = (region.kind === 'cortex' ? manifest.atlases : manifest.cut_atlases)?.find(
    (entry) => entry.id === atlas,
  )?.citation;
  return citation?.split(/[,;]\s+/).filter((url) => url.startsWith('https://doi.org/')) ?? [];
}
