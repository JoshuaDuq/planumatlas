import { fetchAsset } from '../core/assets/asset-cache.ts';
import type { RegionThickness } from '../core/catalog/cortical-thickness.ts';
import type { Region } from '../types/index.ts';
import { createDownload, type DownloadState } from './download.svelte.ts';

export type RegionThicknessState = DownloadState<RegionThickness>;

/**
 * Each cortical region's mean thickness, downloaded once, when a cortical region's measurements are
 * first opened. Without a published file (`url` null) nothing loads.
 */
export function createRegionThicknessStore({
  url,
  regions,
  fetch = fetchAsset,
}: {
  url: URL | null;
  regions: ReadonlyMap<string, Region>;
  fetch?: (url: URL) => Promise<ArrayBuffer>;
}) {
  const download = createDownload<RegionThickness>();
  return {
    get state() {
      return download.state;
    },
    load({ retry = false }: { retry?: boolean } = {}): void {
      if (!url) return;
      // The reader comes with the file: nothing of it is needed before (BUILD-15).
      download.load(
        () =>
          Promise.all([fetch(url), import('../core/catalog/cortical-thickness.ts')]).then(
            ([buffer, { readRegionThickness }]) =>
              readRegionThickness(JSON.parse(new TextDecoder().decode(buffer)), regions),
          ),
        retry,
      );
    },
  };
}

export type RegionThicknessStore = ReturnType<typeof createRegionThicknessStore>;
