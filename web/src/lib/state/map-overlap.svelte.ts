import { untrack } from 'svelte';
import { domainPaint } from '../core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../core/catalog/neuropsych-domains.ts';
import { comparesMap, MAP_OVERLAP } from '../core/state/paint.ts';
import type { PaintState } from '../core/state/paint.ts';
import type { OverlapAreas } from '../core/user-map/overlap.ts';
import type { EngineUserMap } from '../engine/api.ts';
import type { MapLayer } from './user-map.svelte.ts';

/** What the open function's profile says of the reader's map drawn against it. */
export interface MapOverlapFacts {
  title: string;
  threshold: number;
  /** Null until measured for the map, threshold and paint drawn now. */
  areas: OverlapAreas | null;
  /** Why that measurement failed; null unless it did. */
  error: unknown;
  /** Measures it again after a failure. */
  retry: () => void;
}

/**
 * The reader's drawn map against the open function: the engine draws it in the overlap colours while
 * `comparesMap` holds, one map alone being drawn, and the cortex both cover is measured for each map,
 * threshold and paint drawn.
 */
export function createMapOverlap({
  engine,
  view,
  userMap,
  domains,
}: {
  engine: Pick<EngineUserMap, 'setOverlap' | 'maps'>;
  view: { readonly current: PaintState };
  userMap: {
    readonly drawnMaps: readonly Pick<MapLayer, 'slot' | 'placed' | 'settings' | 'title'>[];
  };
  domains: NeuropsychDomains;
}) {
  const alone = $derived(userMap.drawnMaps.length === 1 ? userMap.drawnMaps[0]! : null);
  const on = $derived(comparesMap(view.current, alone !== null, domains));
  // The painted areas, as `paintFor` paints them, and what a measurement is of.
  const asked = $derived.by(() => {
    if (!on) return null;
    const { selectedFunction, atlas, paintFrom } = view.current;
    const paint = domainPaint(domains, selectedFunction!, atlas, paintFrom ?? domains.threshold_z);
    const { slot, placed, settings } = alone!;
    return {
      key: JSON.stringify([paint.id, atlas, slot, placed, settings.threshold]),
      slot,
      regions: [...paint.colors.keys()],
    };
  });
  const key = $derived(asked?.key ?? null);
  let measured = $state.raw<{ key: string; areas: OverlapAreas } | null>(null);
  let failed = $state.raw<{ key: string; error: unknown } | null>(null);
  let attempt = $state(0);
  const retry = () => void attempt++;

  $effect.pre(() => engine.setOverlap(on ? MAP_OVERLAP : null));
  $effect(() => {
    void attempt;
    // The key alone: another view of the same map and paint is not measured again.
    if (key === null) return;
    const { slot, regions } = untrack(() => asked!);
    let current = true;
    failed = null;
    engine.maps[slot]!.overlapAreas(regions).then(
      (areas) => {
        if (current) measured = { key, areas };
      },
      (error: unknown) => {
        if (!current) return;
        console.error(error);
        failed = { key, error };
      },
    );
    return () => {
      current = false;
    };
  });

  return {
    get current(): MapOverlapFacts | null {
      if (!asked) return null;
      return {
        title: alone!.title,
        threshold: alone!.settings.threshold,
        areas: measured?.key === asked.key ? measured.areas : null,
        error: failed?.key === asked.key ? failed.error : null,
        retry,
      };
    },
  };
}

export type MapOverlap = ReturnType<typeof createMapOverlap>;
