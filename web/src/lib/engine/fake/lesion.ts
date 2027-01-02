import { requireRadius } from '../../core/lesion/sphere.ts';
import { lesionBundles } from '../../core/lesion/tracts.ts';
import type { EngineLesion, LesionMeasurement } from '../api.ts';

const EMPTY: LesionMeasurement = {
  volume: 0,
  tissue: { cortex: 0, white: 0, deep: 0, fluid: 0, outside: 0 },
  regions: new Map(),
  sizes: new Map(),
  centre: { tissue: 'outside', region: null },
  tissueOf: new Map(),
};

/**
 * The lesion with no volumes: it keeps the real validation and the real choice of bundles, answers an
 * empty measurement, and counts every streamline as missed.
 */
export function createFakeLesion({
  bundles,
  displaced,
  assemble,
}: {
  /** The anatomy's own bundles, or null when its tracts are another subject's. */
  bundles: readonly { id: string }[] | null;
  /** The anatomy is drawn away from where it lies, which hides the sphere. */
  displaced: () => boolean;
  /** What is drawn where the anatomy lies puts an exploded brain back together. */
  assemble: () => void;
}): EngineLesion {
  const lesion: EngineLesion = {
    get drawn() {
      return !displaced();
    },
    show(sphere) {
      if (!sphere) return;
      requireRadius(sphere);
      assemble();
    },
    setPlacing(next) {
      if (next) assemble();
    },
    async measure(sphere) {
      requireRadius(sphere);
      return EMPTY;
    },
    tractBundles(sphere) {
      requireRadius(sphere);
      return bundles ? lesionBundles(bundles, sphere) : [];
    },
    async measureTracts(sphere, onBundle) {
      const ids = lesion.tractBundles(sphere);
      return ids.map((id, index) => {
        onBundle?.(index + 1, ids.length);
        return { id, crossing: 0, total: 4 };
      });
    },
    async showTract(id, sphere) {
      requireRadius(sphere);
      if (!bundles?.some((bundle) => bundle.id === id)) {
        throw new RangeError(`Unknown tract bundle: ${id}`);
      }
      assemble();
    },
    clearTract() {},
  };
  return lesion;
}
