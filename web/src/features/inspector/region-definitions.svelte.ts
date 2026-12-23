import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The texts are a chunk of their own: fetched with the first selected region.
const lazy = createLazyComponent(() => import('../../lib/core/catalog/region-definitions.ts'));

export const regionDefinitions = {
  /** Looks a region's definition up; null until the texts are here. */
  get of() {
    return lazy.view.component;
  },
};

export function loadRegionDefinitions(): Promise<void> {
  return lazy.load();
}
