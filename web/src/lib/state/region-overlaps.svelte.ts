import { untrack } from 'svelte';
import type { RegionOverlaps } from '../core/catalog/region-overlaps.ts';
import { createDownload } from './download.svelte.ts';
import type { ViewStore } from './view.svelte.ts';

async function fetchOverlaps(url: URL): Promise<RegionOverlaps> {
  // Named without a version, as references.json is: revalidated, so it is never older than the deploy.
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return (await response.json()) as RegionOverlaps;
}

/**
 * The circuits and deficit evidence a cortical region reaches through another atlas, downloaded once.
 * Without a published file (`url` null), as on a reader's own scan, nothing loads.
 */
export function createRegionOverlapsStore({
  url,
  read = fetchOverlaps,
}: {
  url: URL | null;
  read?: (url: URL) => Promise<RegionOverlaps>;
}) {
  const download = createDownload<RegionOverlaps>();
  return {
    /** The overlaps, once they are in. */
    get data(): RegionOverlaps | null {
      return download.data;
    },
    load({ retry = false }: { retry?: boolean } = {}): void {
      if (url) download.load(() => read(url), retry);
    },
  };
}

export type RegionOverlapsStore = ReturnType<typeof createRegionOverlapsStore>;

/**
 * Asks for the overlaps at the first cortical selection. Nobody asked to see this file, so a failure
 * stays in the console, the region keeps its direct links, and the next cortical selection tries again.
 */
export function syncRegionOverlaps(
  view: Pick<ViewStore, 'current'>,
  store: Pick<RegionOverlapsStore, 'load'>,
) {
  const cortical = $derived.by(() => {
    const region = view.current.selectedRegion;
    return region?.kind === 'cortex' ? region.id : null;
  });
  $effect(() => {
    if (cortical !== null) untrack(() => store.load({ retry: true }));
  });
}
