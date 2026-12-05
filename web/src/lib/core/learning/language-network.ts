import { POSITIVE_RAMP } from '../user-map/display.ts';
import type { LanguageNetwork, Rgb } from '../../types/index.ts';

/** The grey the stage leaves the cortex in under the floor, unlit: the published cortex colour's luminance. */
export const UNDER_FLOOR: Rgb = [173, 173, 173];

/**
 * The colour a share draws in, FSL's red–yellow from the display's floor (red) to its top (yellow), held
 * beyond it; null under the floor, where the cortex keeps its grey.
 */
export function languageColour(
  share: number,
  [floor, top]: LanguageNetwork['display'],
): Rgb | null {
  if (!(share >= floor)) return null;
  const t = Math.min(1, (share - floor) / (top - floor));
  const [low, high] = POSITIVE_RAMP;
  return [0, 1, 2].map((channel) =>
    Math.round(255 * (low[channel]! + (high[channel]! - low[channel]!) * t)),
  ) as unknown as Rgb;
}

/** The colour of each published byte from 1 to `levels`, the share it stands for drawn as above. */
export const languageColours = ({ levels, display }: Pick<LanguageNetwork, 'levels' | 'display'>) =>
  Array.from({ length: levels }, (_, index) => languageColour((index + 1) / levels, display));
