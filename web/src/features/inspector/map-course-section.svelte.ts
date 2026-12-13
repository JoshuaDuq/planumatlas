import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The section is a chunk of its own (BUILD-15): fetched when the reader's first series is read, and
// kept for every region after.
const lazy = createLazyComponent(() => import('./MapCourseSection.svelte'));

export const mapCourseSection = lazy.view;

export function loadMapCourseSection(): Promise<void> {
  return lazy.load();
}
