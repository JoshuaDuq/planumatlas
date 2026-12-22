/** The Lesion tool's popover and its key on the stage; its report's wording is `lesion`. */
export const en = {
  radius: 'Radius',
  // What a click on the brain does while the Lesion popover is open.
  click: 'A click on the brain',
  clicks: { select: 'Selects a region', place: 'Places the lesion' },
  placeHint: 'Click the brain or a cut face to place its centre.',
  moveHint: 'Click the brain or a cut face to move its centre.',
  showReport: 'Show the report',
  remove: 'Remove',
  centre: (point: string) => `Centre ${point} surface RAS`,
  keyFunctionsTitle: 'Functions the lesion reaches',
  keyFunctionsNote:
    'Each function’s whole territory, one colour per function in rank order; an area several functions share takes the first one’s colour.',
  keyTitle: 'Findings near the lesion',
  keyNote:
    'One colour per finding, in rank order; a region several findings cite takes the first one’s colour.',
};

export const fr: typeof en = {
  radius: 'Rayon',
  click: 'Un clic sur le cerveau',
  clicks: { select: 'Sélectionne une région', place: 'Place la lésion' },
  placeHint: 'Cliquez sur le cerveau ou une face de coupe pour placer son centre.',
  moveHint: 'Cliquez sur le cerveau ou une face de coupe pour déplacer son centre.',
  showReport: 'Afficher le rapport',
  remove: 'Retirer',
  centre: (point: string) => `Centre ${point}, RAS de surface`,
  keyFunctionsTitle: 'Fonctions atteintes par la lésion',
  keyFunctionsNote:
    'Le territoire entier de chaque fonction, une couleur par fonction dans l’ordre du classement\u202f; une aire partagée par plusieurs fonctions prend la couleur de la première.',
  keyTitle: 'Constats près de la lésion',
  keyNote:
    'Une couleur par constat, dans l’ordre du classement ; une région citée par plusieurs constats prend la couleur du premier.',
};
