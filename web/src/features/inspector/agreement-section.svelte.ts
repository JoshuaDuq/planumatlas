import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with a segmentation comparison
// first shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./AgreementSection.svelte'));

export const agreementSection = lazy.view;

export function loadAgreementSection(): Promise<void> {
  return lazy.load();
}
