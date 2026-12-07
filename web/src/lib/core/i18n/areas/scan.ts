/**
 * The reader's own scan: opening it in the Subject list and its dialog, its progress and failures, and
 * what it lacks.
 * Loaded with the data lists and with the scan (`loadTemplateCopy`), off the first visit (BUILD-15);
 * its name is `header.scanName`.
 */
export const en = {
  open: 'Open your scan…',
  // The same button once a scan is open.
  openAnother: 'Open another scan…',
  // The note under it.
  openNote: 'A T1-weighted NIfTI or .mgz, segmented on this device. Nothing is uploaded.',
  // The same button while a scan is processed: it shows the dialog again.
  processing: 'Show processing…',
  // The dialog's button while a scan is processed, and what it says once pressed.
  cancel: 'Cancel processing',
  cancelled: 'Processing cancelled.',
  // Opens the Statistics sheet while the scan is the subject.
  statistics: 'Statistics…',
  // The Subject list's note under the scan once it is open.
  note: 'Gone when the page reloads. Links do not carry it.',
  // Added to it where the cortex is not TopoFit's (statistics.ts `cortex`); the Statistics sheet says it too.
  cortex: {
    'no-webgpu': 'Its cortex is meshed from the labels: this browser has no WebGPU.',
    'fit-failed':
      'Its cortex is meshed from the labels: the surface fit did not run on this device.',
  },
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
    download: 'A model could not be downloaded. Check the connection, then open the scan again.',
    input: 'Brainchop could not segment this file. It takes one T1-weighted 3-D scan of a head.',
    series: 'This file holds a series of volumes. Open one T1-weighted 3-D scan.',
    placement:
      'This file’s qform and sform place the scan in two positions. Save it with one and open it again.',
    segmentation: 'The segmentation stopped partway. Try again, or in another browser.',
    // A FreeSurfer volume (core/user-scan/mgh.ts).
    mgh: 'This file is not a FreeSurfer MGH volume.',
    mghGzip: 'This .mgz file could not be decompressed; it may be truncated or damaged.',
    mghType:
      'This FreeSurfer volume’s voxel type is not one a scan is read from. mri_convert -odt float saves it as 32-bit floats.',
    mghGrid:
      'This FreeSurfer volume states no orientation (its goodRASFlag is 0), so it cannot be placed.',
  },
  // The dialog that opens a scan and shows it being processed (features/scan/ScanDialog.svelte).
  dialog: {
    title: 'Open your scan',
    working: 'Processing your scan',
    lead: 'Planum segments a T1-weighted MRI in this browser and opens it as the subject.',
    drop: 'Drop a file here, or',
    dropping: 'Drop the file to open it',
    choose: 'Choose a file…',
    accepts: 'One T1-weighted 3-D volume: NIfTI (.nii, .nii.gz) or FreeSurfer (.mgz, .mgh)',
    privacy: 'Stays on this device',
    privacyBody:
      'The file is read and processed in this browser. Nothing is uploaded or stored. The scan is gone when the page reloads, and links do not carry it.',
    result: 'What opens',
    resultBody: (cortical: number, structures: number) =>
      `${cortical} cortical regions (Desikan-Killiany) and ${structures} subcortical structures, labelled by Brainchop MindSnap, with each structure’s volume.`,
    device: 'This browser',
    deviceBody: {
      checking: 'Checking for WebGPU…',
      fits: 'Has WebGPU: TopoFit fits the white and pial surfaces, and their areas are measured.',
      labels:
        'Has no WebGPU: the cortex is meshed from the labels, and no surface area is measured.',
    },
    time: 'Time',
    timeBody: 'About a minute on a recent laptop. The first scan also downloads the models.',
    limits: 'Limits',
    limitsBody:
      'A research method, not for diagnosis. MindSnap’s labels were checked on one research scan.',
    // Above the planes: the file's name, then its grid as the Statistics sheet words it.
    file: (name: string, grid: string) => `${name} · ${grid}`,
    planes: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
    // The planes' accessible name, and the key under them, each entry once it is drawn.
    view: 'Three planes of your scan',
    key: {
      scan: 'Your scan as read',
      labels: 'MindSnap’s labels',
      white: 'White surface',
      pial: 'Pial surface',
    },
    steps: {
      reading: 'Read the file',
      segmenting: 'Segment the structures',
      fitting: 'Fit the cortical surfaces',
      registering: 'Register the cortex to fsaverage',
      building: 'Build the 3D view',
    },
    side: { left: 'left hemisphere', right: 'right hemisphere' },
    // In the place of the fitting step's time, and under the steps, when the fit fails on this device.
    fitFailed: 'Did not run',
    fitFailedNote:
      'The surface fit stopped on this device’s graphics. The cortex is meshed from the labels instead, and no surface area is measured.',
    noWebGpu:
      'This browser has no WebGPU: the cortex is meshed from the labels, and no surface area is measured.',
    progress: 'Processing your scan',
    elapsed: (time: string) => `${time} elapsed`,
    continues:
      'You can close this window. Processing continues, and the scan opens when it is ready.',
    // Before the reason, when a file could not be opened.
    failed: (name: string) => `${name} could not be opened.`,
    // What was dropped that is not one file, then what a scan is. `convert` follows.
    folder: (name: string) => `${name} is a folder.`,
    several: (count: number) => `${count} files were dropped.`,
    oneFile: 'Open one file: a scan is a single NIfTI or FreeSurfer volume.',
    // After the reason, for a file that is neither NIfTI nor a FreeSurfer volume.
    convert: 'dcm2niix converts a DICOM series to NIfTI.',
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
  openNote:
    'Une IRM pondérée en T1, en NIfTI ou en .mgz, segmentée sur cet appareil. Rien n’est envoyé.',
  processing: 'Afficher le traitement…',
  cancel: 'Annuler le traitement',
  cancelled: 'Traitement annulé.',
  statistics: 'Statistiques…',
  note: 'Disparaît au rechargement de la page. Les liens ne la portent pas.',
  cortex: {
    'no-webgpu': 'Son cortex est maillé à partir des étiquettes : ce navigateur n’a pas WebGPU.',
    'fit-failed':
      'Son cortex est maillé à partir des étiquettes : l’ajustement des surfaces n’a pas pu s’exécuter sur cet appareil.',
  },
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
    download: 'Un modèle n’a pas pu être téléchargé. Vérifiez la connexion, puis rouvrez l’IRM.',
    input:
      'Brainchop n’a pas pu segmenter ce fichier. Il prend une IRM 3D pondérée en T1 d’une tête.',
    series: 'Ce fichier contient une série de volumes. Ouvrez une seule IRM 3D pondérée en T1.',
    placement:
      'Le qform et le sform de ce fichier placent l’IRM à deux positions. Enregistrez-le avec un seul et rouvrez-le.',
    segmentation:
      'La segmentation s’est arrêtée en cours de route. Réessayez, ou dans un autre navigateur.',
    mgh: 'Ce fichier n’est pas un volume MGH de FreeSurfer.',
    mghGzip: 'Ce fichier .mgz n’a pas pu être décompressé ; il est peut-être tronqué ou endommagé.',
    mghType:
      'Le type de voxel de ce volume FreeSurfer n’est pas de ceux dont une IRM est lue. mri_convert -odt float l’enregistre en flottants 32 bits.',
    mghGrid:
      'Ce volume FreeSurfer n’indique aucune orientation (son goodRASFlag vaut 0) : il ne peut pas être placé.',
  },
  dialog: {
    title: 'Ouvrir votre IRM',
    working: 'Traitement de votre IRM',
    lead: 'Planum segmente une IRM pondérée en T1 dans ce navigateur et l’ouvre comme sujet.',
    drop: 'Déposez un fichier ici, ou',
    dropping: 'Déposez le fichier pour l’ouvrir',
    choose: 'Choisir un fichier…',
    accepts: 'Un volume 3D pondéré en T1 : NIfTI (.nii, .nii.gz) ou FreeSurfer (.mgz, .mgh)',
    privacy: 'Reste sur cet appareil',
    privacyBody:
      'Le fichier est lu et traité dans ce navigateur. Rien n’est envoyé ni conservé. L’IRM disparaît au rechargement de la page, et les liens ne la portent pas.',
    result: 'Ce qui s’ouvre',
    resultBody: (cortical: number, structures: number) =>
      `${cortical} régions corticales (Desikan-Killiany) et ${structures} structures sous-corticales, étiquetées par Brainchop MindSnap, avec le volume de chaque structure.`,
    device: 'Ce navigateur',
    deviceBody: {
      checking: 'Recherche de WebGPU…',
      fits: 'A WebGPU : TopoFit ajuste les surfaces blanche et piale, et leurs aires sont mesurées.',
      labels:
        'N’a pas WebGPU : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    },
    time: 'Durée',
    timeBody:
      'Environ une minute sur un portable récent. La première IRM télécharge aussi les modèles.',
    limits: 'Limites',
    limitsBody:
      'Une méthode de recherche, pas pour le diagnostic. Les étiquettes de MindSnap ont été vérifiées sur une seule IRM de recherche.',
    file: (name: string, grid: string) => `${name} · ${grid}`,
    planes: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
    view: 'Trois plans de votre IRM',
    key: {
      scan: 'Votre IRM telle que lue',
      labels: 'Étiquettes de MindSnap',
      white: 'Surface blanche',
      pial: 'Surface piale',
    },
    steps: {
      reading: 'Lire le fichier',
      segmenting: 'Segmenter les structures',
      fitting: 'Ajuster les surfaces corticales',
      registering: 'Recaler le cortex sur fsaverage',
      building: 'Construire la vue 3D',
    },
    side: { left: 'hémisphère gauche', right: 'hémisphère droit' },
    fitFailed: 'Non exécuté',
    fitFailedNote:
      'L’ajustement des surfaces s’est arrêté sur la carte graphique de cet appareil. Le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    noWebGpu:
      'Ce navigateur n’a pas WebGPU : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    progress: 'Traitement de votre IRM',
    elapsed: (time: string) => `Temps écoulé : ${time}`,
    continues:
      'Vous pouvez fermer cette fenêtre. Le traitement continue, et l’IRM s’ouvre dès qu’elle est prête.',
    failed: (name: string) => `${name} n’a pas pu être ouvert.`,
    folder: (name: string) => `${name} est un dossier.`,
    several: (count: number) => `${count} fichiers ont été déposés.`,
    oneFile: 'Ouvrez un seul fichier : une IRM est un unique volume NIfTI ou FreeSurfer.',
    convert: 'dcm2niix convertit une série DICOM en NIfTI.',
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
