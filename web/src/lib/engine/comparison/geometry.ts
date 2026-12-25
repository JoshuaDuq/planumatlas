import { readComparisonGeometry } from '../../core/assets/comparison-assets.ts';
import { loadOtherAnatomyFiles } from '../../core/assets/published-assets.ts';
import { fetchLayer } from '../model/layer-file.ts';

/**
 * Two atlases' overlap geometry as published, against the checksum their comparison states. The site
 * serves it as what it adds to the cortical surface, and lists it off the first visit's map.
 */
export async function readOverlaps(url: URL, sha256: unknown): Promise<ArrayBuffer> {
  await loadOtherAnatomyFiles();
  return readComparisonGeometry(url.href, sha256, () => fetchLayer(url));
}
