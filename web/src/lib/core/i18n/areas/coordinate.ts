export const en = {
  field: 'MNI coordinate, mm',
  example: '−42, 22, 6',
  space: 'Template',
  unstated: 'MNI, template not stated',
  place: 'Place',
  peaks: 'Table of peaks',
  placing: 'Placing…',
  note: 'MNI152 coordinates only; Talairach and other spaces are not accepted.',
  unreadable: 'Enter three numbers, x, y, z, in millimetres.',
  outside: 'This coordinate lies beyond the template’s brain, so it is not placed.',
  failed: 'The coordinate could not be placed.',
  replacedLesion: 'Lesion replaced by the coordinate’s sphere.',
  undoReplacement: 'Undo',
  lesionRestored: 'Lesion restored.',
  reportTitle: 'Published coordinate',
  peakTitle: (map: string) => `Peak in ${map}`,
  entered: (point: string, space: string) => `${point} in ${space}`,
  landed: (point: string) => `Lands at ${point} surface RAS`,
  at: (what: string) => `At that point: ${what}`,
  readsAs: (space: string) => `Template not stated: read as ${space}.`,
  alternatives: (median: string) => `In another template, up to a median ${median} away`,
  alternativesNote:
    'Read in another template, the same numbers land elsewhere (offsets measured over template cortex):',
  alternative: (space: string, median: string, p95: string) =>
    `${space} lands a median ${median} (95%: ${p95}) away on this brain`,
  caveat:
    'A template location registered onto this brain: not this person’s own peak, nor what this brain does here.',
  failedMeasure: 'What lies near the coordinate could not be measured.',
  within: (radius: string) => `Share of the sphere within ${radius}`,
  labelNote: 'No one region is the coordinate’s label.',
  rest: 'In none of these regions',
  // Over the atlases' rows, each naming its largest region.
  uncovered: (share: string) => `${share} of the sphere is in no cortical region.`,
  largest: 'Each row gives an atlas’s largest region.',
  range: (low: string, high: string) => `${low} to ${high}`,
  also: (radius: string) => `Also within ${radius}`,
  networks: 'Yeo 7 networks',
  networksFrom: 'From Schaefer’s parcels.',
  deep: 'Deep grey, brainstem, cerebellum',
  deepFrom: 'From the aseg segmentation.',
  territoryNote:
    'Typical territories (Liu et al. 2023, registered onto this brain); not this brain’s own vessels',
  download: 'Download CSV',
  restCsv: '(in none of these regions)',
  tracts: {
    tracts: (radius: string) => `Tracts passing within ${radius}`,
    tractsNote: (radius: string) => `Streamlines with a point within ${radius}`,
    tractsChoose: 'Choose a bundle to draw only its streamlines passing near.',
    showTract: (bundle: string, crossing: string) =>
      `Draw the ${crossing} streamlines of ${bundle} that pass near`,
    tractShown: (bundle: string) => `Drawing ${bundle} where it passes near.`,
    tractsCaveat:
      'Reconstructed streamlines from this brain’s diffusion scan, not axons; passing near is not a connection to the coordinate.',
  },
};

export const fr: typeof en = {
  field: 'Coordonnée MNI, mm',
  example: '−42, 22, 6',
  space: 'Gabarit',
  unstated: 'MNI, gabarit non précisé',
  place: 'Placer',
  peaks: 'Tableau de pics',
  placing: 'Placement…',
  note: 'Coordonnées MNI152 seulement ; Talairach et les autres espaces ne sont pas acceptés.',
  unreadable: 'Entrez trois nombres, x, y, z, en millimètres.',
  outside: 'Cette coordonnée se trouve hors du cerveau du gabarit ; elle n’est pas placée.',
  failed: 'La coordonnée n’a pas pu être placée.',
  replacedLesion: 'Lésion remplacée par la sphère de la coordonnée.',
  undoReplacement: 'Annuler',
  lesionRestored: 'Lésion rétablie.',
  reportTitle: 'Coordonnée publiée',
  peakTitle: (map: string) => `Pic de ${map}`,
  entered: (point: string, space: string) => `${point} dans ${space}`,
  landed: (point: string) => `Placée en ${point}, RAS de surface`,
  at: (what: string) => `À ce point\u202f: ${what}`,
  readsAs: (space: string) => `Gabarit non précisé : lue dans ${space}.`,
  alternatives: (median: string) =>
    `Dans un autre gabarit, jusqu’à une médiane de ${median} plus loin`,
  alternativesNote:
    'Lus dans un autre gabarit, les mêmes nombres se placent ailleurs (écarts mesurés sur le cortex du gabarit)\u202f:',
  alternative: (space: string, median: string, p95: string) =>
    `${space} se place à une médiane de ${median} (95 % : ${p95}) sur ce cerveau`,
  caveat:
    'Une position du gabarit recalée sur ce cerveau : ni le pic propre à cette personne, ni ce que fait ce cerveau ici.',
  failedMeasure: 'Ce qui se trouve près de la coordonnée n’a pas pu être mesuré.',
  within: (radius: string) => `Part de la sphère à moins de ${radius}`,
  labelNote: 'Aucune région n’est à elle seule l’étiquette de la coordonnée.',
  rest: 'Dans aucune de ces régions',
  uncovered: (share: string) => `${share} de la sphère n’est dans aucune région corticale.`,
  largest: 'Chaque ligne donne la plus grande région d’un atlas.',
  range: (low: string, high: string) => `${low} à ${high}`,
  also: (radius: string) => `Aussi dans un rayon de ${radius}`,
  networks: 'Réseaux de Yeo (7)',
  networksFrom: 'D’après les parcelles de Schaefer.',
  deep: 'Gris profond, tronc cérébral, cervelet',
  deepFrom: 'D’après la segmentation aseg.',
  territoryNote:
    'Territoires typiques (Liu et al. 2023, recalés sur ce cerveau) ; pas les propres vaisseaux de ce cerveau',
  download: 'Télécharger CSV',
  restCsv: '(dans aucune de ces régions)',
  tracts: {
    tracts: (radius: string) => `Faisceaux passant à moins de ${radius}`,
    tractsNote: (radius: string) => `Trajectoires ayant un point à moins de ${radius}`,
    tractsChoose:
      'Choisissez un faisceau pour n’afficher que ses trajectoires passant à proximité.',
    showTract: (bundle: string, crossing: string) =>
      `Afficher les ${crossing} trajectoires de ${bundle} passant à proximité`,
    tractShown: (bundle: string) => `${bundle} : trajectoires passant à proximité affichées.`,
    tractsCaveat:
      'Trajectoires reconstruites à partir de l’IRM de diffusion de ce cerveau, pas des axones ; passer à proximité n’est pas une connexion à la coordonnée.',
  },
};
