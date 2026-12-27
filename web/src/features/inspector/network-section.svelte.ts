import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own: fetched with the first selected region, and kept after.
const lazy = createLazyComponent(() => import('./NetworkSection.svelte'));

export const networkSection = lazy.view;

export function loadNetworkSection(): Promise<void> {
  return lazy.load();
}
