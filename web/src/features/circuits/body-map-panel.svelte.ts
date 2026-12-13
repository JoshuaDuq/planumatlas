import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The panel is a chunk of its own (BUILD-15): fetched when the map first opens, and kept after.
const lazy = createLazyComponent(() => import('./BodyMap.svelte'), { retry: true });

export const bodyMapPanel = lazy.view;

export function loadBodyMapPanel(): Promise<void> {
  return lazy.load();
}
