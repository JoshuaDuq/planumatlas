import type { KeyGround } from '../../../types/index.ts';

const EN_REGIONS: Record<KeyGround, string> = {
  tissue: 'tissue-coloured regions',
  scan: 'regions where the scan shows',
  grey: 'grey regions',
};
const FR_REGIONS: Record<KeyGround, string> = {
  tissue: 'les régions couleur tissu',
  scan: 'les régions où l’IRM reste visible',
  grey: 'les régions grises',
};

export const en = {
  // `ground` is what shows where nothing is painted; null when that includes a cited region.
  keyAll: (ground: KeyGround | null) =>
    `One colour per finding; a region several findings cite takes the first one’s colour${ground ? `, and ${EN_REGIONS[ground]} are not cited` : ''}. Choose a finding to show it alone.`,
  keyOne: (ground: KeyGround | null) =>
    `The regions this finding cites${ground ? `; ${EN_REGIONS[ground]} are not cited` : ''}.`,
  keyAbsent: 'A hatched finding cites a site that this view does not colour, or no mapped region.',
  keyPicked: 'Only this finding’s regions are coloured.',
  allFindings: 'All findings',
  shared: 'Shared regions',
};

export const fr: typeof en = {
  keyAll: (ground: KeyGround | null) =>
    `Une couleur par constat\u202f; une région citée par plusieurs constats prend la couleur du premier${ground ? `, et ${FR_REGIONS[ground]} ne sont pas citées` : ''}. Choisissez un constat pour l’afficher seul.`,
  keyOne: (ground: KeyGround | null) =>
    `Les régions que cite ce constat${ground ? `\u202f; ${FR_REGIONS[ground]} ne sont pas citées` : ''}.`,
  keyAbsent:
    'Un constat hachuré cite un site que cette vue ne colore pas, ou aucune région cartographiée.',
  keyPicked: 'Seules les régions de ce constat sont colorées.',
  allFindings: 'Tous les constats',
  shared: 'Régions partagées',
};
