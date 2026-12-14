import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with disorder effects first
// shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./DisorderSection.svelte'));

export const disorderSection = lazy.view;

export function loadDisorderSection(): Promise<void> {
  return lazy.load();
}
