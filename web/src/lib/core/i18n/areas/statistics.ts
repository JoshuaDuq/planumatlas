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
  // A collapsed list: the atlas on screen and how many regions it has.
  regions: (atlas: string, count: number) => `${atlas} regions (${count})`,
  region: 'Region',
  pialArea: 'Pial area',
  downloadCsv: 'Download CSV',
  csvDownloaded: 'Statistics downloaded as CSV',
  fit: 'Fit',
  file: 'File',
  input: 'Input',
  inputValue: (shape: string, voxel: string) => `${shape} voxels of ${voxel}`,
  // How the cortex was made (statistics.ts `cortex`).
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'White and pial surfaces fitted by TopoFit',
    'no-webgpu': 'Meshed from the labels; this browser has no WebGPU',
    'fit-failed': 'Meshed from the labels; the surface fit did not run on this device',
  },
  time: 'Time',
  stages: {
    segmentation: 'Reading and segmentation',
    surfaces: 'Cortical surfaces',
    registration: 'Registration',
    building: 'Building the 3D view',
  },
  registration: 'Registration',
  distanceError: 'Sphere distance error',
  folds: 'Folds left',
  testScans: (range: string) => `Test scans: ${range}`,
  agreement: 'Expected agreement',
  agreementLead:
    'Median Dice of each atlas’s regions against FreeSurfer 8.2 on two test scans, not yours: AOMIC-PIOP1 sub-0022 and FreeSurfer’s bert. Neither was used to develop this method. FastSurfer on the same scans shows how close a second FreeSurfer-class pipeline comes.',
  atlas: 'Atlas',
  testScansColumn: 'Test scans',
  fastsurfer: 'FastSurfer',
  // Under an atlas that fell below 0.9 × FastSurfer's agreement or Dice on a test scan.
  belowFastsurfer: 'Below 90% of FastSurfer on a test scan',
  outsideTested:
    'The cortex registration is outside the test scans’ range. Agreement on your scan may be lower.',
  // After the note of an atlas the test scans failed, while the reader's scan is the subject.
  lowerAgreement: (route: string, fastsurfer: string) =>
    `On a test scan this atlas fell below 90% of FastSurfer’s agreement with FreeSurfer (median Dice ${route}, FastSurfer ${fastsurfer}). Its borders on your scan are less certain.`,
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
  regions: (atlas: string, count: number) => `Régions ${atlas} (${count})`,
  region: 'Région',
  pialArea: 'Aire piale',
  downloadCsv: 'Télécharger le CSV',
  csvDownloaded: 'Statistiques téléchargées en CSV',
  fit: 'Ajustement',
  file: 'Fichier',
  input: 'Entrée',
  inputValue: (shape: string, voxel: string) => `${shape} voxels de ${voxel}`,
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'Surfaces blanche et piale ajustées par TopoFit',
    'no-webgpu': 'Maillé à partir des étiquettes ; ce navigateur n’a pas WebGPU',
    'fit-failed':
      'Maillé à partir des étiquettes ; l’ajustement des surfaces n’a pas pu s’exécuter sur cet appareil',
  },
  time: 'Durée',
  stages: {
    segmentation: 'Lecture et segmentation',
    surfaces: 'Surfaces corticales',
    registration: 'Recalage',
    building: 'Construction de la vue 3D',
  },
  registration: 'Recalage',
  distanceError: 'Erreur de distance de la sphère',
  folds: 'Replis restants',
  testScans: (range: string) => `IRM de test : ${range}`,
  agreement: 'Concordance attendue',
  agreementLead:
    'Dice médian des régions de chaque atlas face à FreeSurfer 8.2 sur deux IRM de test, pas sur la vôtre : AOMIC-PIOP1 sub-0022 et bert, l’exemple de FreeSurfer. Aucune n’a servi à mettre au point cette méthode. FastSurfer sur les mêmes IRM montre jusqu’où s’approche une seconde chaîne de type FreeSurfer.',
  atlas: 'Atlas',
  testScansColumn: 'IRM de test',
  fastsurfer: 'FastSurfer',
  belowFastsurfer: 'Sous 90 % de FastSurfer sur une IRM de test',
  outsideTested:
    'Le recalage du cortex sort de l’intervalle des IRM de test. La concordance sur votre IRM peut être plus faible.',
  lowerAgreement: (route: string, fastsurfer: string) =>
    `Sur une IRM de test, cet atlas est passé sous 90 % de la concordance de FastSurfer avec FreeSurfer (Dice médian ${route}, FastSurfer ${fastsurfer}). Ses frontières sur votre IRM sont moins sûres.`,
};
