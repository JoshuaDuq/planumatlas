import type { Behind } from '../../panels/citations.ts';

// The provenance sheet's text, which loads with the sheet.
export const en = {
  subject: 'Subject',
  // Follows the kind of an individual's reconstruction in the provenance sheet.
  oneBrain:
    'Its surface, cuts, MRI and tracts are one person’s, not an average; atlases and group maps are registered onto it, so their borders here are estimates.',
  oneBrainLink: 'Why one brain',
  sourceData: 'Source data',
  reconstruction: 'Reconstruction',
  atlases: 'Cortical atlases',
  projectedFrom: (template: string) => `Projected from ${template}`,
  networks: 'Functional networks',
  functional: 'Functional divisions',
  receptors: 'Receptor fingerprints',
  corticalLayers: 'Cell density by layer (BigBrain)',
  stimulation: 'Stimulation responses',
  stimulationFtract: 'Stimulation responses (F-TRACT)',
  functionalConnectivity: 'Functional connectivity (HCP)',
  disorderEffects: 'Brain differences in disorders (ENIGMA)',
  strokeCases: 'Stroke cases',
  // Every group map carried onto this brain by a volume registration, with what was measured of it.
  registered: 'Registered group maps',
  landing: (space: string) => `Fine structures through registration (${space})`,
  landingNote: (structures: string, median: string, p90: string) =>
    `The template’s own ${structures} fine structures, carried by the published registration, land a median ${median} from this brain’s own, nine in ten within ${p90}. That distance includes the disagreement between two segmentations.`,
  landingOverlap: (classes: readonly string[]) =>
    `Median overlap (Dice) by the structure’s volume: ${classes.join(', ')}.`,
  landingClass: (dice: string, under: string | null) =>
    under === null ? `${dice} above` : `${dice} under ${under}`,
  landingRule: (floor: string, radius: string) =>
    `A structure under ${floor} takes no shares from a registered map: it names what lies within ${radius} of it.`,
  registeredChecks: {
    ventricles: (left: string, right: string) =>
      `Overlap (Dice) of the atlas’s ventricles with this brain’s: ${left} left, ${right} right.`,
    lobules: (mean: string) =>
      `Overlap (Dice) of the template’s lobules with this brain’s: ${mean} on average.`,
    striatum: (mean: string) =>
      `Overlap (Dice) of the template’s striatum with this brain’s: ${mean} on average.`,
    deep: (median: string, cortex: string) =>
      `Overlap (Dice) of the template’s structures with this brain’s: deep structures ${median} (median), cortex ${cortex}.`,
  },
  domains: 'Neuropsychological domains',
  supplemental: 'Supplemental layers',
  files: 'Published files',
  sourceFiles: (n: number, checksummed: boolean) =>
    `${n} source ${n === 1 ? 'file' : 'files'}${checksummed ? `, ${n === 1 ? 'with a' : 'each with a'} SHA-256 checksum` : ''}`,
  index: 'Index of the published anatomies',
  tractReference: 'Tract reference',
  sources: 'Sources',
  // The works behind what is on screen, each under what it is behind.
  references: 'References for this view',
  referencesLoading: 'Loading the references…',
  referencesLoaded: 'References loaded.',
  referencesFailed: 'The references could not be loaded.',
  referencesRetry: 'Retry',
  behind: {
    planum: 'Planum',
    subject: 'Subject',
    atlas: 'Atlas',
    colouring: 'Colouring',
    internal: 'Internal anatomy',
    spinalCord: 'Spinal cord',
    function: 'Function',
    deficit: 'Deficit',
    tour: 'Circuit tour',
    tracts: 'Tracts',
    strokeCases: 'Stroke cases',
    visualField: 'Visual field map',
    bodyMap: 'Body map',
    languageNetwork: 'Language network',
    coordinate: 'Coordinate',
    overlay: 'Overlay',
  } satisfies Record<Behind, string>,
  acknowledgement: 'Acknowledgement',
  copyReferences: 'Copy as text',
  referencesCopied: 'References copied',
  referencesCopyFailed: 'Could not copy the references',
  downloadBibtex: 'Download .bib',
  downloadRis: 'Download .ris',
  bibtexDownloaded: 'BibTeX file downloaded.',
  risDownloaded: 'RIS file downloaded.',
  intendedUse:
    'For research and education. Planum is not a medical device and must not be used for diagnosis, treatment or any other clinical decision.',
};

export const fr: typeof en = {
  subject: 'Sujet',
  oneBrain:
    'Sa surface, ses coupes, son IRM et ses faisceaux sont ceux d’une seule personne, et non une moyenne\u202f; les atlas et les cartes de groupe y sont recalés, si bien que leurs limites sont ici des estimations.',
  oneBrainLink: 'Pourquoi un seul cerveau (en anglais)',
  sourceData: 'Données sources',
  reconstruction: 'Reconstruction',
  atlases: 'Atlas corticaux',
  projectedFrom: (template: string) => `Projeté depuis ${template}`,
  networks: 'Réseaux fonctionnels',
  functional: 'Divisions fonctionnelles',
  receptors: 'Empreintes de récepteurs',
  corticalLayers: 'Densité cellulaire par couche (BigBrain)',
  stimulation: 'Réponses à la stimulation',
  stimulationFtract: 'Réponses à la stimulation (F-TRACT)',
  functionalConnectivity: 'Connectivité fonctionnelle (HCP)',
  disorderEffects: 'Différences cérébrales dans les troubles (ENIGMA)',
  strokeCases: 'Cas d’AVC',
  registered: 'Cartes de groupe recalées',
  landing: (space: string) => `Structures fines à travers le recalage (${space})`,
  landingNote: (structures: string, median: string, p90: string) =>
    `Les ${structures} structures fines du gabarit, portées par le recalage publié, tombent à une distance médiane de ${median} de celles de ce cerveau, neuf sur dix à moins de ${p90}. Cette distance comprend le désaccord entre deux segmentations.`,
  landingOverlap: (classes: readonly string[]) =>
    `Recouvrement médian (Dice) selon le volume de la structure\u202f: ${classes.join(', ')}.`,
  landingClass: (dice: string, under: string | null) =>
    under === null ? `${dice} au-delà` : `${dice} sous ${under}`,
  landingRule: (floor: string, radius: string) =>
    `Une structure de moins de ${floor} ne reçoit aucune part d’une carte recalée\u202f: elle nomme ce qui se trouve à moins de ${radius} d’elle.`,
  registeredChecks: {
    ventricles: (left: string, right: string) =>
      `Recouvrement (Dice) des ventricules de l’atlas avec ceux de ce cerveau\u202f: ${left} à gauche, ${right} à droite.`,
    lobules: (mean: string) =>
      `Recouvrement (Dice) des lobules du gabarit avec ceux de ce cerveau\u202f: ${mean} en moyenne.`,
    striatum: (mean: string) =>
      `Recouvrement (Dice) du striatum du gabarit avec celui de ce cerveau\u202f: ${mean} en moyenne.`,
    deep: (median: string, cortex: string) =>
      `Recouvrement (Dice) des structures du gabarit avec celles de ce cerveau\u202f: structures profondes ${median} (médiane), cortex ${cortex}.`,
  },
  domains: 'Domaines neuropsychologiques',
  supplemental: 'Couches complémentaires',
  files: 'Fichiers publiés',
  sourceFiles: (n: number, checksummed: boolean) =>
    `${n} ${n > 1 ? 'fichiers sources' : 'fichier source'}${checksummed ? `, ${n > 1 ? 'chacun avec' : 'avec'} une somme SHA-256` : ''}`,
  index: 'Index des anatomies publiées',
  tractReference: 'Référence des faisceaux',
  sources: 'Sources',
  references: 'Références de cette vue',
  referencesLoading: 'Chargement des références…',
  referencesLoaded: 'Références chargées.',
  referencesFailed: 'Les références n’ont pas pu être chargées.',
  referencesRetry: 'Réessayer',
  behind: {
    planum: 'Planum',
    subject: 'Sujet',
    atlas: 'Atlas',
    colouring: 'Coloration',
    internal: 'Anatomie interne',
    spinalCord: 'Moelle épinière',
    function: 'Fonction',
    deficit: 'Déficit',
    tour: 'Parcours guidé',
    tracts: 'Faisceaux',
    strokeCases: 'Cas d’AVC',
    visualField: 'Carte du champ visuel',
    bodyMap: 'Carte du corps',
    languageNetwork: 'Réseau du langage',
    coordinate: 'Coordonnée',
    overlay: 'Superposition',
  },
  acknowledgement: 'Remerciements',
  copyReferences: 'Copier en texte',
  referencesCopied: 'Références copiées',
  referencesCopyFailed: 'Impossible de copier les références',
  downloadBibtex: 'Télécharger le .bib',
  downloadRis: 'Télécharger le .ris',
  bibtexDownloaded: 'Fichier BibTeX téléchargé.',
  risDownloaded: 'Fichier RIS téléchargé.',
  intendedUse:
    'Pour la recherche et l’enseignement. Planum n’est pas un dispositif médical et ne doit pas servir au diagnostic, au traitement ni à aucune autre décision clinique.',
};
