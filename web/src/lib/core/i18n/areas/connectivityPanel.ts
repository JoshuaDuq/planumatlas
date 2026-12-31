// Resting functional connectivity in the region sheet, loaded with its section.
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
};
