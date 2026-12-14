import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with receptor fingerprints
// first shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./ReceptorSection.svelte'));

export const receptorSection = lazy.view;

export function loadReceptorSection(): Promise<void> {
  return lazy.load();
}
