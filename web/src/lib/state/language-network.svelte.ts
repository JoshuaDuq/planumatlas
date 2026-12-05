import { untrack } from 'svelte';
import type { EngineLanguageNetwork } from '../engine/api.ts';
import type { View, ViewStore } from './view.svelte.ts';

/** The language network is drawn while it is open in front on Circuits. */
export const languageNetworkOpen = ({ explorer, lesson }: Pick<View, 'explorer' | 'lesson'>) =>
  explorer === 'circuits' && lesson.map === 'language-network';

/** The stage draws the map exactly while it is open in front. */
export function syncLanguageNetwork(
  languageNetwork: Pick<EngineLanguageNetwork, 'available' | 'show'>,
  view: Pick<ViewStore, 'current'>,
  fail: (error: unknown) => void,
) {
  if (!languageNetwork.available) return;
  let drawn = false;
  $effect(() => {
    const shown = languageNetworkOpen(view.current);
    untrack(() => {
      if (shown === drawn) return;
      drawn = shown;
      languageNetwork.show(shown).catch(fail);
    });
  });
}
