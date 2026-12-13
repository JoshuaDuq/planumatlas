import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with a published cohort first
// shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./StrokeCasesSection.svelte'));

export const strokeCasesSection = lazy.view;

export function loadStrokeCasesSection(): Promise<void> {
  return lazy.load();
}
