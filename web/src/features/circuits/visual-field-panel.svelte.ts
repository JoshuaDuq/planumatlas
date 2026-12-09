import type VisualFieldMap from './VisualFieldMap.svelte';

// The panel is a chunk of its own (BUILD-15): fetched when the map first opens, and kept after.
let component = $state<typeof VisualFieldMap | null>(null);
let loading: Promise<void> | null = null;

export const visualFieldPanel = {
  get component() {
    return component;
  },
};

export function loadVisualFieldPanel(): Promise<void> {
  loading ??= import('./VisualFieldMap.svelte')
    .then((module) => {
      component = module.default;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
