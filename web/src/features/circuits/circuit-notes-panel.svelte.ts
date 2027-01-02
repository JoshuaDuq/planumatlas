import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The notes are a chunk of their own: fetched when the Circuits tab first opens, and kept after.
const lazy = createLazyComponent(() => import('./CircuitNotes.svelte'));

export const circuitNotesPanel = lazy.view;

export function loadCircuitNotes(): Promise<void> {
  return lazy.load();
}
