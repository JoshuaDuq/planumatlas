import { BODY_PARTS } from '../../types/index.ts';
import type { BodyMap } from '../../types/index.ts';
import { checkBodyMap } from '../../core/learning/body-map.ts';
import type { EngineBodyMap } from '../api.ts';

/** The map with no cortex: `show` checks what the real engine would and draws nothing. */
export function createFakeBodyMap(record: BodyMap | undefined): EngineBodyMap {
  return {
    available: record !== undefined,
    async show(part) {
      if (!record) throw new Error('This anatomy publishes no body map.');
      checkBodyMap(record);
      if (part !== null && part !== 'all' && !BODY_PARTS.includes(part)) {
        throw new RangeError(`No body part ${String(part)}.`);
      }
    },
  };
}
