import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The panel is a chunk of its own (BUILD-15): fetched when the map first opens, and kept after.
const lazy = createLazyComponent(() => import('./LanguageNetwork.svelte'), { retry: true });

export const languageNetworkPanel = lazy.view;

export function loadLanguageNetworkPanel(): Promise<void> {
  return lazy.load();
}
