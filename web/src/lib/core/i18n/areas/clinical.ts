export const en = {
  compare: {
    title: 'Compare deficits',
    pick: (name: string) => 'Compare ' + name + ' with another profile',
    commonLabel: 'Shared label',
    commonPaper: 'Shared paper',
    change: 'Change profile',
    labels: 'Atlas labels',
    papers: 'Publications',
    both: 'In both profiles',
    only: (name: string) => 'Only in ' + name,
    noLabels: 'No shared atlas label.',
    noPapers: 'No shared publication.',
    unmapped: 'Findings without an atlas label',
    labelNote:
      'Matches require the same atlas label and side. Mappings are approximate. A shared label need not mean the same lesion site, and separate labels cannot establish a dissociation.',
    paperNote:
      'Each PMID counts once. A paper can support one finding and qualify another. Different papers may describe the same patients.',
    scope:
      'This compares all findings in the two profiles. Citations apply to the finding as a whole. An entry in just one profile does not rule it out in the other.',
    csv: 'Download evidence (CSV)',
  },
  deficits: 'Deficits',
  search: 'Search deficits',
  searchLabel: 'Search deficits or cognitive functions',
  searchSource: { keyword: 'Keyword', finding: 'Finding', network: 'Network' },
  coverage: '{count} profiles of adult acquired deficits',
  noResults: 'Try another term or a cognitive function.',
  evidenceKind: (count: number) =>
    `Lesion and clinical evidence · ${count} ${count === 1 ? 'association' : 'associations'}`,
  checkedMaps: 'Activation maps this evidence checks',
  // Coloured cortical regions the framed view cannot show, each with its sides.
  unseen: (list: string) => `Out of sight from this view: ${list}.`,
  focusRegion: 'Focus region',
  functionBridge: (count: number, query: string) =>
    `Functions: ${count} activation ${count === 1 ? 'map matches' : 'maps match'} “${query}”`,
  results: (count: number) =>
    count ? `${count} ${count === 1 ? 'deficit' : 'deficits'}` : 'No match',
  // The Deficits list's first group while a region is selected.
  atRegion: 'Involving this region',
  // Above the list: the Lesion tool (4.2).
  simulateLesion: 'Simulate a lesion',
  activeMap: 'On the brain',
  resume: 'Resume',
  backToResults: 'Back to results',
  backToFinding: 'Back to finding',
  associations: 'Associations',
  findings: 'Evidence',
  studyFinding: 'Reported finding',
  limits: 'Interpretation',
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
    isolation: 'isolation cleared',
    hemisphere: {
      both: 'both hemispheres shown',
      left: 'left hemisphere shown alone',
      right: 'right hemisphere shown alone',
    },
    cortexHidden: 'cortex hidden',
    cortexShown: 'cortex shown',
    atlas: (name: string) => `atlas set to ${name}`,
    detail: (name: string) => `internal anatomy set to ${name}`,
    colour: (name: string) => `colour set to ${name}`,
  },
  restore: 'Restore previous view',
  restoring: 'Restoring the previous view…',
  stageRestored: 'Previous view restored.',
  restoreFailed: 'The previous view could not be fully restored.',
  evidence: 'Publications',
  supporting: 'Supporting study',
  qualifying: 'Contrasting evidence',
  population: 'Study population',
  abstract: 'Source inspected: abstract',
  correction: 'Correction published',
  'full-text': 'Source inspected: full text',
  sources: 'Selected literature · not a systematic review',
  revised: 'Content checked',
  referenceOnly:
    'Reference anatomy. Clinical accuracy has not been validated; associations do not predict an individual patient’s deficit.',
  mappingEmpty: 'No atlas mapping available.',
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
    bilateral: 'Bilateral landmarks',
  },
  lateralityShort: { left: 'Left', right: 'Right', bilateral: 'Bilateral' },
};

export const fr: typeof en = {
  compare: {
    title: 'Comparer les déficits',
    pick: (name: string) => 'Comparer «\u00a0' + name + '\u00a0» à un autre profil',
    commonLabel: 'Région commune',
    commonPaper: 'Publication commune',
    change: 'Changer de profil',
    labels: 'Régions de l’atlas',
    papers: 'Publications',
    both: 'Dans les deux profils',
    only: (name: string) => 'Uniquement dans «\u00a0' + name + '\u00a0»',
    noLabels: 'Aucune région de l’atlas en commun.',
    noPapers: 'Aucune publication en commun.',
    unmapped: 'Observations sans correspondance dans l’atlas',
    labelNote:
      'Une correspondance exige la même région du même atlas et le même côté. La cartographie est approximative. Une région commune peut recouvrir des lésions distinctes et des régions différentes ne prouvent pas une dissociation.',
    paperNote:
      'Chaque PMID compte une seule fois. Un article peut étayer une observation et en nuancer une autre. Plusieurs articles peuvent décrire les mêmes patients.',
    scope:
      'La comparaison inclut toutes les observations des deux profils. Les références portent sur chaque observation dans son ensemble. Une entrée propre à un profil reste possible dans l’autre.',
    csv: 'Télécharger les données probantes (CSV)',
  },
  deficits: 'Déficits',
  search: 'Rechercher un déficit',
  searchLabel: 'Rechercher un déficit ou une fonction cognitive',
  searchSource: { keyword: 'Mot-clé', finding: 'Résultat rapporté', network: 'Réseau' },
  coverage: '{count} profils de déficits acquis de l’adulte',
  noResults: 'Essayez un autre terme ou une fonction cognitive.',
  evidenceKind: (count: number) =>
    `Données lésionnelles et cliniques · ${count} ${count === 1 ? 'association' : 'associations'}`,
  checkedMaps: 'Cartes d’activation que ces données vérifient',
  unseen: (list: string) => `Hors de vue sous cet angle\u202f: ${list}.`,
  focusRegion: 'Cibler la région',
  functionBridge: (count: number, query: string) =>
    `Fonctions\u202f: ${count} ${count === 1 ? 'carte d’activation correspond' : 'cartes d’activation correspondent'} à «\u00a0${query}\u00a0»`,
  results: (count: number) =>
    count ? `${count} ${count === 1 ? 'déficit' : 'déficits'}` : 'Aucun résultat',
  atRegion: 'Touchant cette région',
  simulateLesion: 'Simuler une lésion',
  activeMap: 'Sur le cerveau',
  resume: 'Reprendre',
  backToResults: 'Retour aux résultats',
  backToFinding: 'Retour à l’association',
  associations: 'Associations',
  findings: 'Données probantes',
  studyFinding: 'Résultat rapporté',
  limits: 'Interprétation',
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
    isolation: 'isolement retiré',
    hemisphere: {
      both: 'deux hémisphères affichés',
      left: 'hémisphère gauche seul affiché',
      right: 'hémisphère droit seul affiché',
    },
    cortexHidden: 'cortex masqué',
    cortexShown: 'cortex affiché',
    atlas: (name: string) => `atlas réglé sur ${name}`,
    detail: (name: string) => `anatomie interne réglée sur ${name}`,
    colour: (name: string) => `coloration réglée sur ${name}`,
  },
  restore: 'Rétablir la vue précédente',
  restoring: 'Rétablissement de la vue précédente…',
  stageRestored: 'Vue précédente rétablie.',
  restoreFailed: 'La vue précédente n’a pas pu être entièrement rétablie.',
  evidence: 'Publications',
  supporting: 'Étude à l’appui',
  qualifying: 'Données contradictoires',
  population: 'Population étudiée',
  abstract: 'Source consultée : résumé',
  correction: 'Correction publiée',
  'full-text': 'Source consultée : texte intégral',
  sources: 'Sélection de publications · pas une revue systématique',
  revised: 'Contenu vérifié',
  referenceOnly:
    'Anatomie de référence. L’exactitude clinique n’a pas été validée ; les associations ne prédisent pas le déficit d’un patient individuel.',
  mappingEmpty: 'Aucune correspondance disponible dans l’atlas.',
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
    bilateral: 'Repères bilatéraux',
  },
  lateralityShort: { left: 'Gauche', right: 'Droite', bilateral: 'Bilatéral' },
};
