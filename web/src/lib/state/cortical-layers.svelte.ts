import { fetchAsset } from '../core/assets/asset-cache.ts';
import { validateCorticalLayers } from '../core/catalog/cortical-layers.ts';
import type { CorticalLayers } from '../core/catalog/cortical-layers.ts';
import type { Region } from '../types/index.ts';
import { createDownload, type DownloadState } from './download.svelte.ts';

export type CorticalLayersState = DownloadState<CorticalLayers>;

/**
 * BigBrain's cortical layers, downloaded once, when a cortical region's sheet first asks for them; a
 * failure stays failed until the reader retries it. Without a published file (`url` null) nothing loads.
 */
export function createCorticalLayersStore({
  url,
  regions,
  fetch = fetchAsset,
}: {
  url: URL | null;
  regions: ReadonlyMap<string, Region>;
  fetch?: (url: URL) => Promise<ArrayBuffer>;
}) {
  const download = createDownload<CorticalLayers>();

  const read = () =>
    fetch(url!).then((buffer) =>
      validateCorticalLayers(JSON.parse(new TextDecoder().decode(buffer)), regions),
    );

  return {
    get available() {
      return url !== null;
    },
    get state() {
      return download.state;
    },
    /** The published layers once downloaded, else null. */
    get data() {
      return download.data;
    },
    load(): void {
      if (url) download.load(read);
    },
    /** The reader's Retry after a failed download. */
    retry(): void {
      if (download.state.status === 'error') download.load(read, true);
    },
  };
}

export type CorticalLayersStore = ReturnType<typeof createCorticalLayersStore>;
