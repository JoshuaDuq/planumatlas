import type { KeyGround } from '../../../types/index.ts';
import type { DisorderMeasure } from '../../catalog/disorder-effects.ts';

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

// ENIGMA's case–control differences: the region sheet's section and the stage key.
export const en = {
  heading: 'Case–control differences',
  compare: 'Explore both hemispheres · all estimates',
  measure: {
    thickness: 'Cortical thickness, patients minus controls (Cohen’s\u00a0d)',
    volume: 'Volume adjusted for head size, patients minus controls (Cohen’s\u00a0d)',
  } satisfies Record<DisorderMeasure, string>,
  direction: {
    thickness: { smaller: 'thinner', larger: 'thicker' },
    volume: { smaller: 'smaller', larger: 'larger' },
  } satisfies Record<DisorderMeasure, { smaller: string; larger: string }>,
  pooled: 'both sides together',
  beyondPaper: 'not significant in the paper',
  none: 'No disorder’s difference here survives its table’s false discovery rate.',
  // A row paints its disorder; said with the row's name.
  paint: (name: string, meta: string) => `Paint ${name}, ${meta}, on the brain`,
  shown: (name: string) => `On the brain: ${name}.`,
  cohort: (patients: string, controls: string) =>
    `Median counts per region were ${patients} patients and ${controls} controls`,
  note: (rate: string) =>
    `ENIGMA working groups compared patients and controls across sites. Adjustments vary by study and measure. Only differences that survive each table’s ${rate} false discovery rate are listed. They compare group averages. The groups overlap, by about 92% at d\u00a00.2 and 34% at d\u00a01.9, so no difference describes one person.`,
  basis: {
    thickness:
      'Reported per Desikan-Killiany region, the atlas a painted disorder is shown on; not measured in this brain.',
    volume: 'Reported per FreeSurfer structure; not measured in this brain.',
  } satisfies Record<DisorderMeasure, string>,
  unit: (structure: string) =>
    `This teaching-set unit takes the differences reported for the whole FreeSurfer structure “${structure}”, which most of it lies in.`,
  paper: 'Paper',
  toolbox: 'Data (ENIGMA Toolbox)',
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
  heading: 'Différences cas–témoins',
  compare: 'Explorer les deux hémisphères · toutes les estimations',
  measure: {
    thickness: 'Épaisseur corticale, patients moins témoins (d\u00a0de\u00a0Cohen)',
    volume: 'Volume ajusté à la taille de la tête, patients moins témoins (d\u00a0de\u00a0Cohen)',
  },
  direction: {
    thickness: { smaller: 'plus mince', larger: 'plus épais' },
    volume: { smaller: 'plus petit', larger: 'plus grand' },
  },
  pooled: 'les deux côtés réunis',
  beyondPaper: 'non significatif dans l’article',
  none: 'Aucune différence d’un trouble ne survit ici au taux de fausses découvertes de son tableau.',
  paint: (name: string, meta: string) => `Peindre ${name}, ${meta}, sur le cerveau`,
  shown: (name: string) => `Sur le cerveau\u202f: ${name}.`,
  cohort: (patients: string, controls: string) =>
    `Les effectifs médians par région étaient de ${patients} patients et ${controls} témoins`,
  note: (rate: string) =>
    `Les groupes de travail du consortium ENIGMA ont comparé patients et témoins dans plusieurs centres. Les ajustements varient selon l’étude et la mesure. Seules les différences qui survivent au taux de fausses découvertes de ${rate} de chaque tableau sont listées. Elles comparent des moyennes de groupes. Les groupes se recouvrent, à environ 92 % pour d\u00a0=\u00a00,2 et à 34 % pour d\u00a0=\u00a01,9, si bien qu’aucune différence ne décrit une personne.`,
  basis: {
    thickness:
      'Rapportée par région de Desikan-Killiany, l’atlas sur lequel un trouble peint est montré ; non mesurée dans ce cerveau.',
    volume: 'Rapporté par structure FreeSurfer ; non mesuré dans ce cerveau.',
  },
  unit: (structure: string) =>
    `Cette unité de l’ensemble pédagogique reçoit les différences rapportées pour toute la structure FreeSurfer «\u00a0${structure}\u00a0», qui en contient la plus grande partie.`,
  paper: 'Article',
  toolbox: 'Données (ENIGMA Toolbox)',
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
