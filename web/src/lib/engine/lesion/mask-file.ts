import { fetchAsset } from '../../core/assets/asset-cache.ts';
import { publishedRecord } from '../../core/assets/published-assets.ts';

/** The stroke-case masks as published; the site serves them in a smaller layout. */
export async function fetchMasks(url: URL): Promise<ArrayBuffer> {
  if (!publishedRecord(url)?.laid) return fetchAsset(url);
  const [layout, { restoreRuns }] = await Promise.all([
    fetchAsset(url),
    import('../../core/assets/runs-layout.ts'),
  ]);
  return restoreRuns(layout);
}
