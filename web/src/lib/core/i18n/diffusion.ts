import * as diffusionText from './areas/diffusion.ts';
import { t } from './index.ts';

/** The stable codes a diffusion-panel failure is shown by; the English detail stays in the console. */
export type DiffusionErrorCode = keyof typeof diffusionText.en.errors;

/** The words for a failure's code, which `diffusionErrorCode` derives from the error. */
export const diffusionError = (lang: string, code: DiffusionErrorCode): string =>
  t(lang, 'diffusion').errors[code];
