import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The profile is a chunk of its own, fetched as the Tracts tab opens.
const lazy = createLazyComponent(() => import('./TractProfile.svelte'));

export const tractProfilePanel = lazy.view;

export function loadTractProfile(): Promise<void> {
  return lazy.load();
}
