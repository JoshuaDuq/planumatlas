import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// What follows a profile's heading and status is a chunk of its own (BUILD-15): fetched when the
// Deficits tab first opens, and kept after.
const lazy = createLazyComponent(() => import('./ProfileBody.svelte'), { retry: true });

export const profileBodyPanel = lazy.view;

export function loadProfileBody(): Promise<void> {
  return lazy.load();
}
