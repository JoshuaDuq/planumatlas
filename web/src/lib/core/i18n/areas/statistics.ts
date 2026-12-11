/**
 * The Statistics sheet of the reader's scan: its measurements, how the fit ran, and the route's tested
 * agreement. Loaded with the sheet and the data lists (BUILD-15); the Subject list's button is
 * `scan.statistics`.
 */
export const en = {
  title: 'Statistics',
  // The sheet's first line: a subject folder's figures are measured from its files, a T1's are
  // estimates (docs/features/your-scan.md › Agreement with FreeSurfer on two held-out scans).
  lead: (subject: boolean): string =>
    subject
      ? 'Measured in this browser from your subject folder’s FreeSurfer files. Not for diagnosis.'
      : 'Estimates from your T1, made in this browser. On three test heads, the structure volumes were a median 6 to 9% below FreeSurfer’s and the pial areas 3 to 5% below. Not for diagnosis.',
  measurements: 'Measurements',
  // FreeSurfer's global measures (aseg.stats), each over its name there.
  volumes: 'Brain volumes',
  measure: 'Measure',
  volumeNames: {
    BrainSegVol: 'Brain segmentation',
    BrainSegVolNotVent: 'Brain without ventricles',
    CortexVol: 'Cortical grey matter',
    CerebralWhiteMatterVol: 'Cerebral white matter',
    SubCortGrayVol: 'Subcortical grey matter',
    TotalGrayVol: 'Total grey matter',
    SupraTentorialVol: 'Supratentorial',
    EstimatedTotalIntraCranialVol: 'Estimated intracranial volume',
  },
  // Under a hemispheric total; each side stays on one line.
  bySide: (left: string, right: string) => `Left\u00a0${left}, right\u00a0${right}`,
  // Under the volumes: of a subject folder, or of a scan segmented and fitted here.
  // A subject folder's, a fitted scan's, or one whose cortex is meshed from its labels.
  volumesNote: (source: 'subject' | 'fitted' | 'labels'): string =>
    source === 'subject'
      ? 'As in FreeSurfer 8.2’s aseg.stats, computed from the folder’s labels and surfaces.'
      : `As in FreeSurfer 8.2’s aseg.stats, computed on MindSnap’s labels${source === 'fitted' ? ' and TopoFit’s surfaces' : ''}. Only measures within 5% of FreeSurfer’s on three test heads are shown.`,
  structures: 'Subcortical structures',
  structure: 'Structure',
  midline: 'Midline structures',
  volume: 'Volume',
  // Under the subcortical and midline structures: a subject folder's corrected volumes, or voxel counts.
  structuresNote: (corrected: boolean): string =>
    corrected
      ? 'Corrected for partial volume on norm.mgz, as FreeSurfer 8.2’s mri_segstats gives aseg.stats’ Volume_mm3.'
      : 'Voxel counts at 1\u202fmm³, without the partial-volume correction of aseg.stats’ Volume_mm3.',
  // Of a FastSurfer folder: its aseg.stats is FastSurfer's segstats.py's.
  fastsurferStructuresNote:
    'Corrected for partial volume on norm.mgz, as FreeSurfer 8.2’s mri_segstats --pv gives them. This folder’s aseg.stats is FastSurfer’s segstats.py’s, which differs.',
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
  // Above the measurements, of a subject folder whose build stamp names no FreeSurfer 8 or later:
  // the version it names, or null.
  olderFolder: (version: string | null): string =>
    `${version ? `FreeSurfer ${version} wrote this folder.` : 'This folder does not name the FreeSurfer that wrote it.'} Planum measures it as FreeSurfer 8.2 does, so the folder’s own stats files may differ. Cortical and total grey matter and the curvature columns are left out: FreeSurfer 8.2 measures them otherwise than FreeSurfer 5.2 did, the one earlier version tested.`,
  // Above the measurements, where MindSnap's labels reach the edge of the scan's field of view.
  labelsAtEdge:
    'MindSnap’s labels reach the edge of the scan’s field of view, so the head is cut there. Volumes and areas count only the part inside.',
  // Above the measurements, where the scan's values are offset from 0 and some voxels hold none.
  backgroundHidden:
    'The scan’s values are offset from 0 and some of its voxels hold none, so its background may be hidden. Planum scaled it from its dimmest voxels, which may be tissue: the intensities shown and the surfaces may be off.',
  // A collapsed list: the atlas on screen and how many regions it has.
  regions: (atlas: string, count: number) => `${atlas} regions (${count})`,
  region: 'Region',
  pialArea: 'Pial area',
  // Under a region's name, its NumVert; under its pial area, its white surface's (SurfArea).
  vertices: (count: string) => `${count} vertices`,
  whiteArea: (area: string) => `White ${area}`,
  // Under a region's thickness, of a subject folder's own annotations.
  thickStd: (sd: string) => `ThickStd\u00a0${sd}`,
  // Under a region's MeanCurv: aparc.stats's other curvature columns, by their names there.
  curvatureNote: (gausCurv: string, foldInd: string, curvInd: string) =>
    `GausCurv\u00a0${gausCurv}, FoldInd\u00a0${foldInd}, CurvInd\u00a0${curvInd}`,
  downloadCsv: 'Download CSV',
  csvDownloaded: 'Statistics downloaded as CSV',
  // The archive of export.ts: the scan and its labels, and the surfaces where the cortex has them.
  downloadFiles: (surfaces: boolean): string =>
    surfaces ? 'Download labels and surfaces (ZIP)' : 'Download labels (ZIP)',
  filesDownloaded: 'Files downloaded as a ZIP archive',
  filesNote: (surfaces: boolean): string =>
    surfaces
      ? 'A FreeSurfer subject folder: the scan and the labels as volumes, the surfaces, sphere.reg once registered, the thickness and the atlases as FreeSurfer files. Planum opens it again from Open your scan.'
      : 'The scan and the labels as volumes, on FreeSurfer’s conformed grid. Planum opens the archive again from Open your scan.',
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
  // FreeSurfer's quality measures (quality.ts), each row over the file or tool it is FreeSurfer's of.
  quality: 'Quality measures',
  qualityNames: {
    contrast: 'Grey–white contrast',
    grayWhite: 'Grey/white CNR',
    grayCsf: 'Grey/CSF CNR',
    euler: 'Euler number',
    defects: 'Topological defects',
    snr: 'White-matter SNR',
  },
  // A subject folder's CSV gives each region's contrast; a T1 has no CSV.
  qualityNote: (subject: boolean, regions: boolean): string =>
    subject
      ? `As FreeSurfer 8.2 defines them, read or computed from the folder’s files.${regions ? ' The CSV gives each Desikan-Killiany region’s contrast.' : ''}`
      : 'As FreeSurfer 8.2 defines them, computed on your scan’s intensities and TopoFit’s surfaces.',
  // Why measures are not given, after their names.
  qualityAbsentNames: {
    contrast: 'grey–white contrast',
    cnr: 'contrast-to-noise ratios',
    wm_snr: 'white-matter SNR',
    euler: 'Euler number',
    defects: 'topological defects',
  },
  qualityAbsentAs: (names: string[], reason: string): string => {
    const list = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);
    return `${list.charAt(0).toUpperCase()}${list.slice(1)}: ${reason}`;
  },
  qualityAbsent: {
    meshed:
      'the cortex was meshed from the labels, so there are no white and pial surfaces to sample.',
    template:
      'TopoFit deforms a template whose topology is fixed, so its surfaces have no defects to correct.',
    scan: 'not given for a scan processed in this browser. On two of three test heads they differed from FreeSurfer’s by more than 20%.',
  },
  qualityMissing: (file: string): string => `the folder has no ${file}.`,
};

export const fr: typeof en = {
  title: 'Statistiques',
  lead: (subject: boolean): string =>
    subject
      ? 'Mesurées dans ce navigateur à partir des fichiers FreeSurfer de votre dossier de sujet. Pas pour le diagnostic.'
      : 'Estimations tirées de votre IRM T1, faites dans ce navigateur. Sur trois têtes de test, les volumes des structures étaient inférieurs de 6 à 9\u202f% en médiane à ceux de FreeSurfer, et les aires piales de 3 à 5\u202f%. Pas pour le diagnostic.',
  measurements: 'Mesures',
  volumes: 'Volumes cérébraux',
  measure: 'Mesure',
  volumeNames: {
    BrainSegVol: 'Cerveau segmenté',
    BrainSegVolNotVent: 'Cerveau sans les ventricules',
    CortexVol: 'Substance grise corticale',
    CerebralWhiteMatterVol: 'Substance blanche cérébrale',
    SubCortGrayVol: 'Substance grise sous-corticale',
    TotalGrayVol: 'Substance grise totale',
    SupraTentorialVol: 'Étage sus-tentoriel',
    EstimatedTotalIntraCranialVol: 'Volume intracrânien estimé',
  },
  bySide: (left: string, right: string) => `Gauche\u00a0${left}, droite\u00a0${right}`,
  volumesNote: (source: 'subject' | 'fitted' | 'labels'): string =>
    source === 'subject'
      ? 'Comme dans le fichier aseg.stats de FreeSurfer 8.2, calculés à partir des étiquettes et des surfaces du dossier.'
      : `Comme dans le fichier aseg.stats de FreeSurfer 8.2, calculés sur les étiquettes de MindSnap${source === 'fitted' ? ' et les surfaces de TopoFit' : ''}. Seules les mesures à moins de 5\u202f% de celles de FreeSurfer sur trois têtes de test sont affichées.`,
  structures: 'Structures sous-corticales',
  structure: 'Structure',
  midline: 'Structures médianes',
  volume: 'Volume',
  structuresNote: (corrected: boolean): string =>
    corrected
      ? 'Corrigés de l’effet de volume partiel sur norm.mgz, comme mri_segstats de FreeSurfer 8.2 donne le Volume_mm3 d’aseg.stats.'
      : 'Nombres de voxels de 1\u202fmm³, sans la correction de volume partiel du Volume_mm3 d’aseg.stats.',
  fastsurferStructuresNote:
    'Corrigés de l’effet de volume partiel sur norm.mgz, comme les donne mri_segstats --pv de FreeSurfer 8.2. L’aseg.stats de ce dossier est celui de segstats.py de FastSurfer, qui en diffère.',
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
  olderFolder: (version: string | null): string =>
    `${version ? `FreeSurfer ${version} a produit ce dossier.` : 'Ce dossier ne nomme pas la version de FreeSurfer qui l’a produit.'} Planum le mesure comme FreeSurfer 8.2, si bien que les fichiers stats du dossier peuvent différer. La substance grise corticale et totale et les colonnes de courbure sont omises\u202f: FreeSurfer 8.2 les mesure autrement que FreeSurfer 5.2, la seule version antérieure testée.`,
  labelsAtEdge:
    'Les étiquettes de MindSnap atteignent le bord du champ de vue de l’IRM, si bien que la tête y est coupée. Les volumes et les aires n’en comptent que la part intérieure.',
  backgroundHidden:
    'Les valeurs de l’IRM sont décalées de 0 et certains de ses voxels n’en ont aucune, si bien que son fond peut être masqué. Planum l’a mise à l’échelle depuis ses voxels les plus sombres, qui peuvent être du tissu\u202f: les intensités affichées et les surfaces peuvent en être faussées.',
  regions: (atlas: string, count: number) => `Régions ${atlas} (${count})`,
  region: 'Région',
  pialArea: 'Aire piale',
  vertices: (count: string) => `${count}\u00a0sommets`,
  whiteArea: (area: string) => `Blanche ${area}`,
  thickStd: (sd: string) => `ThickStd\u00a0${sd}`,
  curvatureNote: (gausCurv: string, foldInd: string, curvInd: string) =>
    `GausCurv\u00a0${gausCurv}\u202f; FoldInd\u00a0${foldInd}\u202f; CurvInd\u00a0${curvInd}`,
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
      : 'L’IRM et les étiquettes en volumes, sur la grille conformée de FreeSurfer. Planum rouvre l’archive depuis «\u00a0Ouvrir votre IRM\u00a0».',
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
  quality: 'Mesures de qualité',
  qualityNames: {
    contrast: 'Contraste gris–blanc',
    grayWhite: 'RCB gris/blanc',
    grayCsf: 'RCB gris/LCS',
    euler: 'Nombre d’Euler',
    defects: 'Défauts topologiques',
    snr: 'RSB de la substance blanche',
  },
  qualityNote: (subject: boolean, regions: boolean): string =>
    subject
      ? `Selon les définitions de FreeSurfer 8.2, lues ou calculées à partir des fichiers du dossier.${regions ? ' Le CSV donne le contraste de chaque région de Desikan-Killiany.' : ''}`
      : 'Selon les définitions de FreeSurfer 8.2, calculées sur les intensités de votre IRM et les surfaces de TopoFit.',
  qualityAbsentNames: {
    contrast: 'contraste gris–blanc',
    cnr: 'rapports contraste sur bruit',
    wm_snr: 'RSB de la substance blanche',
    euler: 'nombre d’Euler',
    defects: 'défauts topologiques',
  },
  qualityAbsentAs: (names: string[], reason: string): string => {
    const list = new Intl.ListFormat('fr', { type: 'conjunction' }).format(names);
    return `${list.charAt(0).toUpperCase()}${list.slice(1)}\u202f: ${reason}`;
  },
  qualityAbsent: {
    meshed:
      'le cortex a été maillé à partir des étiquettes, si bien qu’il n’y a pas de surfaces blanche et piale où mesurer.',
    template:
      'TopoFit déforme un gabarit dont la topologie est fixe, si bien que ses surfaces n’ont pas de défauts à corriger.',
    scan: 'non indiqués pour une IRM traitée dans ce navigateur. Sur deux des trois têtes de test, ils s’écartaient de ceux de FreeSurfer de plus de 20\u202f%.',
  },
  qualityMissing: (file: string): string => `le dossier n’a pas de fichier ${file}.`,
};
