export const en = {
  search: 'Search functions',
  list: 'Functions',
  all: 'All functions',
  allDetail: 'Each area in the core assessment function that stands out there',
  coverage: (count: number, terms: number) =>
    `${count} ${count === 1 ? 'function, a' : 'functions, each a'} Neurosynth meta-analysis of activation studies. Maps use HCP-MMP, Julich-Brain or Schaefer areas and FreeSurfer structures` +
    (terms
      ? `. Search also finds ${terms} more Neurosynth ${terms === 1 ? 'term or clinical group' : 'terms and clinical groups'}`
      : '') +
    '. A reference map of where studies report activation, not a measure of this brain or of a person’s abilities.',
  noResults:
    'Search a function, task or stimulus, such as “faces” or “reward”, or a clinical group such as “aphasia”.',
  // The study count arrives as words (format.ts `count`).
  term: (term: string, studies: string) =>
    `Neurosynth meta-analysis of ${studies} that use the term “${term}”.`,
  // The atlas arrives as its short name (header.atlasShort): HCP-MMP, or the reader's own where it is painted.
  areas: (areas: number, structures: number, threshold: string, atlas = 'HCP-MMP') =>
    `${areas} ${atlas} ${areas === 1 ? 'area' : 'areas'}` +
    (structures ? ` and ${structures} ${structures === 1 ? 'structure' : 'structures'}` : '') +
    ` at z\u00a0≥\u00a0${threshold}`,
  areasShort: (areas: number, structures: number) =>
    `${areas} ${areas === 1 ? 'area' : 'areas'}` +
    (structures ? `, ${structures} ${structures === 1 ? 'structure' : 'structures'}` : ''),
  none: (threshold: string, atlas = 'HCP-MMP') =>
    `No ${atlas} area or structure reaches z\u00a0${threshold}.`,
  areasHeading: 'Areas and structures, strongest first',
  more: (count: number) => `${count} more`,
  openArea: 'Show area',
  overviewHeading: 'Functions',
  lesionHeading: 'Overlap with lesion findings',
  lesionShare: (threshold: string) =>
    `The share of each region in this map’s areas at z\u00a0≥\u00a0${threshold}.`,
  // The map's share of the cortex on each side its findings' cortical regions lie on.
  lesionBaseline: {
    left: (share: string) =>
      `For comparison, the map covers ${share} of the left hemisphere’s cortex.`,
    right: (share: string) =>
      `For comparison, the map covers ${share} of the right hemisphere’s cortex.`,
    both: (left: string, right: string) =>
      `For comparison, the map covers ${left} of the left hemisphere’s cortex and ${right} of the right’s.`,
  },
  lesionNote: (threshold: string) =>
    `The overlap with lesion findings always uses z\u00a0≥\u00a0${threshold}. A cortical share counts the parcel’s vertices on fsaverage. For a FreeSurfer structure, 100% or 0% records whether the whole structure’s mean reaches the threshold. The map was never tuned to match these findings.`,
  loading: (atlas: string) => `Preparing the ${atlas} areas…`,
  failed: (atlas: string) => `The ${atlas} areas could not be shown.`,
  shown: (atlas: string) => `Shown on the ${atlas} areas`,
  lesionsOn: 'Cortical shares use HCP-MMP areas.',
  // Julich-Brain's gap maps cover 25% of the cortex (fsaverage, CDMD and the MNI template, measured 2026-11-26).
  unmappedJulich:
    'Julich-Brain has not yet mapped about a quarter of the cortex. Those gap maps have no scores and receive no function colour, even where a function is strong.',
  // The profile's paint threshold: it changes the paint, the key and the count only.
  paintFrom: 'Display threshold',
  paintFromValue: (z: string) => `z\u00a0≥\u00a0${z}`,
  paintFromNote: (threshold: string) =>
    `Changes what is painted and counted. The lists below keep the published z\u00a0≥\u00a0${threshold}.`,
  // The reader's map drawn against this function; numbers arrive formatted.
  mapOverlap: (title: string, threshold: string, inside: string, covered: string) =>
    `${inside} of the cortex where ${title} is above ${threshold} lies in these areas, and it covers ${covered} of their cortex. By surface area on this brain; deep structures are not counted.`,
  mapNowhere: (title: string, threshold: string) =>
    `${title} is above ${threshold} nowhere on the cortex.`,
  mapNoCortex:
    'No cortical area reaches the function threshold. The comparison with your map excludes deep structures.',
  mapMeasuring: 'Measuring the overlap with your map…',
  mapFailed: 'The overlap with your map could not be measured.',
  termsHeading: 'Neurosynth terms',
  populationsHeading: 'Neurosynth clinical groups',
  caveat:
    'Activation maps show where studies report activation, not activity in this brain or what damage would impair.',
  consistencyNote:
    'Colour shows the z of a test of whether studies using the map’s term, clinical groups included, report activation in an area more often than on average over the brain. It grows with the number of studies as well as with the difference. Some areas are reported often in every literature: for the largest terms, a random set of as many studies reaches about as many areas. A region does not serve only that function, and damage there does not necessarily cause a deficit.',
  // Said of the overview alone: a single function's map is one term's.
  overviewNote:
    'The overview combines several term maps, and its colours name functions, not values of z.',
  compare: 'Compare',
  compareCancel: 'Cancel',
  // How many of the two are picked.
  comparePrompt: (picked: number): string =>
    picked ? 'Choose one more function or term' : 'Choose two functions or terms to compare',
  compareOpen: 'Compare',
  compareFull: 'Ready to compare. Remove either selection to replace it.',
  compareRemove: (name: string) => `Remove ${name} from comparison`,
  // The share arrives as `areasShort` words.
  both: (areas: string, threshold: string) => `Both reach ${areas} at z\u00a0≥\u00a0${threshold}`,
  bothHeading: 'Areas both reach',
  onlyNote: 'Areas the other map does not reach',
  noneShared: (threshold: string) =>
    `The two maps share no area or structure at z\u00a0${threshold}.`,
  noneOnly: 'The other map reaches every area this one does.',
  compareNote:
    'A map’s z and the number of areas it reaches both grow with the number of studies behind its term. An area that only one map reaches may reflect a larger literature, not a difference between the functions.',
  suggest: (name: string) => `Did you mean “${name}”?`,
  // The study count arrives as words (format.ts `count`).
  termDetail: (studies: string, areas: string) => `${studies} · ${areas}`,
  studiesColumn: 'Studies',
  termsMore: (count: number) =>
    `${count} more ${count === 1 ? 'term matches' : 'terms match'}; type more to narrow the list.`,
  termCaveat:
    'A Neurosynth term, not a curated function: chosen for naming a function, task or stimulus, but its map was not checked against what it names or against lesion studies.',
  populationCaveat:
    'A clinical group: its studies mostly compare people with the condition with healthy people. The map shows where they report coordinates, of activation but also of atrophy, metabolism or white matter, not where damage causes the condition.',
  // The term arrives as Neurosynth's English.
  neurosynthOpen: (term: string) => `Open “${term}” on Neurosynth`,
  neurosynthNote:
    'Neurosynth.org’s uniformity-test map is the one closest to Planum’s. The site thresholds it at an expected FDR of 0.01; Planum paints the unthresholded map averaged per area, so the two differ.',
  // The selected region's functions, first in the list.
  reportedHere: 'Reported here',
  reportedNote:
    'Studies of these functions report activation here more often than on average over the brain. The region is not specific to them, and larger literatures rank higher.',
  noneHere: (threshold: string) => `No function reaches z\u00a0${threshold} here.`,
  // A Destrieux or Desikan-Killiany region's column.
  shareColumn: 'Share',
  shareNote:
    'Each share is the part of this region in HCP-MMP areas that reach the function; listed by share times z.',
  lesionBridgeHeading: 'Lesion evidence',
  // The query arrives as typed.
  deficitBridge: (count: number, query: string) =>
    `Deficits: ${count} lesion ${count === 1 ? 'profile matches' : 'profiles match'} “${query}”`,
  results: (functions: number, terms: number) =>
    functions + terms
      ? [
          functions && `${functions} ${functions === 1 ? 'function' : 'functions'}`,
          terms && `${terms} Neurosynth ${terms === 1 ? 'term' : 'terms'}`,
        ]
          .filter(Boolean)
          .join(' and ')
      : 'No match',
};

export const fr: typeof en = {
  search: 'Rechercher une fonction',
  list: 'Fonctions',
  all: 'Toutes les fonctions',
  allDetail: 'Chaque aire dans la fonction de base de l’évaluation qui s’y démarque',
  coverage: (count: number, terms: number) =>
    `${count} ${count > 1 ? 'fonctions, chacune une' : 'fonction, une'} méta-analyse Neurosynth des études d’activation. Les cartes utilisent les aires de HCP-MMP, de Julich-Brain ou de Schaefer et les structures de FreeSurfer` +
    (terms
      ? `. La recherche trouve aussi ${terms} ${terms > 1 ? 'autres termes et groupes cliniques' : 'autre terme ou groupe clinique'} Neurosynth`
      : '') +
    '. Une carte de référence des activations rapportées par les études, et non une mesure de ce cerveau ni des capacités d’une personne.',
  noResults:
    'Cherchez une fonction, une tâche ou un stimulus, comme «\u00a0faces\u00a0» ou «\u00a0reward\u00a0», ou un groupe clinique comme «\u00a0aphasia\u00a0».',
  term: (term: string, studies: string) =>
    `Méta-analyse Neurosynth de ${studies} utilisant le terme «\u00a0${term}\u00a0».`,
  areas: (areas: number, structures: number, threshold: string, atlas = 'HCP-MMP') =>
    `${areas} ${areas === 1 ? 'aire' : 'aires'} ${atlas}` +
    (structures ? ` et ${structures} ${structures === 1 ? 'structure' : 'structures'}` : '') +
    ` à z\u00a0≥\u00a0${threshold}`,
  areasShort: (areas: number, structures: number) =>
    `${areas} ${areas === 1 ? 'aire' : 'aires'}` +
    (structures ? `, ${structures} ${structures === 1 ? 'structure' : 'structures'}` : ''),
  none: (threshold: string, atlas = 'HCP-MMP') =>
    `Aucune aire ${atlas} ni structure n’atteint z\u00a0${threshold}.`,
  areasHeading: 'Aires et structures, de la plus forte à la plus faible',
  more: (count: number) => `${count} ${count === 1 ? 'autre' : 'autres'}`,
  openArea: 'Afficher l’aire',
  overviewHeading: 'Fonctions',
  lesionHeading: 'Recouvrement avec les constats lésionnels',
  lesionShare: (threshold: string) =>
    `La part de chaque région située dans les aires de cette carte à z\u00a0≥\u00a0${threshold}.`,
  lesionBaseline: {
    left: (share: string) =>
      `À titre de comparaison, la carte couvre ${share} du cortex de l’hémisphère gauche.`,
    right: (share: string) =>
      `À titre de comparaison, la carte couvre ${share} du cortex de l’hémisphère droit.`,
    both: (left: string, right: string) =>
      `À titre de comparaison, la carte couvre ${left} du cortex de l’hémisphère gauche et ${right} de celui de l’hémisphère droit.`,
  },
  lesionNote: (threshold: string) =>
    `Le recouvrement avec les constats lésionnels utilise toujours z\u00a0≥\u00a0${threshold}. Une part corticale compte les sommets de la parcelle sur fsaverage. Pour une structure de FreeSurfer, 100\u202f% ou 0\u202f% indique si sa moyenne atteint le seuil. La carte n’a jamais été ajustée pour correspondre à ces constats.`,
  loading: (atlas: string) => `Préparation des aires ${atlas}…`,
  failed: (atlas: string) => `Les aires ${atlas} n’ont pas pu être affichées.`,
  shown: (atlas: string) => `Affichée sur les aires ${atlas}`,
  lesionsOn: 'Les parts corticales utilisent les aires HCP-MMP.',
  unmappedJulich:
    'Julich-Brain n’a pas encore cartographié environ un quart du cortex. Ces zones non cartographiées n’ont pas de score et ne reçoivent aucune couleur fonctionnelle, même là où une fonction est forte.',
  paintFrom: 'Seuil d’affichage',
  paintFromValue: (z: string) => `z\u00a0≥\u00a0${z}`,
  paintFromNote: (threshold: string) =>
    `Change ce qui est peint et compté. Les listes ci-dessous gardent le seuil publié z\u00a0≥\u00a0${threshold}.`,
  mapOverlap: (title: string, threshold: string, inside: string, covered: string) =>
    `${inside} du cortex où ${title} dépasse ${threshold} se trouve dans ces aires, et la carte couvre ${covered} de leur cortex. Par surface sur ce cerveau\u202f; les structures profondes ne sont pas comptées.`,
  mapNowhere: (title: string, threshold: string) =>
    `${title} ne dépasse ${threshold} nulle part sur le cortex.`,
  mapNoCortex:
    'Aucune aire corticale n’atteint le seuil de la fonction. La comparaison avec votre carte exclut les structures profondes.',
  mapMeasuring: 'Mesure du recouvrement avec votre carte…',
  mapFailed: 'Le recouvrement avec votre carte n’a pas pu être mesuré.',
  termsHeading: 'Termes Neurosynth',
  populationsHeading: 'Groupes cliniques Neurosynth',
  caveat:
    'Les cartes d’activation montrent où les études rapportent une activation, et non l’activité de ce cerveau ni les effets d’une lésion.',
  consistencyNote:
    'La couleur montre le z d’un test\u202f: les études utilisant le terme de la carte, groupes cliniques compris, rapportent-elles une activation dans une aire plus souvent qu’en moyenne dans le cerveau\u202f? Il croît avec le nombre d’études comme avec l’écart. Certaines aires sont souvent rapportées dans toutes les littératures\u202f: pour les plus grands termes, un ensemble aléatoire d’autant d’études atteint à peu près autant d’aires. Une région ne sert pas uniquement cette fonction, et une lésion à cet endroit ne cause pas nécessairement un déficit.',
  overviewNote:
    'La vue d’ensemble combine plusieurs cartes de termes, et ses couleurs désignent des fonctions, non des valeurs de z.',
  compare: 'Comparer',
  compareCancel: 'Annuler',
  comparePrompt: (picked: number) =>
    picked
      ? 'Choisissez encore une fonction ou un terme'
      : 'Choisissez deux fonctions ou termes à comparer',
  compareOpen: 'Comparer',
  compareFull: 'Comparaison prête. Retirez un élément pour le remplacer.',
  compareRemove: (name: string) => `Retirer ${name} de la comparaison`,
  both: (areas: string, threshold: string) =>
    `Les deux atteignent ${areas} à z\u00a0≥\u00a0${threshold}`,
  bothHeading: 'Aires atteintes par les deux',
  onlyNote: 'Aires que l’autre carte n’atteint pas',
  noneShared: (threshold: string) =>
    `Les deux cartes ne partagent aucune aire ni structure à z\u00a0${threshold}.`,
  noneOnly: 'L’autre carte atteint toutes les aires de celle-ci.',
  compareNote:
    'Le z d’une carte et le nombre d’aires qu’elle atteint croissent tous deux avec le nombre d’études derrière son terme. Une aire qu’une seule carte atteint peut refléter une littérature plus vaste, et non une différence entre les fonctions.',
  suggest: (name: string) => `Vouliez-vous dire «\u00a0${name}\u00a0»\u202f?`,
  termDetail: (studies: string, areas: string) => `${studies} · ${areas}`,
  studiesColumn: 'Études',
  termsMore: (count: number) =>
    `${count} ${count === 1 ? 'autre terme correspond' : 'autres termes correspondent'}\u202f; précisez la recherche pour réduire la liste.`,
  termCaveat:
    'Un terme Neurosynth, et non une fonction retenue\u202f: choisi parce qu’il désigne une fonction, une tâche ou un stimulus, mais sa carte n’a été vérifiée ni par rapport à ce qu’il désigne ni par des études lésionnelles.',
  populationCaveat:
    'Un groupe clinique\u202f: ses études comparent surtout des personnes atteintes à des personnes en bonne santé. La carte montre où elles rapportent des coordonnées, d’activation mais aussi d’atrophie, de métabolisme ou de substance blanche, et non où une lésion cause l’affection.',
  neurosynthOpen: (term: string) => `Ouvrir «\u00a0${term}\u00a0» sur Neurosynth`,
  neurosynthNote:
    'La carte du test d’uniformité de Neurosynth.org est la plus proche de celle de Planum. Le site la seuille à un FDR attendu de 0,01\u202f; Planum peint la carte non seuillée, moyennée par aire\u202f: les deux diffèrent.',
  reportedHere: 'Rapportées ici',
  reportedNote:
    'Les études de ces fonctions rapportent une activation ici plus souvent qu’en moyenne dans le cerveau. La région ne leur est pas propre, et les littératures plus vastes sont classées plus haut.',
  noneHere: (threshold: string) => `Aucune fonction n’atteint z\u00a0${threshold} ici.`,
  shareColumn: 'Part',
  shareNote:
    'Chaque part est celle de cette région située dans les aires HCP-MMP qui atteignent la fonction\u202f; classées par part multipliée par z.',
  lesionBridgeHeading: 'Données lésionnelles',
  deficitBridge: (count: number, query: string) =>
    `Déficits\u202f: ${count} ${count === 1 ? 'profil lésionnel correspond' : 'profils lésionnels correspondent'} à «\u00a0${query}\u00a0»`,
  results: (functions: number, terms: number) =>
    functions + terms
      ? [
          functions && `${functions} ${functions === 1 ? 'fonction' : 'fonctions'}`,
          terms && `${terms} ${terms === 1 ? 'terme' : 'termes'} Neurosynth`,
        ]
          .filter(Boolean)
          .join(' et ')
      : 'Aucun résultat',
};
