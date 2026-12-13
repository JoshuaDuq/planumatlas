import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The data popover's lists are a chunk of their own (BUILD-15): fetched on the first intent, and kept
// for every bar after.
const lazy = createLazyComponent(() => import('./DataLists.svelte'));

export const dataLists = lazy.view;

export function loadLists(): Promise<void> {
  return lazy.load();
}
