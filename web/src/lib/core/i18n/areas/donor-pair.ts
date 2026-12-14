export const en = {
  origin:
    'These sections come from NextBrain donors. The brain in the atlas is a separate reference.',
  find: 'Search by structure, group or NextBrain code',
  same: 'Same donor only',
  other: 'Choose another section',
  n: (value: number) => `${value} ${value === 1 ? 'section' : 'sections'}`,
  noMatch: 'No matching section. Try a shorter name or include other donors.',
  donor: (id: number) => `Donor ${id}`,
  source: 'Study deposit',
  record: 'Plate record',
  method: 'Scale, limits and sources',
  zoom: 'Shared zoom',
  width: (v: string) => `${v} across each view`,
  change: 'Change second section',
  reset: 'Recenter',
  fit: 'Full plates',
  outlines: 'Outlines',
  ruler: 'Ruler',
  pan: 'Drag a section or focus it and use the arrow keys. Each moves independently.',
  measure:
    'Pick two points on one section. With the keyboard, move the crosshair with arrows and press Enter. Shift makes smaller moves.',
  firstPoint: 'Pick the second point',
  clear: 'Clear ruler',
  outside: 'Choose a point inside the plate.',
  waiting: 'Loading donor section…',
  retry: 'Try again',
  back: 'Back',
  frame: (name: string, id: number, plane: string) => `${name} · donor ${id} · ${plane}`,
  distinct:
    'Both frames have the same physical scale. The sections are independent. Hatching marks space outside a crop.',
  limits:
    'Ruler lengths are approximate straight-line distances in this prepared section. The same scale does not align the sections or establish differences in anatomical size. Section planes, donors and sampled levels may differ.',
  methodText:
    'The scale uses each plate’s field width and pixel count. Both hemisphere selections lead to the same plate for a label. The side shown here belongs to the donor.',
};
export const fr: typeof en = {
  origin:
    'Ces coupes proviennent des donneurs de NextBrain. Elles sont distinctes du cerveau affiché dans l’atlas.',
  find: 'Rechercher une structure, un groupe ou un code NextBrain',
  same: 'Même donneur seulement',
  other: 'Choisissez une autre coupe',
  n: (value) => `${value} coupe${value === 1 ? '' : 's'}`,
  noMatch: 'Aucune coupe correspondante. Essayez un nom plus court ou incluez les autres donneurs.',
  donor: (id) => `Donneur ${id}`,
  source: 'Dépôt de l’étude',
  record: 'Fiche de la planche',
  method: 'Échelle, limites et sources',
  zoom: 'Zoom commun',
  width: (v) => `${v} de largeur par vue`,
  change: 'Changer la deuxième coupe',
  reset: 'Recentrer',
  fit: 'Planches entières',
  outlines: 'Contours',
  ruler: 'Règle',
  pan: 'Faites glisser chaque coupe séparément ou placez-y le focus et utilisez les flèches.',
  measure:
    'Choisissez deux points sur une coupe. Au clavier, déplacez la mire avec les flèches et appuyez sur Entrée. Maj affine le mouvement.',
  firstPoint: 'Choisissez le second point',
  clear: 'Effacer la mesure',
  outside: 'Choisissez un point dans la planche.',
  waiting: 'Chargement de la coupe…',
  retry: 'Réessayer',
  back: 'Retour',
  frame: (name, id, plane) => `${name} · donneur ${id} · ${plane}`,
  distinct:
    'Les deux vues ont la même échelle physique. Les coupes sont indépendantes. Les hachures délimitent l’espace hors du cadrage.',
  limits:
    'La règle mesure une distance approximative en ligne droite sur cette préparation. L’échelle commune ne recale pas les coupes et ne permet pas de conclure à une différence de taille anatomique. Le plan, le donneur et le niveau de coupe peuvent varier.',
  methodText:
    'L’échelle repose sur la largeur du champ et le nombre de pixels de chaque planche. Les deux hémisphères d’une même étiquette renvoient à la même planche. Le côté indiqué est celui du donneur.',
};
