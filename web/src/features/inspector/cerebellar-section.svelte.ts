import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own: fetched when a brain with a cerebellar functional
// atlas first shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./CerebellarFunctionsSection.svelte'));

export const cerebellarSection = lazy.view;

export function loadCerebellarSection(): Promise<void> {
  return lazy.load();
}
