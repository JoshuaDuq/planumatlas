import { flushSync } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { RegionOverlaps } from '../core/catalog/region-overlaps.ts';
import { createRegionOverlapsStore, syncRegionOverlaps } from './region-overlaps.svelte.ts';
import type { ViewStore } from './view.svelte.ts';

const OVERLAPS: RegionOverlaps = {
  landmarks: { 'destrieux:left:29': [['hcp-mmp:left:8', 0.316, 0.206]] },
  evidence: {},
};
const URL_OF = new URL('https://planum.test/region-overlaps/cdmd.json');

let stop = () => {};
afterEach(() => {
  stop();
  vi.restoreAllMocks();
});

function fixture(read: () => Promise<RegionOverlaps>, url: URL | null = URL_OF) {
  const reader = vi.fn(read);
  let current = $state.raw<{ selectedRegion: unknown }>({ selectedRegion: null });
  const view = {
    get current() {
      return current;
    },
  } as unknown as ViewStore;
  const store = createRegionOverlapsStore({ url, read: reader });
  stop = $effect.root(() => syncRegionOverlaps(view, store));
  flushSync();
  return {
    reader,
    store,
    select(id: string, kind = 'cortex') {
      current = { selectedRegion: { id, kind } };
      flushSync();
    },
  };
}

describe('the overlaps of a brain’s atlases', () => {
  test('download at the first cortical selection, once', async () => {
    const { reader, store, select } = fixture(async () => OVERLAPS);
    select('learning:left:thalamus', 'structure');
    expect(reader).not.toHaveBeenCalled();
    select('destrieux:left:29');
    expect(reader).toHaveBeenCalledExactlyOnceWith(URL_OF);
    await expect.poll(() => store.data).toEqual(OVERLAPS);
    select('destrieux:left:30');
    expect(reader).toHaveBeenCalledTimes(1);
  });

  test('a failure is left in the console, and the next cortical selection tries again', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('HTTP 503');
    let fails = true;
    const { reader, store, select } = fixture(async () => {
      if (fails) throw error;
      return OVERLAPS;
    });
    select('destrieux:left:29');
    await expect.poll(() => said.mock.calls).toEqual([[error]]);
    expect(store.data).toBeNull();
    // The failure itself asks for nothing.
    flushSync();
    expect(reader).toHaveBeenCalledTimes(1);
    fails = false;
    select('destrieux:left:30');
    await expect.poll(() => store.data).toEqual(OVERLAPS);
  });

  test('a brain that publishes none asks for none', () => {
    const { reader, select } = fixture(async () => OVERLAPS, null);
    select('destrieux:left:29');
    expect(reader).not.toHaveBeenCalled();
  });

  test('a refused request is a failure, not an empty answer', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 404 }));
    const store = createRegionOverlapsStore({ url: URL_OF });
    store.load();
    await expect.poll(() => said.mock.calls.length).toBe(1);
    expect(store.data).toBeNull();
  });
});
