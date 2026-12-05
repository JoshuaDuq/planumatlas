import type LanguageNetwork from './LanguageNetwork.svelte';

// The panel is a chunk of its own (BUILD-15): fetched when the map first opens, and kept after.
let component = $state<typeof LanguageNetwork | null>(null);
let loading: Promise<void> | null = null;

export const languageNetworkPanel = {
  get component() {
    return component;
  },
};

export function loadLanguageNetworkPanel(): Promise<void> {
  loading ??= import('./LanguageNetwork.svelte')
    .then((module) => {
      component = module.default;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
