import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The profile is a chunk of its own (BUILD-15): fetched when a function first opens, and kept after.
const lazy = createLazyComponent(() => import('./FunctionProfile.svelte'), { retry: true });

export const functionProfilePanel = lazy.view;

export function loadFunctionProfile(): Promise<void> {
  return lazy.load();
}
