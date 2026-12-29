import { flushSync } from 'svelte';
import { expect, test } from 'vitest';
import type { VisibilitySettings } from '../core/catalog/visibility.ts';
import type { EngineMapSlot } from '../engine/api.ts';
import type { Region } from '../types/index.ts';
import { createMapReach } from './map-reach.svelte.ts';

const parcel = (id: string, hemisphere: string, source_name = id) =>
  ({
    id,
    atlas: 'destrieux',
    kind: source_name === 'Medial_wall' ? 'non-region' : 'cortex',
    hemisphere,
    source_name,
  }) as unknown as Region;
const regions = new Map(
  [parcel('l', 'left'), parcel('r', 'right'), parcel('wall', 'left', 'Medial_wall')].map(
    (region) => [region.id, region],
  ),
);

function setup() {
  const view = $state({
    current: {
      atlas: 'destrieux',
      detail: 'learning',
      hemisphere: 'both',
      cortexVisible: true,
      cortexOpacity: 1,
      internalVisible: true,
      surfaceColor: 'tissue',
      hiddenRegions: new Set<string>(),
      isolatedRegion: null,
    } as unknown as VisibilitySettings,
  });
  const map = $state({ slot: 0, placed: 1, drawn: true, playing: false });
  const asked: ((reach: Map<string, number | null>) => void)[] = [];
  const engine = {
    maps: [
      { cortexReach: () => new Promise((resolve) => asked.push(resolve)) },
    ] as unknown as EngineMapSlot[],
  };
  let store!: ReturnType<typeof createMapReach>;
  const stop = $effect.root(() => {
    store = createMapReach({ engine, view, userMap: { maps: [map] }, regions });
  });
  flushSync();
  return { view, map, asked, store, stop };
}
const settled = () => new Promise((resolve) => setTimeout(resolve));

test('NVLT-28 · only the cortex on screen counts, and none on screen says nothing', async () => {
  const { view, asked, store, stop } = setup();
  expect(store.of(0)).toBeNull();
  const measured = store.settled(0).then(() => store.of(0));
  await settled();
  asked[0]!(new Map([...Object.entries({ l: 2, r: 5, wall: 9 }), ['none', null]]));
  // The medial wall is covered by the internal anatomy.
  expect(await measured).toEqual({ largest: 5 });
  view.current = { ...view.current, hemisphere: 'left' };
  expect(store.of(0)).toEqual({ largest: 2 });
  view.current = { ...view.current, internalVisible: false };
  expect(store.of(0)).toEqual({ largest: 9 });
  view.current = { ...view.current, cortexVisible: false };
  expect(store.of(0)).toBeNull();
  expect(asked).toHaveLength(1);
  stop();
});

test('NVLT-28 · each extent and atlas is measured anew, and the last answer is dropped meanwhile', async () => {
  const { view, map, asked, store, stop } = setup();
  asked[0]!(new Map([['l', null]]));
  await settled();
  expect(store.of(0)).toEqual({ largest: null });
  map.placed = 2;
  flushSync();
  expect(store.of(0)).toBeNull();
  view.current = { ...view.current, atlas: 'dk' };
  flushSync();
  expect(asked).toHaveLength(3);
  asked[1]!(new Map([['l', 8]]));
  await settled();
  expect(store.of(0)).toBeNull();
  map.playing = true;
  flushSync();
  expect(asked).toHaveLength(3);
  stop();
});
