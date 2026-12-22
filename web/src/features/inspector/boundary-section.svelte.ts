import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with boundary certainties
// first shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./BoundarySection.svelte'));

export const boundarySection = lazy.view;

export function loadBoundarySection(): Promise<void> {
  return lazy.load();
}
