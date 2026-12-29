import type { StrokeCases } from '../../core/catalog/stroke-cases.ts';
import type { EngineStrokeCases } from '../api.ts';

/** The cohort without solids: `show` checks what the real engine would and draws nothing. */
export function createFakeStrokeCases(
  data: StrokeCases | undefined,
  /** Drawn where the anatomy lies, a case puts an exploded brain back together. */
  assemble: () => void,
): EngineStrokeCases {
  return {
    available: data !== undefined,
    async cases() {
      if (!data) throw new Error('This anatomy publishes no stroke cases.');
      return data;
    },
    async show(ids) {
      if (ids.length && !data) throw new Error('This anatomy publishes no stroke cases.');
      if (ids.length > 2) throw new RangeError('At most two stroke cases are drawn at once.');
      for (const id of ids) {
        if (!data!.cases.some((entry) => entry.id === id)) throw new Error(`No stroke case ${id}.`);
      }
      if (ids.length) assemble();
    },
  };
}
