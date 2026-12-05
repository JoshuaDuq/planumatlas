// The language network's state and command for the Circuits tab: opening it. `LanguageNetwork` draws it.
import { tick } from 'svelte';
import type { Excursions } from '../../lib/controller/excursion.svelte.ts';
import { languageNetworkOpen } from '../../lib/state/language-network.svelte.ts';
import type { ViewStore } from '../../lib/state/view.svelte.ts';
import type { LanguageNetwork } from '../../lib/types/index.ts';
import { scrollToTop } from '../../lib/ui/scroll.ts';
import { loadLanguageNetworkPanel } from './language-network-panel.svelte.ts';

export interface LanguageNetworkExplorerDeps {
  view: Pick<ViewStore, 'current'>;
  excursions: Pick<Excursions, 'openCortexMap'>;
  /** The manifest's record, or null on an anatomy that publishes no language network. */
  record: LanguageNetwork | null;
}

export function createLanguageNetworkExplorer({
  view,
  excursions,
  record,
}: LanguageNetworkExplorerDeps) {
  let title: HTMLElement | null = null;
  const open = $derived(languageNetworkOpen(view.current));

  return {
    available: record !== null,
    get lang() {
      return view.current.lang;
    },
    get open() {
      return open;
    },
    get record() {
      return record!;
    },

    /** Opens the map at its top, its title taking focus, as the body map does. */
    async openMap() {
      await loadLanguageNetworkPanel();
      await excursions.openCortexMap('language-network');
      await tick();
      // A newer scene command overtook the opening: no map, nothing to focus.
      if (!open) return;
      if (!title) throw new Error('The language network is not mounted.');
      scrollToTop(title);
      title.focus({ preventScroll: true });
    },

    attachTitle(element: HTMLElement) {
      title = element;
      return () => {
        if (title === element) title = null;
      };
    },
  };
}

export type LanguageNetworkExplorer = ReturnType<typeof createLanguageNetworkExplorer>;
