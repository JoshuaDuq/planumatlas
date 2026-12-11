import { ASSET_BASE } from '../../../../build/site.ts';
import { fetchAsset } from './asset-cache.ts';
import { loadOtherAnatomyFiles } from './published-assets.ts';

/** A file of public/histology/, whose records are kept off the first visit's map (build/published-files.ts). */
export async function readHistologyAsset(file: string): Promise<ArrayBuffer> {
  await loadOtherAnatomyFiles();
  return fetchAsset(`${ASSET_BASE}histology/${file}`);
}
