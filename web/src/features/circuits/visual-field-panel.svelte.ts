import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The panel is a chunk of its own (BUILD-15): fetched when the map first opens, and kept after.
const lazy = createLazyComponent(() => import('./VisualFieldMap.svelte'), { retry: true });

export const visualFieldPanel = lazy.view;

export function loadVisualFieldPanel(): Promise<void> {
  return lazy.load();
}
