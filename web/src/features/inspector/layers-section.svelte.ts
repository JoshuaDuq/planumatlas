import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with cortical layers first
// shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./LayersSection.svelte'));

export const layersSection = lazy.view;

export function loadLayersSection(): Promise<void> {
  return lazy.load();
}
