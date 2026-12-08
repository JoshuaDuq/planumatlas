import type FtractSection from './FtractSection.svelte';

// The section is a chunk of its own (BUILD-15): fetched when a brain with F-TRACT's rates first
// shows a Julich-Brain area, and kept for every region after.
let component = $state<typeof FtractSection | null>(null);
let loading: Promise<void> | null = null;

export const ftractSection = {
  get component() {
    return component;
  },
};

export function loadFtractSection(): Promise<void> {
  loading ??= import('./FtractSection.svelte').then((module) => {
    component = module.default;
  });
  return loading;
}
