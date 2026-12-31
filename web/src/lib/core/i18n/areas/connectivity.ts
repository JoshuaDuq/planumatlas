import type { KeyGround } from '../../../types/index.ts';

const EN_AREAS: Record<KeyGround, string> = {
  tissue: 'Tissue-coloured areas',
  scan: 'Areas where the scan shows',
  grey: 'Grey areas',
};
const FR_AREAS: Record<KeyGround, string> = {
  tissue: 'Les aires couleur de tissu',
  scan: 'Les aires où l’IRM reste visible',
  grey: 'Les aires grises',
};

// The stage key of resting functional connectivity. The region sheet's section has its own wording
// (connectivityPanel.ts), loaded with it.
export const en = {
  keyTitle: (name: string) => `Resting connectivity with ${name}`,
  // Numbers arrive formatted; `to` is null for the open top step.
  step: (from: string, to: string | null) =>
    (to ? `${from} ≤ r < ${to}` : `r ≥ ${from}`).replaceAll(' ', ' '),
  keyNote: (floor: string, ground: KeyGround) =>
    `Darker colours indicate stronger group-mean correlations with the area named in the title. ${EN_AREAS[ground]} have no pair value or a rounded r below ${floor}. About half of all pairs fall below this cutoff.`,
};

export const fr: typeof en = {
  keyTitle: (name: string) => `Connectivité de repos avec ${name}`,
  step: (from: string, to: string | null) =>
    (to ? `${from} ≤ r < ${to}` : `r ≥ ${from}`).replaceAll(' ', ' '),
  keyNote: (floor: string, ground: KeyGround) =>
    `Une teinte plus foncée indique une corrélation moyenne de groupe plus forte avec l’aire nommée dans le titre. ${FR_AREAS[ground]} n’ont pas de valeur pour la paire ou ont un r arrondi inférieur à ${floor}. Environ la moitié des paires sont sous ce seuil.`,
};
