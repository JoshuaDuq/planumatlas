import type { LanguageNetwork } from '../../types/index.ts';
import type { EngineLanguageNetwork } from '../api.ts';

export interface FakeLanguageNetwork extends EngineLanguageNetwork {
  /** Whether the stage draws it. */
  readonly shown: boolean;
}

/** The map with no cortex: `show` checks what the real engine would and records whether it is drawn. */
export function createFakeLanguageNetwork(
  record: LanguageNetwork | undefined,
): FakeLanguageNetwork {
  let shown = false;
  return {
    available: record !== undefined,
    get shown() {
      return shown;
    },
    async show(next) {
      if (!record) throw new Error('This anatomy publishes no language network.');
      shown = next;
    },
  };
}
