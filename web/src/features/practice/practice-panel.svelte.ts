import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The panel, its wording, the rounds and the definitions are a chunk of their own.
const lazy = createLazyComponent(() => import('./PracticePanel.svelte'));

export const practicePanel = lazy.view;

export function loadPracticePanel(): Promise<void> {
  return lazy.load();
}
