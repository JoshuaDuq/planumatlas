/**
 * The Statistics sheet of the reader's scan: its measurements, how the fit ran, and the route's tested
 * agreement. Loaded with the sheet and the data lists (BUILD-15); the Subject list's button is
 * `scan.statistics`.
 */
export const en = {
  title: 'Statistics',
  lead: 'Measured on your scan in this browser. Not for diagnosis.',
  measurements: 'Measurements',
  structures: 'Subcortical structures',
  structure: 'Structure',
  midline: 'Midline structures',
  volume: 'Volume',
  side: 'Side',
  surfaces: 'Cortical surfaces',
  white: 'White',
  pial: 'Pial',
  meanThickness: 'Mean thickness',
  thickness: 'Thickness',
  // Above the measurements, where that share is over the limit in a hemisphere: one part per side.
  shareOnSide: (share: string, side: string) => `${share} of the ${side} pial surface`,
  disagreement: (parts: string[]) =>
    `No Desikan-Killiany parcel was found on ${parts.join(' and ')}. On a sound fit that part is the medial wall. The fitted surfaces and MindSnap’s labels disagree, as they do on a file that is not a T1-weighted scan of a whole head. Do not rely on the areas.`,
  // Above the measurements, where white matter is not clearly brighter than the cortex.
  weakContrast: (ratio: string): string =>
    `White matter reads ${ratio} times as bright as the cortex in this file, less than on a T1-weighted scan. The method was made for T1-weighted scans. Do not rely on the labels or the measurements.`,
  // Above the measurements, for a scan with a voxel side over the bound.
  coarseVoxels: (bound: string) =>
    `Voxels over ${bound} are coarser than the scans this method was checked on, so its volumes and areas are less certain.`,
  // A collapsed list: the atlas on screen and how many regions it has.
  regions: (atlas: string, count: number) => `${atlas} regions (${count})`,
  region: 'Region',
  pialArea: 'Pial area',
  downloadCsv: 'Download CSV',
  csvDownloaded: 'Statistics downloaded as CSV',
  // The archive of export.ts: the scan and its labels, and the surfaces where the cortex has them.
  downloadFiles: (surfaces: boolean): string =>
    surfaces ? 'Download labels and surfaces (ZIP)' : 'Download labels (ZIP)',
  filesDownloaded: 'Files downloaded as a ZIP archive',
  filesNote: (surfaces: boolean): string =>
    surfaces
      ? 'A FreeSurfer subject folder: the scan and the labels as volumes, the surfaces, sphere.reg once registered, the thickness and the atlases as FreeSurfer files. Planum opens it again from Open your scan.'
      : 'The scan and the labels as volumes, on FreeSurfer’s conformed grid.',
  // Above the sheet, for a scan read back from such an archive.
  readBack: (archive: string): string =>
    `Read back from the archive ${archive}, which Planum saved. The times are those of the run that made it, but for building the 3D view.`,
  fit: 'Fit',
  file: 'File',
  input: 'Input',
  inputValue: (shape: string, voxel: string) => `${shape} voxels of ${voxel}`,
  // How the cortex was made (statistics.ts `cortex`).
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'White and pial surfaces fitted by TopoFit',
    'no-webgpu': 'Meshed from the labels; this browser has no WebGPU',
    'no-licence': 'Meshed from the labels; no FreeSurfer licence was loaded',
    'fit-failed': 'Meshed from the labels; the surface fit did not run on this device',
    subject: 'FreeSurfer’s white and pial surfaces, read from the subject folder',
  },
  time: 'Time',
  stages: {
    segmentation: 'Reading and segmentation',
    surfaces: 'Cortical surfaces',
    registration: 'Registration',
    building: 'Building the 3D view',
    lobules: 'Cerebellar lobules',
  },
  registration: 'Registration',
  distanceError: 'Sphere distance error',
  folds: 'Folds left',
  testScans: (range: string) => `Test scans: ${range}`,
  agreement: 'Expected agreement',
  agreementLead:
    'Median Dice of each atlas’s regions against FreeSurfer 8.2 on two test scans, not yours: AOMIC-PIOP1 sub-0022 and FreeSurfer’s bert. The registration mesh’s edge length was chosen on them. FastSurfer on the same scans shows how close a second FreeSurfer-class pipeline comes.',
  atlas: 'Atlas',
  testScansColumn: 'Test scans',
  fastsurfer: 'FastSurfer',
  outsideTested:
    'The cortex registration is outside the test scans’ range. Agreement on your scan may be lower.',
};

export const fr: typeof en = {
  title: 'Statistiques',
  lead: 'Mesurées sur votre IRM dans ce navigateur. Pas pour le diagnostic.',
  measurements: 'Mesures',
  structures: 'Structures sous-corticales',
  structure: 'Structure',
  midline: 'Structures médianes',
  volume: 'Volume',
  side: 'Côté',
  surfaces: 'Surfaces corticales',
  white: 'Blanche',
  pial: 'Piale',
  meanThickness: 'Épaisseur moyenne',
  thickness: 'Épaisseur',
  shareOnSide: (share: string, side: string) => `${share} de la surface piale ${side}`,
  disagreement: (parts: string[]) =>
    `Aucune parcelle de Desikan-Killiany n’a été trouvée sur ${parts.join(' et ')}. Sur un ajustement sain, cette part est la paroi médiale. Les surfaces ajustées et les étiquettes de MindSnap divergent, comme sur un fichier qui n’est pas une IRM pondérée en T1 d’une tête entière. Ne vous fiez pas aux aires.`,
  weakContrast: (ratio: string): string =>
    `La substance blanche est ${ratio} fois aussi claire que le cortex dans ce fichier, moins que sur une IRM pondérée en T1. La méthode a été conçue pour des IRM pondérées en T1. Ne vous fiez ni aux étiquettes ni aux mesures.`,
  coarseVoxels: (bound: string) =>
    `Des voxels de plus de ${bound} sont plus grossiers que les IRM sur lesquelles cette méthode a été vérifiée, si bien que ses volumes et ses aires sont moins sûrs.`,
  regions: (atlas: string, count: number) => `Régions ${atlas} (${count})`,
  region: 'Région',
  pialArea: 'Aire piale',
  downloadCsv: 'Télécharger le CSV',
  csvDownloaded: 'Statistiques téléchargées en CSV',
  downloadFiles: (surfaces: boolean): string =>
    surfaces
      ? 'Télécharger les étiquettes et les surfaces (ZIP)'
      : 'Télécharger les étiquettes (ZIP)',
  filesDownloaded: 'Fichiers téléchargés dans une archive ZIP',
  filesNote: (surfaces: boolean): string =>
    surfaces
      ? 'Un dossier de sujet FreeSurfer : l’IRM et les étiquettes en volumes, les surfaces, sphere.reg une fois le recalage fait, l’épaisseur et les atlas en fichiers FreeSurfer. Planum le rouvre depuis « Ouvrir votre IRM ».'
      : 'L’IRM et les étiquettes en volumes, sur la grille conformée de FreeSurfer.',
  readBack: (archive: string): string =>
    `Fichiers relus depuis l’archive ${archive}, enregistrée par Planum. Les durées sont celles du traitement qui l’a produite, sauf la construction de la vue 3D.`,
  fit: 'Ajustement',
  file: 'Fichier',
  input: 'Entrée',
  inputValue: (shape: string, voxel: string) => `${shape} voxels de ${voxel}`,
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'Surfaces blanche et piale ajustées par TopoFit',
    'no-webgpu': 'Maillé à partir des étiquettes ; ce navigateur n’a pas WebGPU',
    'no-licence': 'Maillé à partir des étiquettes ; aucune licence FreeSurfer n’était chargée',
    'fit-failed':
      'Maillé à partir des étiquettes ; l’ajustement des surfaces n’a pas pu s’exécuter sur cet appareil',
    subject: 'Surfaces blanche et piale de FreeSurfer, lues dans le dossier du sujet',
  },
  time: 'Durée',
  stages: {
    segmentation: 'Lecture et segmentation',
    surfaces: 'Surfaces corticales',
    registration: 'Recalage',
    building: 'Construction de la vue 3D',
    lobules: 'Lobules cérébelleux',
  },
  registration: 'Recalage',
  distanceError: 'Erreur de distance de la sphère',
  folds: 'Replis restants',
  testScans: (range: string) => `IRM de test : ${range}`,
  agreement: 'Concordance attendue',
  agreementLead:
    'Dice médian des régions de chaque atlas face à FreeSurfer 8.2 sur deux IRM de test, pas sur la vôtre : AOMIC-PIOP1 sub-0022 et bert, l’exemple de FreeSurfer. La longueur d’arête du maillage de recalage a été choisie sur elles. FastSurfer sur les mêmes IRM montre jusqu’où s’approche une seconde chaîne de type FreeSurfer.',
  atlas: 'Atlas',
  testScansColumn: 'IRM de test',
  fastsurfer: 'FastSurfer',
  outsideTested:
    'Le recalage du cortex sort de l’intervalle des IRM de test. La concordance sur votre IRM peut être plus faible.',
};
