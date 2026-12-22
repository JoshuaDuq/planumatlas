export const en = {
  radius: 'Radius',
  // What a click on the brain does while the Lesion popover is open.
  click: 'A click on the brain',
  clicks: { select: 'Selects a region', place: 'Places the lesion' },
  placeHint: 'Click the brain or a cut face to place its centre.',
  moveHint: 'Click the brain or a cut face to move its centre.',
  showReport: 'Show the report',
  remove: 'Remove',
  title: 'Lesion',
  sides: { left: 'Left hemisphere', right: 'Right hemisphere', both: 'Both hemispheres' },
  meta: (side: string, radius: string, volume: string) => `${side} · ${radius} radius · ${volume}`,
  centre: (point: string) => `Centre ${point} surface RAS`,
  caveat: 'A simulated lesion, not a patient’s. It predicts no deficit.',
  measuring: 'Measuring…',
  failed: 'The lesion could not be measured.',
  volumeCaption: 'Volume inside, cm³',
  tissue: {
    cortex: 'Cortex',
    white: 'White matter',
    deep: 'Deep grey',
    brainstem: 'Brainstem',
    cerebellar: 'Cerebellar cortex',
    fluid: 'CSF',
    outside: 'Outside',
  },
  cortex: 'Cortex',
  shareNote:
    'Share of each region inside the lesion, measured on 1\u202fmm label grids (0.8\u202fmm for NextBrain)',
  deep: 'Deep structures',
  white: 'Gyral white matter',
  whiteNote: 'Within 5\u202fmm of the cortex, named by the gyrus above',
  territories: 'Arterial territories',
  territoryNote:
    'Each typical territory’s share of the lesion volume that lies in any territory, with that volume in mm³ (Liu et al. 2023, registered onto this brain); not this brain’s own vessels',
  slightRegions: (count: string) => `${count} more under 1%`,
  tracts: 'Tracts',
  tractsNote: 'Streamlines with a point inside the lesion',
  countTracts: (bundles: string) => `Count ${bundles}`,
  tractsDownload: 'Downloads each bundle’s streamlines: tens of megabytes.',
  counting: (counted: string, total: string) => `Counting bundle ${counted} of ${total}…`,
  tractsFailed: 'The tracts could not be counted.',
  ofTotal: (crossing: string, total: string) => `${crossing} of ${total}`,
  notReached: (count: number) =>
    count === 1 ? '1 bundle not reached' : `${count} bundles not reached`,
  tractsChoose: 'Choose a bundle to draw only its streamlines through the lesion.',
  showTract: (bundle: string, crossing: string) =>
    `Draw the ${crossing} streamlines of ${bundle} through the lesion`,
  tractLoading: 'Loading the bundle…',
  tractShown: (bundle: string) => `Drawing ${bundle} through the lesion.`,
  tractShowFailed: 'The streamlines could not be drawn.',
  tractsCaveat:
    'Reconstructed streamlines from this brain’s diffusion scan, not axons; a crossing is not a measure of disconnection, and overlapping bundles can count one streamline twice. The corticospinal bundle mostly reaches the leg area, so few of its streamlines cross a hand or face lesion.',
  noTracts: 'This anatomy publishes no tracts of its own.',
  findings: 'Findings citing these regions',
  findingsNote:
    'Ranked by how much of a cited region lies inside. Overlap with a cited region, not a predicted deficit.',
  noFindings: 'No finding cites a region this lesion reaches.',
  onBrain: 'On the brain',
  modes: { lesion: 'Lesion only', functions: 'Functions', deficits: 'Deficits' },
  nothingReached: 'No mapped function or finding is reached.',
  onlySlight: 'All measured overlaps with functional territories or cited regions are under 1%.',
  functionsLabel: 'Functions',
  functionsNote:
    'Share of each function’s territory on the lesion’s side that lies inside it (Neurosynth consistency maps, z\u00a0≥\u00a03)',
  deficitsLabel: 'Deficits',
  deficitsNote: 'From findings whose cited regions it reaches',
  // `share` is the most of any one cited region inside the lesion, not a chance of the deficit.
  deficitReach: (findings: string, share: string) =>
    `${findings} · up to ${share} of a cited region inside`,
  more: (count: string) => `${count} more`,
  slightFunctions: (count: string) =>
    `${count} ${count === '1' ? 'function' : 'functions'} under 1%`,
  findingsDetail: 'Findings in detail',
  anatomy: 'Anatomy measured',
  cited: (reached: string, cited: number) => `${reached} of ${cited} cited`,
  oneSide: {
    left: 'The lesion overlaps this finding’s cited regions in the left hemisphere, not in the right.',
    right:
      'The lesion overlaps this finding’s cited regions in the right hemisphere, not in the left.',
  },
  openFinding: 'Open the finding',
  slightFindings: (count: string) =>
    `${count} ${count === '1' ? 'finding' : 'findings'} with overlaps under 1%`,
  unmapped: (count: string, total: string) =>
    `${count} of ${total} findings have no mapped region and cannot appear here.`,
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
  title: 'Lésion',
  sides: {
    left: 'Hémisphère gauche',
    right: 'Hémisphère droit',
    both: 'Les deux hémisphères',
  },
  meta: (side: string, radius: string, volume: string) =>
    `${side} · rayon de ${radius} · ${volume}`,
  centre: (point: string) => `Centre ${point}, RAS de surface`,
  caveat: 'Une lésion simulée, pas celle d’un patient. Elle ne prédit aucun déficit.',
  measuring: 'Mesure en cours…',
  failed: 'La lésion n’a pas pu être mesurée.',
  volumeCaption: 'Volume compris, cm³',
  tissue: {
    cortex: 'Cortex',
    white: 'Substance blanche',
    deep: 'Gris profond',
    brainstem: 'Tronc cérébral',
    cerebellar: 'Cortex cérébelleux',
    fluid: 'LCS',
    outside: 'Hors cerveau',
  },
  cortex: 'Cortex',
  shareNote:
    'Part de chaque région comprise dans la lésion, mesurée sur des grilles d’étiquettes de 1\u202fmm (0,8\u202fmm pour NextBrain)',
  deep: 'Structures profondes',
  white: 'Substance blanche gyrale',
  whiteNote: 'À moins de 5\u202fmm du cortex, nommée d’après le gyrus au-dessus',
  territories: 'Territoires artériels',
  territoryNote:
    'Part de chaque territoire typique dans le volume de la lésion situé dans un territoire, avec ce volume en mm³ (Liu et al. 2023, recalé sur ce cerveau) ; pas les propres vaisseaux de ce cerveau',
  slightRegions: (count: string) => `${count} de plus sous 1 %`,
  tracts: 'Faisceaux',
  tractsNote: 'Trajectoires ayant un point dans la lésion',
  countTracts: (bundles: string) => `Compter ${bundles}`,
  tractsDownload: 'Télécharge les trajectoires de chaque faisceau : des dizaines de mégaoctets.',
  counting: (counted: string, total: string) => `Faisceau ${counted} sur ${total} en cours…`,
  tractsFailed: 'Les faisceaux n’ont pas pu être comptés.',
  ofTotal: (crossing: string, total: string) => `${crossing} sur ${total}`,
  notReached: (count: number) =>
    count <= 1 ? `${count} faisceau non atteint` : `${count} faisceaux non atteints`,
  tractsChoose: 'Choisissez un faisceau pour n’afficher que ses trajectoires traversant la lésion.',
  showTract: (bundle: string, crossing: string) =>
    `Afficher les ${crossing} trajectoires de ${bundle} traversant la lésion`,
  tractLoading: 'Chargement du faisceau…',
  tractShown: (bundle: string) => `${bundle} : trajectoires traversant la lésion affichées.`,
  tractShowFailed: 'Les trajectoires n’ont pas pu être affichées.',
  tractsCaveat:
    'Trajectoires reconstruites à partir de l’IRM de diffusion de ce cerveau, pas des axones ; une traversée n’est pas une mesure de déconnexion, et des faisceaux qui se chevauchent peuvent compter deux fois une trajectoire. Le faisceau corticospinal atteint surtout l’aire de la jambe\u202f: peu de ses trajectoires traversent une lésion de l’aire de la main ou du visage.',
  noTracts: 'Cette anatomie ne publie pas de faisceaux qui lui sont propres.',
  findings: 'Constats citant ces régions',
  findingsNote:
    'Classés selon la part d’une région citée comprise dans la lésion. Un chevauchement avec une région citée, pas un déficit prédit.',
  noFindings: 'Aucun constat ne cite une région atteinte par cette lésion.',
  onBrain: 'Sur le cerveau',
  modes: { lesion: 'Lésion seule', functions: 'Fonctions', deficits: 'Déficits' },
  nothingReached: 'Aucune fonction cartographiée ni aucun constat n’est atteint.',
  onlySlight:
    'Tous les chevauchements mesurés avec les territoires fonctionnels ou les régions citées sont inférieurs à 1 %.',
  functionsLabel: 'Fonctions',
  functionsNote:
    'Part du territoire de chaque fonction, du côté de la lésion, comprise dans celle-ci (cartes de constance Neurosynth, z\u00a0≥\u00a03)',
  deficitsLabel: 'Déficits',
  deficitsNote: 'D’après les constats dont elle atteint les régions citées',
  deficitReach: (findings: string, share: string) =>
    `${findings} · jusqu’à ${share} d’une région citée dans la lésion`,
  more: (count: string) => `${count} de plus`,
  slightFunctions: (count: string) =>
    `${count} ${count === '1' ? 'fonction' : 'fonctions'} sous 1\u202f%`,
  findingsDetail: 'Constats en détail',
  anatomy: 'Anatomie mesurée',
  cited: (reached: string, cited: number) =>
    `${reached} sur ${cited} ${cited === 1 ? 'citée' : 'citées'}`,
  oneSide: {
    left: 'La lésion chevauche des régions citées par ce constat dans l’hémisphère gauche, pas dans le droit.',
    right:
      'La lésion chevauche des régions citées par ce constat dans l’hémisphère droit, pas dans le gauche.',
  },
  openFinding: 'Ouvrir le constat',
  slightFindings: (count: string) =>
    `${count} ${count === '1' ? 'constat' : 'constats'} avec un chevauchement inférieur à 1 %`,
  unmapped: (count: string, total: string) =>
    `${count} constats sur ${total} ne sont rattachés à aucune région et ne peuvent pas apparaître ici.`,
  keyFunctionsTitle: 'Fonctions atteintes par la lésion',
  keyFunctionsNote:
    'Le territoire entier de chaque fonction, une couleur par fonction dans l’ordre du classement\u202f; une aire partagée par plusieurs fonctions prend la couleur de la première.',
  keyTitle: 'Constats près de la lésion',
  keyNote:
    'Une couleur par constat, dans l’ordre du classement ; une région citée par plusieurs constats prend la couleur du premier.',
};
