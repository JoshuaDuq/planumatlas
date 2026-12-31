import type { Material } from 'three';

/** What a cut face can draw besides its solid's own colour; `hiddenGyri` leaves out white matter. */
export const CAP_LAYER = {
  labels: 1 << 0,
  hiddenGyri: 1 << 1,
  edges: 1 << 2,
  striatal: 1 << 3,
  scan: 1 << 4,
  userMap0: 1 << 5,
  userMap1: 1 << 6,
  /** The stage's light and the T1 relief in it, which the scan's own grey replaces. */
  light: 1 << 7,
};

const { labels, hiddenGyri, ...UNDISCARDED } = CAP_LAYER;
const DISCARDS = labels | hiddenGyri;
/** Every layer that discards nothing: one program holds them all. */
export const WHOLE_CAP = Object.values(UNDISCARDED).reduce((all, layer) => all | layer, 0);

/** `glsl` in the programs that draw `layer`, and in a material that does not choose its layers. */
export const inCapLayer = (layer: number, glsl: string): string => `
#if !defined(CAP_LAYERS) || (CAP_LAYERS & ${layer})
${glsl}
#endif
`;

/** Firefox on a Mac, which draws with Apple's OpenGL. On iOS it is WebKit, and names itself FxiOS. */
const onAppleOpenGl = () => /Macintosh.*Firefox\//.test(navigator.userAgent);

/**
 * Apple's OpenGL runs a long shader that holds a `discard` on the processor: seconds a frame. There, a
 * face that discards compiles only the layers it draws, and the others share one program without a
 * `discard`. Other drivers keep one program for all, so that a layer turned on never waits for another.
 */
export function selectCapLayers(material: Material, drawn: () => number): void {
  if (!onAppleOpenGl()) return;
  const layers = () => {
    const inUse = drawn();
    return inUse & DISCARDS ? inUse : WHOLE_CAP;
  };
  const defines = (material.defines ??= {});
  defines['CAP_LAYERS'] = layers();
  material.onBeforeRender = () => {
    const next = layers();
    if (next === defines['CAP_LAYERS']) return;
    defines['CAP_LAYERS'] = next;
    material.needsUpdate = true;
  };
}
