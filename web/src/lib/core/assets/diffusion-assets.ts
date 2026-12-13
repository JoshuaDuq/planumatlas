import { ASSET_BASE } from '../../../../build/site.ts';
import { fetchAsset } from './asset-cache.ts';
import { SCAN_ANATOMY } from './local-anatomy.ts';
import { loadOtherAnatomyFiles } from './published-assets.ts';

/** A tract dataset's file; a reader's scan holds its own among its files (diffusion/scan-catalog.ts). */
export async function readDiffusionAsset(file: string) {
  const folder = file.startsWith(`${SCAN_ANATOMY}/`) ? 'models' : 'diffusion';
  return fetchDiffusionAsset(`${ASSET_BASE}${folder}/${file}`);
}

export async function fetchDiffusionAsset(url: string) {
  // Every tract dataset's records are kept off the first visit's map (build/published-files.ts).
  await loadOtherAnatomyFiles();
  return { url, buffer: await fetchAsset(url) };
}
