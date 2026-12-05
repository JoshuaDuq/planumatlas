import { fetchAsset } from '../core/assets/asset-cache.ts';
import type { Networks17Shares } from '../core/catalog/networks-17.ts';
import type { Networks17, Region } from '../types/index.ts';

export type Networks17State =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: Networks17Shares }
  | { status: 'error'; error: unknown };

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
  let state = $state.raw<Networks17State>({ status: 'idle' });
  return {
    get state() {
      return state;
    },
    /** The shares, once they are in. */
    get shares(): Networks17Shares | null {
      return state.status === 'ready' ? state.data : null;
    },
    load({ retry = false }: { retry?: boolean } = {}): void {
      if (!url || !record || (state.status !== 'idle' && !(retry && state.status === 'error')))
        return;
      state = { status: 'loading' };
      // The reader comes with the file: nothing of it is needed before (BUILD-15).
      Promise.all([fetch(url), import('../core/catalog/networks-17.ts')])
        .then(([buffer, { readNetworks17Shares }]) =>
          readNetworks17Shares(JSON.parse(new TextDecoder().decode(buffer)), regions, record),
        )
        .then(
          (data) => (state = { status: 'ready', data }),
          (error: unknown) => {
            state = { status: 'error', error };
            console.error(error);
          },
        );
    },
  };
}

export type Networks17Store = ReturnType<typeof createNetworks17Store>;
