import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain that declares atlas comparisons
// first shows a cortical region, and kept for every region after.
const lazy = createLazyComponent(() => import('./AtlasComparison.svelte'));

export const atlasComparison = lazy.view;

export function loadAtlasComparison(): Promise<void> {
  return lazy.load();
}
