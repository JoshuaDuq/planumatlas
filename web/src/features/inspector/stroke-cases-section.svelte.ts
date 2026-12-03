import type StrokeCasesSection from './StrokeCasesSection.svelte';

// The section is a chunk of its own (BUILD-15): fetched when a brain with a published cohort first
// shows a region, and kept for every region after.
let component = $state<typeof StrokeCasesSection | null>(null);
let loading: Promise<void> | null = null;

export const strokeCasesSection = {
  get component() {
    return component;
  },
};

export function loadStrokeCasesSection(): Promise<void> {
  loading ??= import('./StrokeCasesSection.svelte').then((module) => {
    component = module.default;
  });
  return loading;
}
