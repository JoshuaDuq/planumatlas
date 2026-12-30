import type { KeyGround } from '../../../types/index.ts';

const EN_AREAS: Record<KeyGround, string> = {
  tissue: 'Tissue-coloured regions',
  scan: 'Regions where the scan shows',
  grey: 'Grey regions',
};
const FR_AREAS: Record<KeyGround, string> = {
  tissue: 'Les régions couleur de tissu',
  scan: 'Les régions où l’IRM reste visible',
  grey: 'Les régions grises',
};

// ENIGMA's case–control differences: the stage key.
export const en = {
  keyTitle: (name: string) => `${name}: patients minus controls`,
  // Numbers arrive formatted; a bound is kept on one line.
  step: {
    smallerStrong: (split: string) => `Thinner or smaller, d\u00a0≤\u00a0−${split}`,
    smaller: (split: string) => `Thinner or smaller, d\u00a0>\u00a0−${split}`,
    larger: (split: string) => `Thicker or larger, d\u00a0<\u00a0${split}`,
    largerStrong: (split: string) => `Thicker or larger, d\u00a0≥\u00a0${split}`,
  },
  keyNote: (rate: string, ground: KeyGround) =>
    `Cohen’s d where the difference survives a ${rate} false discovery rate. ${EN_AREAS[ground]} show none or are not reported.`,
};

export const fr: typeof en = {
  keyTitle: (name: string) => `${name} : patients moins témoins`,
  step: {
    smallerStrong: (split: string) => `Plus mince ou plus petit, d\u00a0≤\u00a0−${split}`,
    smaller: (split: string) => `Plus mince ou plus petit, d\u00a0>\u00a0−${split}`,
    larger: (split: string) => `Plus épais ou plus grand, d\u00a0<\u00a0${split}`,
    largerStrong: (split: string) => `Plus épais ou plus grand, d\u00a0≥\u00a0${split}`,
  },
  keyNote: (rate: string, ground: KeyGround) =>
    `d de Cohen là où la différence survit à un taux de fausses découvertes de ${rate}. ${FR_AREAS[ground]} n’en montrent aucune ou ne sont pas rapportées.`,
};
