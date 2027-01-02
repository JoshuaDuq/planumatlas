import type { LesionSphere } from '../../types/index.ts';

const SIDE = /-(left|right)$/;
const WHOLE_CALLOSUM = 'cc-1';

/** A bundle as its catalog lists it (`TractBundle`), as far as the choice reads it. */
export interface LesionBundle {
  id: string;
  past_midline_mm?: number;
}

/**
 * The bundles a lesion's tracts are counted in: those of a side the sphere reaches, as far as each
 * passes x = 0 onto the other, then the bundles whose id names no side, which cross the midline (the
 * callosal segments, the middle cerebellar peduncle). The whole callosum is left out: on CDMD its seven
 * segments cover it at half its download, and the template's report says that it is not counted.
 */
export function lesionBundles(bundles: readonly LesionBundle[], sphere: LesionSphere): string[] {
  const [x] = sphere.centre;
  const reached = ({ id, past_midline_mm: past = 0 }: LesionBundle) => {
    const side = SIDE.exec(id)?.[1];
    return side === 'left' ? x - sphere.radius < past : side && x + sphere.radius > -past;
  };
  const midline = bundles.filter(({ id }) => !SIDE.test(id) && id !== WHOLE_CALLOSUM);
  return [...bundles.filter(reached), ...midline].map(({ id }) => id);
}
