import { fetchAsset } from '../core/assets/asset-cache.ts';
import type { Networks17Shares } from '../core/catalog/networks-17.ts';
import type { Networks17, Region } from '../types/index.ts';
import { createDownload, type DownloadState } from './download.svelte.ts';

export type Networks17State = DownloadState<Networks17Shares>;

/**
 * Each region's shares of Yeo's 17 networks, downloaded once: when a region's networks are first
 * opened, or when the cortex is first coloured by them. Without a published file (`url` null) nothing
 * loads.
 */
export function createNetworks17Store({
  url,
  regions,
  record,
  fetch = fetchAsset,
}: {
  url: URL | null;
  regions: ReadonlyMap<string, Region>;
  /** The manifest's record, for the networks a count may name. */
  record: Pick<Networks17, 'networks'> | null;
  fetch?: (url: URL) => Promise<ArrayBuffer>;
}) {
  const download = createDownload<Networks17Shares>();
  return {
    get state() {
      return download.state;
    },
    /** The shares, once they are in. */
    get shares(): Networks17Shares | null {
      return download.data;
    },
    load({ retry = false }: { retry?: boolean } = {}): void {
      if (!url || !record) return;
      // The reader comes with the file: nothing of it is needed before (BUILD-15).
      download.load(
        () =>
          Promise.all([fetch(url), import('../core/catalog/networks-17.ts')]).then(
            ([buffer, { readNetworks17Shares }]) =>
              readNetworks17Shares(JSON.parse(new TextDecoder().decode(buffer)), regions, record),
          ),
        retry,
      );
    },
  };
}

export type Networks17Store = ReturnType<typeof createNetworks17Store>;
