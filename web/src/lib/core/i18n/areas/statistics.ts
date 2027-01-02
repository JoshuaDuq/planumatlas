/**
 * The Statistics sheet shows the scan’s measurements, processing steps and quality checks.
 * Loaded with the sheet and the data lists; the Subject list's button is
 * `scan.statistics`.
 */
// The limits of a T1's figures, said here, in the scan dialog, in About this data and in the archive's
// README.
const unoutlinedEn = 'Unoutlined lesions are labelled as normal tissue or omitted.';
const asymmetryEn =
  'Left–right volume differences do not match FreeSurfer’s. Do not read asymmetry from them.';

export const en = {
  title: 'Statistics',
  // The sheet's first line: a subject folder's figures are measured from its files, a T1's are estimates.
  lead: (subject: boolean): string =>
    subject
      ? 'Measured in this browser from the subject folder. Not for diagnosis.'
      : `Estimates from your T1, made in this browser and not for diagnosis. ${unoutlinedEn}`,
  unoutlined: unoutlinedEn,
  asymmetry: asymmetryEn,
  measurements: 'Measurements',
  // FreeSurfer's global measures (aseg.stats), each over its name there.
  volumes: 'Brain volumes',
  measure: 'Measure',
  volumeNames: {
    BrainSegVol: 'Brain segmentation, with ventricles and CSF',
    BrainSegVolNotVent: 'Brain without ventricles or CSF',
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
      : `As in FreeSurfer 8.2’s aseg.stats, computed on MindSnap’s labels${source === 'fitted' ? ' and TopoFit’s surfaces' : ''}. Only some of its measures are given for a T1.`,
  structures: 'Subcortical structures',
  structure: 'Structure',
  midline: 'Midline structures',
  volume: 'Volume',
  // Under the subcortical and midline structures: a subject folder's corrected volumes, or voxel counts.
  structuresNote: (corrected: boolean): string =>
    corrected
      ? 'Corrected for partial volume on norm.mgz, as FreeSurfer 8.2’s mri_segstats gives aseg.stats’ Volume_mm3.'
      : 'Voxel counts at 1\u202fmm³, without the partial-volume correction of aseg.stats’ Volume_mm3.',
  // After it, of a T1: where its volumes depart from FreeSurfer's (data/your-scan-evaluation.json).
  structuresAgreement: `The accumbens and the hippocampus are usually smaller than FreeSurfer 8.2’s. In adults aged 70 or over, the caudate can be much smaller. ${asymmetryEn}`,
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
    `Voxels over ${bound} are coarse for this method, so its volumes and areas are less certain.`,
  // Above the measurements, of a subject folder whose build stamp names no FreeSurfer 8 or later:
  // the version it names, or null.
  olderFolder: (version: string | null): string =>
    `${version ? `FreeSurfer ${version} wrote this folder.` : 'This folder does not name the FreeSurfer that wrote it.'} Planum measures it as FreeSurfer 8.2 does, so the folder’s own stats files may differ. Cortical and total grey matter and the curvature columns are left out: FreeSurfer 8.2 measures them otherwise than FreeSurfer 5.2 did, the one earlier version tested.`,
  // Above the measurements, where MindSnap's labels reach the edge of the scan or of its grid.
  labelsAtEdge:
    'MindSnap’s labels come close to the edge of the image, or of the 256 mm of it that is segmented. Check for missing anatomy before using volumes or areas.',
  // Above the measurements, where the scan's values are offset from 0 and many voxels hold 0 or none.
  backgroundHidden:
    'The scan’s values are offset from 0, and the voxels that hold 0 or no value may be its background. Planum scaled it from its dimmest voxels, which may be tissue: the labels, the intensities shown and the surfaces may be off.',
  // Above the measurements, where a caudate's label lies mostly in CSF.
  csfCaudate:
    'A caudate label lies mostly in cerebrospinal fluid, as can happen beside an enlarged ventricle. Its volume is not given.',
  // In place of that volume.
  mostlyCsf: 'Mostly CSF',
  // Above the measurements, where the reader accepted a lesion's outline (core/user-scan/lesion/).
  lesionCaution: (filled: boolean): string =>
    `The outlined lesion is left out of every other volume and area, and no thickness is given within 10\u202fmm of it. ${
      filled
        ? 'The labels and surfaces around it are estimates, made on the scan with the lesion filled with tissue mirrored from the other hemisphere.'
        : 'It was not filled, because its mirror image lies partly in the lesion, so the labels and surfaces around it are less certain.'
    }`,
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
  preparingFiles: 'Preparing ZIP…',
  filesFailed: 'The ZIP could not be created. Try again or reopen the scan.',
  filesNote: (surfaces: boolean): string =>
    surfaces
      ? 'The ZIP includes the MRI, labels, surfaces, thickness and available atlases. Review the MRI and file names for identifying information before sharing.'
      : 'The ZIP includes the MRI and labels on FreeSurfer’s conformed grid. Review the MRI and file names for identifying information before sharing.',
  // Above the sheet, for a scan read back from such an archive.
  readBack: (archive: string): string =>
    `Read back from the archive ${archive}, which Planum saved. The times are those of the run that made it, but for building the 3D view.`,
  source: 'Source',
  processing: 'Processing',
  file: 'File',
  software: 'Reconstruction',
  desikanMapped:
    'FastSurfer mapped DKT labels to Desikan-Killiany. Check the annotation source before pooling these regions with native FreeSurfer annotations.',
  noCortexLabels:
    'One or both cortex labels are missing. Hemisphere means use vertices with positive thickness. The values can differ from MeanThickness in aparc.stats.',
  input: 'Input',
  inputValue: (shape: string, voxel: string) => `${shape} voxels of ${voxel}`,
  // How the cortex was made (statistics.ts `cortex`).
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'White and pial surfaces fitted by TopoFit',
    'no-webgpu': 'Meshed from the labels; this browser has no WebGPU',
    'no-licence': 'Meshed from the labels; no FreeSurfer licence was loaded',
    'fit-failed': 'Meshed from the labels; the surface fit did not run on this device',
    subject: 'White and pial surfaces from the subject folder',
  },
  // Where the outline comes from.
  lesion: 'Lesion outline',
  lesionValue: {
    suggestion: (_file: string): string => 'Suggested by SynthStroke and accepted',
    file: (file: string): string => `Mask file ${file}`,
  },
  stages: {
    segmentation: 'Reading and segmentation',
    lesion: 'Lesion outline',
    surfaces: 'Cortical surfaces',
    registration: 'Registration',
    building: 'Building the 3D view',
    lobules: 'Cerebellar lobules',
  },
  registration: 'Registration',
  distanceError: 'Sphere distance error',
  folds: 'Folds left',
  outsideTested:
    'The cortex registration left more distance error or folds than expected. The atlases may fit your scan less well.',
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
    scan: 'not given for a scan processed in this browser.',
  },
  qualityMissing: (file: string): string => `the folder has no ${file}.`,
};

const unoutlinedFr = 'Les lésions non délimitées sont étiquetées comme tissu normal ou omises.';
const asymmetryFr = 'L’asymétrie des volumes diffère de celle de FreeSurfer. Ne l’interprétez pas.';

export const fr: typeof en = {
  title: 'Statistiques',
  lead: (subject: boolean): string =>
    subject
      ? 'Mesures calculées dans ce navigateur à partir du dossier du sujet. Pas pour le diagnostic.'
      : `Estimations tirées de votre IRM T1 dans ce navigateur, à ne pas utiliser pour le diagnostic. ${unoutlinedFr}`,
  unoutlined: unoutlinedFr,
  asymmetry: asymmetryFr,
  measurements: 'Mesures',
  volumes: 'Volumes cérébraux',
  measure: 'Mesure',
  volumeNames: {
    BrainSegVol: 'Cerveau segmenté, avec ventricules et LCR',
    BrainSegVolNotVent: 'Cerveau sans ventricules ni LCR',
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
      : `Comme dans le fichier aseg.stats de FreeSurfer 8.2, calculés sur les étiquettes de MindSnap${source === 'fitted' ? ' et les surfaces de TopoFit' : ''}. Seules certaines de ses mesures sont données pour une IRM T1.`,
  structures: 'Structures sous-corticales',
  structure: 'Structure',
  midline: 'Structures médianes',
  volume: 'Volume',
  structuresNote: (corrected: boolean): string =>
    corrected
      ? 'Corrigés de l’effet de volume partiel sur norm.mgz, comme mri_segstats de FreeSurfer 8.2 donne le Volume_mm3 d’aseg.stats.'
      : 'Nombres de voxels de 1\u202fmm³, sans la correction de volume partiel du Volume_mm3 d’aseg.stats.',
  structuresAgreement: `Le noyau accumbens et l’hippocampe sont en général plus petits que ceux de FreeSurfer 8.2. À partir de 70\u00a0ans, le noyau caudé peut être beaucoup plus petit. ${asymmetryFr}`,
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
    `Des voxels de plus de ${bound} sont grossiers pour cette méthode, si bien que ses volumes et ses aires sont moins sûrs.`,
  olderFolder: (version: string | null): string =>
    `${version ? `FreeSurfer ${version} a produit ce dossier.` : 'Ce dossier ne nomme pas la version de FreeSurfer qui l’a produit.'} Planum le mesure comme FreeSurfer 8.2, si bien que les fichiers stats du dossier peuvent différer. La substance grise corticale et totale et les colonnes de courbure sont omises\u202f: FreeSurfer 8.2 les mesure autrement que FreeSurfer 5.2, la seule version antérieure testée.`,
  labelsAtEdge:
    'Les étiquettes de MindSnap arrivent près du bord de l’image, ou des 256 mm qui en sont segmentés. Vérifiez que l’anatomie est complète avant d’utiliser les volumes ou les aires.',
  backgroundHidden:
    'Les valeurs de l’IRM sont décalées de 0, et les voxels qui valent 0 ou n’ont aucune valeur peuvent être son fond. Planum l’a mise à l’échelle depuis ses voxels les plus sombres, qui peuvent être du tissu\u202f: les étiquettes, les intensités affichées et les surfaces peuvent en être faussées.',
  csfCaudate:
    'Une étiquette du noyau caudé se trouve surtout dans le liquide cérébro-spinal, ce qui peut arriver à côté d’un ventricule élargi. Son volume n’est pas donné.',
  mostlyCsf: 'Surtout du LCR',
  lesionCaution: (filled: boolean): string =>
    `La lésion délimitée est exclue de tous les autres volumes et aires, et aucune épaisseur n’est donnée à moins de 10\u202fmm d’elle. ${
      filled
        ? 'Les étiquettes et les surfaces qui l’entourent sont des estimations, faites sur l’IRM dont la lésion a été remplie avec le tissu symétrique de l’autre hémisphère.'
        : 'Elle n’a pas été remplie, car son image en miroir se trouve en partie dans la lésion, si bien que les étiquettes et les surfaces qui l’entourent sont moins sûres.'
    }`,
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
  preparingFiles: 'Préparation du ZIP…',
  filesFailed: 'Impossible de créer le ZIP. Réessayez ou ouvrez de nouveau l’IRM.',
  filesNote: (surfaces: boolean): string =>
    surfaces
      ? 'Le ZIP contient l’IRM, les étiquettes, les surfaces, l’épaisseur et les atlas disponibles. Vérifiez que l’IRM et les noms de fichiers ne permettent pas d’identifier la personne avant tout partage.'
      : 'Le ZIP contient l’IRM et les étiquettes sur la grille conformée de FreeSurfer. Vérifiez que l’IRM et les noms de fichiers ne permettent pas d’identifier la personne avant tout partage.',
  readBack: (archive: string): string =>
    `Fichiers relus depuis l’archive ${archive}, enregistrée par Planum. Les durées sont celles du traitement qui l’a produite, sauf la construction de la vue 3D.`,
  source: 'Source',
  processing: 'Traitement',
  file: 'Fichier',
  software: 'Reconstruction',
  desikanMapped:
    'FastSurfer a converti les étiquettes DKT en annotations Desikan-Killiany. Vérifiez leur origine avant de regrouper ces régions avec les annotations natives de FreeSurfer.',
  noCortexLabels:
    'Il manque au moins un fichier cortex.label. Les moyennes par hémisphère utilisent les sommets d’épaisseur positive. Elles peuvent différer de MeanThickness dans aparc.stats.',
  input: 'Entrée',
  inputValue: (shape: string, voxel: string) => `${shape} voxels de ${voxel}`,
  cortex: 'Cortex',
  cortexValue: {
    fitted: 'Surfaces blanche et piale ajustées par TopoFit',
    'no-webgpu': 'Maillé à partir des étiquettes ; ce navigateur n’a pas WebGPU',
    'no-licence': 'Maillé à partir des étiquettes ; aucune licence FreeSurfer n’était chargée',
    'fit-failed':
      'Maillé à partir des étiquettes ; l’ajustement des surfaces n’a pas pu s’exécuter sur cet appareil',
    subject: 'Surfaces blanche et piale du dossier du sujet',
  },
  lesion: 'Contour de la lésion',
  lesionValue: {
    suggestion: (_file: string): string => 'Proposé par SynthStroke et accepté',
    file: (file: string): string => `Fichier de masque ${file}`,
  },
  stages: {
    segmentation: 'Lecture et segmentation',
    lesion: 'Contour de la lésion',
    surfaces: 'Surfaces corticales',
    registration: 'Recalage',
    building: 'Construction de la vue 3D',
    lobules: 'Lobules cérébelleux',
  },
  registration: 'Recalage',
  distanceError: 'Erreur de distance de la sphère',
  folds: 'Replis restants',
  outsideTested:
    'Le recalage du cortex a laissé plus d’erreur de distance ou de plis que prévu. Les atlas peuvent moins bien correspondre à votre IRM.',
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
    scan: 'non indiqués pour une IRM traitée dans ce navigateur.',
  },
  qualityMissing: (file: string): string => `le dossier n’a pas de fichier ${file}.`,
};
