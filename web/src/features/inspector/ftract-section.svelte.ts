import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when a brain with F-TRACT's rates first
// shows a Julich-Brain area, and kept for every region after.
const lazy = createLazyComponent(() => import('./FtractSection.svelte'));

export const ftractSection = lazy.view;

export function loadFtractSection(): Promise<void> {
  return lazy.load();
}
