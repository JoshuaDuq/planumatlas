import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with functional connectivity first
// shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./ConnectivitySection.svelte'));

export const connectivitySection = lazy.view;

export function loadConnectivitySection(): Promise<void> {
  return lazy.load();
}
