import type { LanguageNetwork } from '../../types/index.ts';
import type { EngineLanguageNetwork } from '../api.ts';

/** The map with no cortex: `show` checks what the real engine would and draws nothing. */
export function createFakeLanguageNetwork(
  record: LanguageNetwork | undefined,
): EngineLanguageNetwork {
  return {
    available: record !== undefined,
    async show() {
      if (!record) throw new Error('This anatomy publishes no language network.');
    },
  };
}
