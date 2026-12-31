export const en = {
  compare: 'Compare deficits',
  deficits: 'Deficits',
  search: 'Search deficits',
  searchSource: { keyword: 'Keyword', finding: 'Finding', network: 'Network' },
  coverage: '{count} profiles of adult acquired deficits',
  noResults: 'Try another term or a cognitive function.',
  evidenceKind: 'Lesion and clinical evidence',
  checkedMaps: 'Related activation maps',
  // Coloured cortical regions the framed view cannot show, each with its sides.
  unseen: (list: string) => `Out of sight from this view: ${list}.`,
  focusRegion: 'Focus region',
  functionBridge: (count: number, query: string) =>
    `Functions: ${count} activation ${count === 1 ? 'map matches' : 'maps match'} “${query}”`,
  results: (count: number) =>
    count ? `${count} ${count === 1 ? 'deficit' : 'deficits'}` : 'No match',
  // After the deficits of a region whose evidence is mapped on another atlas.
  viaAtlas: (atlas: string) => `(via ${atlas})`,
  // The Deficits list's first group while a region is selected.
  atRegion: 'Involving this region',
  // Under the linked deficits' two columns.
  studyDesigns:
    'Supporting studies. Group: lesion mapping and meta-analyses. Cases: case reports and series.',
  // Under a cortical region of another atlas than the one the findings are mapped on.
  mappedOnNote: (atlas: string) =>
    `The evidence is mapped on ${atlas} regions that overlap this one, not on this region itself.`,
  holdsShare: (share: string) => `Holds ${share} of this region`,
  // Above the list: the Lesion tool.
  simulateLesion: 'Simulate a lesion',
  activeMap: 'On the brain',
  resume: 'Resume',
  backToResults: 'Back to results',
  backToFinding: 'Back to finding',
  studyFinding: 'Reported finding',
  limits: 'Study design and limitations',
  mapping: 'Approximate anatomical mapping',
  openRegion: 'Open region',
  // Outlined unless a cut is on, which turns the outlines off.
  regionsMarked: (shown: number, total: number, coloured: boolean) => {
    const count = shown === total ? `${total}` : `${shown} of ${total}`;
    return `${count} ${total === 1 ? 'region' : 'regions'} ${coloured ? 'coloured' : 'visible'}`;
  },
  // What revealing a deficit's regions changed in the reader's own settings, one clause each.
  changed: {
    cut: 'section closed',
    cutMoved: 'section moved to the region',
    isolation: 'isolation cleared',
    hemisphere: {
      both: 'both hemispheres shown',
      left: 'left hemisphere shown alone',
      right: 'right hemisphere shown alone',
    },
    cortexHidden: 'cortex hidden',
    cortexShown: 'cortex shown',
    internalHidden: 'internal anatomy hidden',
    internalShown: 'internal anatomy shown',
    atlas: (name: string) => `atlas set to ${name}`,
    detail: (name: string) => `internal anatomy set to ${name}`,
    colour: (name: string) => `colour set to ${name}`,
  },
  restore: 'Restore previous view',
  restoring: 'Restoring the previous view…',
  stageRestored: 'Previous view restored.',
  restoreFailed: 'The previous view could not be fully restored.',
  // A finding's text and publications, which arrive after the profile.
  evidenceLoading: 'Loading study details…',
  evidenceFailed: 'The study details could not be downloaded.',
  evidence: 'Publications',
  supporting: 'Supports the finding',
  qualifying: 'Qualifies the finding',
  // The closed row's sentence: "2 lesion-mapping studies, qualified by 1". Singular, then plural.
  designs: {
    'meta-analysis': ['meta-analysis', 'meta-analyses'],
    'lesion-mapping': ['lesion-mapping study', 'lesion-mapping studies'],
    'case-series': ['case series', 'case series'],
    'case-report': ['case report', 'case reports'],
  },
  qualifiedBy: (count: number, _supporting: number) => `, qualified\u00a0by\u00a0${count}`,
  // The patients behind a design's studies: one count, or the smallest and largest.
  patients: (sizes: string) => `(n\u00a0=\u00a0${sizes})`,
  population: (text: string) => `Study population: ${text}`,
  abstract: 'Extracted from the abstract',
  correction: 'Correction published',
  'full-text': 'Extracted from the full text',
  sources: 'Selected literature · not a systematic review',
  revised: 'Content checked',
  referenceOnly:
    'Reference anatomy. Clinical accuracy has not been validated; findings do not predict an individual patient’s deficit.',
  mappingEmpty: 'Not mapped to a region',
  // The finding's main site, where only its other regions are coloured.
  undrawn: (site: string) => `Not drawn: ${site}`,
  loading: 'Opening anatomy…',
  methods: {
    'lesion-mapping': 'Lesion–symptom mapping',
    'meta-analysis': 'Meta-analysis of lesion mapping',
    'case-report': 'Case report',
    'case-series': 'Case series',
  },
  laterality: {
    left: 'Left hemisphere',
    right: 'Right hemisphere',
    bilateral: 'Bilateral findings',
    either: 'Either side',
    mixed: 'Left, right or both sides',
    midline: 'Midline',
  },
  lateralityShort: {
    left: 'Left',
    right: 'Right',
    bilateral: 'Bilateral',
    either: 'Either side',
    mixed: 'Left, right or both',
    midline: 'Midline',
  },
};

export const fr: typeof en = {
  compare: 'Comparer les déficits',
  deficits: 'Déficits',
  search: 'Rechercher un déficit',
  searchSource: { keyword: 'Mot-clé', finding: 'Constat', network: 'Réseau' },
  coverage: '{count} profils de déficits acquis de l’adulte',
  noResults: 'Essayez un autre terme ou une fonction cognitive.',
  evidenceKind: 'Données lésionnelles et cliniques',
  checkedMaps: 'Cartes d’activation associées',
  unseen: (list: string) => `Hors de vue sous cet angle\u202f: ${list}.`,
  focusRegion: 'Cibler la région',
  functionBridge: (count: number, query: string) =>
    `Fonctions\u202f: ${count} ${count === 1 ? 'carte d’activation correspond' : 'cartes d’activation correspondent'} à «\u00a0${query}\u00a0»`,
  results: (count: number) =>
    count ? `${count} ${count === 1 ? 'déficit' : 'déficits'}` : 'Aucun résultat',
  viaAtlas: (atlas: string) => `(via ${atlas})`,
  atRegion: 'Touchant cette région',
  studyDesigns:
    'Études à l’appui. Groupe\u202f: cartographie lésion–symptôme et méta-analyses. Cas\u202f: études et séries de cas.',
  mappedOnNote: (atlas: string) =>
    `Les données sont rattachées aux régions de ${atlas} qui recoupent celle-ci, et non à cette région elle-même.`,
  holdsShare: (share: string) => `Contient ${share} de cette région`,
  simulateLesion: 'Simuler une lésion',
  activeMap: 'Sur le cerveau',
  resume: 'Reprendre',
  backToResults: 'Retour aux résultats',
  backToFinding: 'Retour au constat',
  studyFinding: 'Résultat rapporté',
  limits: 'Méthodes et limites des études',
  mapping: 'Correspondance anatomique approximative',
  openRegion: 'Voir la région',
  // French agrees with the count shown: « 10 régions sur 11 », « 1 région sur 3 ».
  regionsMarked: (shown: number, total: number, coloured: boolean) => {
    const plural = shown > 1 ? 's' : '';
    const count =
      shown === total ? `${shown} région${plural}` : `${shown} région${plural} sur ${total}`;
    return `${count} ${coloured ? 'colorée' : 'visible'}${plural}`;
  },
  changed: {
    cut: 'coupe fermée',
    cutMoved: 'coupe déplacée sur la région',
    isolation: 'isolement retiré',
    hemisphere: {
      both: 'deux hémisphères affichés',
      left: 'hémisphère gauche seul affiché',
      right: 'hémisphère droit seul affiché',
    },
    cortexHidden: 'cortex masqué',
    cortexShown: 'cortex affiché',
    internalHidden: 'anatomie interne masquée',
    internalShown: 'anatomie interne affichée',
    atlas: (name: string) => `atlas réglé sur ${name}`,
    detail: (name: string) => `anatomie interne réglée sur ${name}`,
    colour: (name: string) => `coloration réglée sur ${name}`,
  },
  restore: 'Rétablir la vue précédente',
  restoring: 'Rétablissement de la vue précédente…',
  stageRestored: 'Vue précédente rétablie.',
  restoreFailed: 'La vue précédente n’a pas pu être entièrement rétablie.',
  evidenceLoading: 'Chargement du détail des études…',
  evidenceFailed: 'Le détail des études n’a pas pu être téléchargé.',
  evidence: 'Publications',
  supporting: 'Appuie le constat',
  qualifying: 'Nuance le constat',
  designs: {
    'meta-analysis': ['méta-analyse', 'méta-analyses'],
    'lesion-mapping': ['étude lésion–symptôme', 'études lésion–symptôme'],
    'case-series': ['série de cas', 'séries de cas'],
    'case-report': ['étude de cas', 'études de cas'],
  },
  // Every design is feminine; the participle agrees with how many support the finding.
  qualifiedBy: (count: number, supporting: number) =>
    `, nuancée${supporting > 1 ? 's' : ''}\u00a0par\u00a0${count}`,
  patients: (sizes: string) => `(n\u00a0=\u00a0${sizes})`,
  population: (text: string) => `Population étudiée\u202f: ${text}`,
  abstract: 'Extrait du résumé',
  correction: 'Correction publiée',
  'full-text': 'Extrait du texte intégral',
  sources: 'Sélection de publications · pas une revue systématique',
  revised: 'Contenu vérifié',
  referenceOnly:
    'Anatomie de référence. L’exactitude clinique n’a pas été validée ; les constats ne prédisent pas le déficit d’un patient individuel.',
  mappingEmpty: 'Rattaché à aucune région',
  undrawn: (site: string) => `Non représenté\u202f: ${site}`,
  loading: 'Ouverture de l’anatomie…',
  methods: {
    'lesion-mapping': 'Cartographie lésion–symptôme',
    'meta-analysis': 'Méta-analyse de cartographie lésionnelle',
    'case-report': 'Étude de cas',
    'case-series': 'Série de cas',
  },
  laterality: {
    left: 'Hémisphère gauche',
    right: 'Hémisphère droit',
    bilateral: 'Constats bilatéraux',
    either: 'L’un ou l’autre côté',
    mixed: 'À gauche, à droite ou des deux côtés',
    midline: 'Ligne médiane',
  },
  lateralityShort: {
    left: 'Gauche',
    right: 'Droite',
    bilateral: 'Bilatéral',
    either: 'L’un ou l’autre côté',
    mixed: 'Gauche, droite ou les deux',
    midline: 'Ligne médiane',
  },
};
