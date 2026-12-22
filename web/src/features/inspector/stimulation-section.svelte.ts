import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with stimulation responses first
// shows a region, and kept for every region after.
const lazy = createLazyComponent(() => import('./StimulationSection.svelte'));

export const stimulationSection = lazy.view;

export function loadStimulationSection(): Promise<void> {
  return lazy.load();
}
