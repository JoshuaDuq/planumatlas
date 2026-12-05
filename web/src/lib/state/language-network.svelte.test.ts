import { flushSync } from 'svelte';
import { describe, expect, test } from 'vitest';
import type { CircuitSessionState } from '../core/learning/session.ts';
import { syncLanguageNetwork } from './language-network.svelte.ts';
import type { ViewStore } from './view.svelte.ts';

const CLOSED: CircuitSessionState = { circuit: null, step: 0, visited: [], route: false };
const OPEN: CircuitSessionState = { ...CLOSED, map: 'language-network' };

function fixture(fails = false) {
  const shown: boolean[] = [];
  const failures: unknown[] = [];
  const languageNetwork = {
    available: true,
    show: async (drawn: boolean) => {
      shown.push(drawn);
      if (fails) throw new Error('HTTP 503');
    },
  };
  let current = $state({ explorer: 'anatomy', lesson: CLOSED });
  const view = {
    get current() {
      return current;
    },
  } as unknown as ViewStore;
  const stop = $effect.root(() =>
    syncLanguageNetwork(languageNetwork, view, (error) => failures.push(error)),
  );
  flushSync();
  return {
    shown,
    failures,
    stop,
    set(explorer: string, lesson: CircuitSessionState) {
      current = { explorer, lesson };
      flushSync();
    },
  };
}

describe('LANG-03 the stage draws the language network exactly while it is open in front', () => {
  test('drawn on opening, lifted when another tab comes in front or the body map opens', () => {
    const { shown, set, stop } = fixture();
    expect(shown).toEqual([]);
    set('circuits', OPEN);
    expect(shown).toEqual([true]);
    set('anatomy', OPEN);
    expect(shown).toEqual([true, false]);
    set('circuits', OPEN);
    set('circuits', { ...CLOSED, map: 'body-map' });
    expect(shown).toEqual([true, false, true, false]);
    stop();
  });

  test('another change of the view redraws nothing', () => {
    const { shown, set, stop } = fixture();
    set('circuits', OPEN);
    set('circuits', { ...OPEN });
    expect(shown).toEqual([true]);
    stop();
  });

  test('a failed download is reported, not swallowed', async () => {
    const { failures, set, stop } = fixture(true);
    set('circuits', OPEN);
    await Promise.resolve();
    await Promise.resolve();
    expect(failures).toHaveLength(1);
    expect((failures[0] as Error).message).toBe('HTTP 503');
    stop();
  });

  test('an anatomy without the map draws nothing', () => {
    const shown: boolean[] = [];
    const view = { current: { explorer: 'circuits', lesson: OPEN } } as unknown as ViewStore;
    const stop = $effect.root(() =>
      syncLanguageNetwork(
        { available: false, show: async (drawn) => void shown.push(drawn) },
        view,
        () => undefined,
      ),
    );
    flushSync();
    expect(shown).toEqual([]);
    stop();
  });
});
