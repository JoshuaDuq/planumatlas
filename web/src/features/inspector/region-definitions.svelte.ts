import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The texts are a chunk of their own: fetched with the first selected region.
const lazy = createLazyComponent(async () => ({
  default: await import('../../lib/core/catalog/region-definitions.ts'),
}));

export const regionDefinitions = {
  /** Looks a region's definition up; null until the texts are here. */
  get of() {
    return lazy.view.component?.default ?? null;
  },
  /** Finds the region a definition's connection names; null until the texts are here. */
  get partnerOf() {
    return lazy.view.component?.partnerOf ?? null;
  },
  /** Splits a definition around the functions it links; null until the texts are here. */
  get linkedText() {
    return lazy.view.component?.linkedText ?? null;
  },
  /** Looks up a region's placement note; null until the texts are here. */
  get noteOf() {
    return lazy.view.component?.noteOf ?? null;
  },
  /** Looks up what anatomical studies say of a region's supply; null until the texts are here. */
  get supplyOf() {
    return lazy.view.component?.supplyOf ?? null;
  },
};

export function loadRegionDefinitions(): Promise<void> {
  return lazy.load();
}
