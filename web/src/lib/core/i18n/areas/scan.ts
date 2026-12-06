/**
 * The reader's own scan: opening it in the Subject list, its progress and failures, and what it lacks.
 * Loaded with the data lists and with the scan (`loadTemplateCopy`), off the first visit (BUILD-15);
 * its name is `header.scanName`.
 */
export const en = {
  open: 'Open your scan…',
  // The same button once a scan is open.
  openAnother: 'Open another scan…',
  // The note under it.
  openNote: 'A T1-weighted NIfTI, segmented on this device. Nothing is uploaded.',
  // The same button while a scan is processed, and what it says once pressed.
  cancel: 'Cancel processing',
  cancelled: 'Processing cancelled.',
  // Opens the Statistics sheet while the scan is the subject.
  statistics: 'Statistics…',
  // The Subject list's note under the scan once it is open.
  note: 'Gone when the page reloads. Links do not carry it.',
  // Each stage, then how far the whole scan has run.
  stages: {
    reading: 'Reading the scan…',
    segmenting: 'Segmenting…',
    fitting: 'Fitting the cortical surfaces…',
    registering: 'Registering the cortex…',
    building: 'Building the 3D view…',
  },
  // Why a scan could not be segmented, by ScanError code (core/user-scan/scan-error.ts).
  reasons: {
    device:
      'This browser could not run the segmentation. A recent Chrome, Edge or Safari on a computer works best.',
    input: 'Brainchop could not segment this file. It takes one T1-weighted 3-D scan of a head.',
    series: 'This file holds a series of volumes. Open one T1-weighted 3-D scan.',
    placement:
      'This file’s qform and sform place the scan in two positions. Save it with one and open it again.',
    segmentation: 'The segmentation stopped partway. Try again, or in another browser.',
  },
  // The provenance sheet's note on the subject, with its cortical atlases' short names as a list.
  provenance: (atlases: string) =>
    `Your T1 scan, segmented in this browser: Brainchop MindSnap’s labels, checked on one research scan, colour its surfaces and cuts. Not for diagnosis. It carries ${atlases}, with FreeSurfer’s subcortical structures; the tracts are another subject’s.`,
  // What the default brain has and the scan lacks (world.ts `complete`), in the template's place.
  deficitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'profile maps' : 'profiles map'} structures your scan’s segmentation does not label, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  circuitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'circuit needs' : 'circuits need'} structures your scan’s segmentation does not label, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Streamlines: ${bundle}, on ${dataset} only; your scan has none.`,
};

export const fr: typeof en = {
  open: 'Ouvrir votre IRM…',
  openAnother: 'Ouvrir une autre IRM…',
  openNote: 'Une IRM pondérée en T1 en NIfTI, segmentée sur cet appareil. Rien n’est envoyé.',
  cancel: 'Annuler le traitement',
  cancelled: 'Traitement annulé.',
  statistics: 'Statistiques…',
  note: 'Disparaît au rechargement de la page. Les liens ne la portent pas.',
  stages: {
    reading: 'Lecture de l’IRM…',
    segmenting: 'Segmentation…',
    fitting: 'Ajustement des surfaces corticales…',
    registering: 'Recalage du cortex…',
    building: 'Construction de la vue 3D…',
  },
  reasons: {
    device:
      'Ce navigateur n’a pas pu exécuter la segmentation. Un Chrome, Edge ou Safari récent sur un ordinateur convient le mieux.',
    input:
      'Brainchop n’a pas pu segmenter ce fichier. Il prend une IRM 3D pondérée en T1 d’une tête.',
    series: 'Ce fichier contient une série de volumes. Ouvrez une seule IRM 3D pondérée en T1.',
    placement:
      'Le qform et le sform de ce fichier placent l’IRM à deux positions. Enregistrez-le avec un seul et rouvrez-le.',
    segmentation:
      'La segmentation s’est arrêtée en cours de route. Réessayez, ou dans un autre navigateur.',
  },
  provenance: (atlases: string) =>
    `Votre IRM T1, segmentée dans ce navigateur : les étiquettes de Brainchop MindSnap, vérifiées sur une seule IRM de recherche, colorent ses surfaces et ses coupes. Pas pour le diagnostic. Elle porte ${atlases}, avec les structures sous-corticales de FreeSurfer ; les faisceaux sont ceux d’un autre sujet.`,
  deficitsElsewhere: (count: number) =>
    `${count} autres ${count > 1 ? 'profils cartographient' : 'profil cartographie'} des structures que la segmentation de votre IRM n’étiquette pas, et ne ${count > 1 ? 'sont' : 'est'} que sur CDMD sub_013.`,
  circuitsElsewhere: (count: number) =>
    `${count} autres ${count > 1 ? 'parcours demandent' : 'parcours demande'} des structures que la segmentation de votre IRM n’étiquette pas, et ne ${count > 1 ? 'sont' : 'est'} que sur CDMD sub_013.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Trajectoires : ${bundle}, sur ${dataset} seulement ; votre IRM n’en a pas.`,
};
