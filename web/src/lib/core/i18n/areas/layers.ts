// BigBrain's cell densities by cortical layer: the region sheet's section.
export const en = {
  heading: 'Cell density by layer (BigBrain)',
  tableCaption: 'The density of cells counted in each cortical layer of this area',
  columns: {
    layer: 'Layer',
    cells: 'Cells per (0.1 mm)³',
  },
  patches: (count: number, area: string) =>
    `Mean over ${count} image patches of ${area} in BigBrain, the post-mortem brain of a 65-year-old man, ± one standard deviation. The layers were drawn by hand.`,
  note: 'The count covers all cell bodies detected by the algorithm, including those of non-neuronal cells. The densities reach the brain shown here by the name of the area, and are the same on both sides.',
  failed: 'The cell densities could not be downloaded.',
  retry: 'Retry',
  cellData: 'Cells (EBRAINS)',
};

export const fr: typeof en = {
  heading: 'Densité cellulaire par couche (BigBrain)',
  tableCaption: 'La densité des cellules comptées dans chaque couche corticale de cette aire',
  columns: {
    layer: 'Couche',
    cells: 'Cellules par (0,1 mm)³',
  },
  patches: (count: number, area: string) =>
    `Moyenne sur ${count} images de ${area} dans BigBrain, le cerveau d’un homme de 65 ans examiné après sa mort, ± un écart-type. Les couches ont été tracées à la main.`,
  note: 'Le décompte inclut tous les corps cellulaires détectés par l’algorithme, y compris ceux des cellules non neuronales. Les densités sont reportées sur le cerveau affiché d’après le nom de l’aire et sont les mêmes des deux côtés.',
  failed: 'Les densités cellulaires n’ont pas pu être téléchargées.',
  retry: 'Réessayer',
  cellData: 'Cellules (EBRAINS)',
};
