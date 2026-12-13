import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The diagram is a chunk of its own (BUILD-15): fetched when a circuit that has one first opens, and
// kept for every lesson after, so notes mounted again draw it at once.
const lazy = createLazyComponent(() => import('./CircuitDiagram.svelte'));

export const circuitDiagram = lazy.view;

export function loadCircuitDiagram(): Promise<void> {
  return lazy.load();
}
