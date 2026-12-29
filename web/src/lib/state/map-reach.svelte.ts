import { tick, untrack } from 'svelte';
import { visibilityOf } from '../core/catalog/visibility.ts';
import type { VisibilitySettings } from '../core/catalog/visibility.ts';
import type { EngineUserMap } from '../engine/api.ts';
import type { Region } from '../types/index.ts';
import type { MapLayer } from './user-map.svelte.ts';

/**
 * The largest magnitude each drawn map has on the cortex on screen, so that its key can say when
 * nothing there is in range. Measured for each map, extent and atlas; a playing series is not.
 */
export function createMapReach({
  engine,
  view,
  userMap,
  regions,
}: {
  engine: Pick<EngineUserMap, 'maps'>;
  view: { readonly current: VisibilitySettings };
  userMap: { readonly maps: readonly Pick<MapLayer, 'slot' | 'placed' | 'drawn' | 'playing'>[] };
  regions: ReadonlyMap<string, Region>;
}) {
  const asked: Promise<void>[] = [];
  let measured = $state.raw<Readonly<Record<number, ReadonlyMap<string, number | null>>>>({});

  for (const map of userMap.maps) {
    const { slot } = map;
    const key = $derived(map.drawn && !map.playing ? `${view.current.atlas}/${map.placed}` : null);
    $effect(() => {
      if (key === null) return;
      let current = true;
      asked[slot] = engine.maps[slot]!.cortexReach().then(
        (reach) => {
          if (current) measured = { ...measured, [slot]: reach };
        },
        (error: Error) => {
          if (current && error.name !== 'AbortError') console.error(error);
        },
      );
      return () => {
        current = false;
        const { [slot]: _, ...others } = untrack(() => measured);
        measured = others;
      };
    });
  }

  return {
    /** Settles once the map a slot draws now is measured, or could not be. */
    async settled(slot: number): Promise<void> {
      await tick();
      await asked[slot];
    },
    /** Null until it is measured, or while no cortex is on screen; `largest` is null where the map has no value. */
    of(slot: number): { largest: number | null } | null {
      const reach = measured[slot];
      if (!reach) return null;
      let shown = false;
      let largest: number | null = null;
      for (const [id, magnitude] of reach) {
        const region = regions.get(id);
        if (!region || !visibilityOf(region, view.current).visible) continue;
        shown = true;
        if (magnitude !== null && magnitude > (largest ?? -1)) largest = magnitude;
      }
      return shown ? { largest } : null;
    },
  };
}

export type MapReach = ReturnType<typeof createMapReach>;
