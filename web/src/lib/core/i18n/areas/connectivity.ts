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

// Resting functional connectivity (plan 4.1): the region sheet's section and the stage key.
export const en = {
  heading: 'Functional connectivity (resting fMRI)',
  strongest: 'Strongest correlations',
  paint: 'Paint on the brain',
  shown: (name: string) => `The brain shows resting connectivity with ${name}.`,
  note: (people: number, ages: string) =>
    `Group average of ${people} healthy adults aged ${ages} (Human Connectome Project) at rest: the correlation between each pair of Julich-Brain areas’ BOLD signals. A correlation is not a connection. r also rises with the size of the two areas, so large areas rank high more often. Values depend on preprocessing; here no global signal was regressed, so nearly every pair correlates positively.`,
  basis:
    'Measured on Julich-Brain’s volumetric map in MNI152 space, not in this brain; each area takes the parcel of its name.',
  dataset: 'Dataset (EBRAINS)',
  paper: 'Paper (Domhof et al. 2021)',
  keyTitle: (name: string) => `Resting connectivity with ${name}`,
  // Numbers arrive formatted; `to` is null for the open top step.
  step: (from: string, to: string | null) =>
    (to ? `${from} ≤ r < ${to}` : `r ≥ ${from}`).replaceAll(' ', ' '),
  keyNote: (floor: string, ground: KeyGround) =>
    `Darker colours indicate stronger group-mean correlations with the area named in the title. ${EN_AREAS[ground]} have no pair value or a rounded r below ${floor}. About half of all pairs fall below this cutoff.`,
};

export const fr: typeof en = {
  heading: 'Connectivité fonctionnelle (IRMf de repos)',
  strongest: 'Corrélations les plus fortes',
  paint: 'Peindre sur le cerveau',
  shown: (name: string) => `Le cerveau montre la connectivité de repos avec ${name}.`,
  note: (people: number, ages: string) =>
    `Moyenne de groupe de ${people} adultes en bonne santé âgés de ${ages} ans (Human Connectome Project), au repos : la corrélation entre les signaux BOLD de chaque paire d’aires de Julich-Brain. Une corrélation n’est pas une connexion. r croît aussi avec la taille des deux aires, si bien que les grandes aires sont plus souvent bien classées. Les valeurs dépendent du prétraitement ; ici, aucun signal global n’a été régressé, si bien que presque toutes les paires sont corrélées positivement.`,
  basis:
    'Mesurée sur la carte volumique de Julich-Brain dans l’espace MNI152, pas dans ce cerveau ; chaque aire prend la parcelle de son nom.',
  dataset: 'Jeu de données (EBRAINS)',
  paper: 'Article (Domhof et al. 2021)',
  keyTitle: (name: string) => `Connectivité de repos avec ${name}`,
  step: (from: string, to: string | null) =>
    (to ? `${from} ≤ r < ${to}` : `r ≥ ${from}`).replaceAll(' ', ' '),
  keyNote: (floor: string, ground: KeyGround) =>
    `Une teinte plus foncée indique une corrélation moyenne de groupe plus forte avec l’aire nommée dans le titre. ${FR_AREAS[ground]} n’ont pas de valeur pour la paire ou ont un r arrondi inférieur à ${floor}. Environ la moitié des paires sont sous ce seuil.`,
};
