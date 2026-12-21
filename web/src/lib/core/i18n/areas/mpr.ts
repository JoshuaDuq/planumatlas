export const en = {
  title: 'Linked MRI sections',
  subtitle: 'Click to place the crosshair. Arrows move it 1\u202fmm.',
  close: 'Close',
  resize: 'Linked MRI width',
  resizeHint: 'Drag to resize. Double-click for the usual width.',
  savePng: 'Save PNG',
  contrastWindow: 'Window',
  windowCenter: 'Level',
  crosshair: 'Crosshair',
  outlines: 'Surface outlines',
  outlineKey: { white: 'White surface', pial: 'Pial surface' },
  outlinesNote:
    'Surface outlines: where the white and pial surfaces of both hemispheres cross each plane, cut from their triangles.',
  outlinesFailed: 'The surfaces could not be loaded.',
  overlay: 'Overlay',
  overlays: { none: 'None', segmentation: 'Segmentation', colours: '3D view' },
  coloursNote:
    'Segmentation uses the FreeSurfer aseg colours. 3D view uses the colours of the cut faces. Where a cut grid labels the selected region, the scan shows its tint and outline. Showing segmentation agreement hides these marks.',
  resetDisplay: 'Reset display',
  faOpacity: 'FA opacity',
  faFailed: 'The FA map could not be loaded.',
  lookupFailed: 'Could not identify the region at this point. Move the crosshair to try again.',
  fa: (value: string) => `FA\u00a0${value}`,
  tracts:
    'Tracts: the streamlines the 3D view draws, within 2\u202fmm of each slice, coloured by direction (red left–right, green front–back, blue up–down).',
  faNote: 'FA: fractional anisotropy of this subject’s own diffusion scan.',
  labels: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
  planes: 'Section plane',
  positionLabel: (name: string) => `${name} position`,
  sliceAria: (name: string) => `${name} MRI. Click to place crosshair; arrow keys change slice.`,
  sliderAria: (name: string) => `${name} MRI position`,
  note: (anatomy: { individual: boolean }) =>
    `1\u202fmm ${anatomy.individual ? 'single-subject' : 'averaged-template'} grid · surface RAS coordinates.`,
  readout: (ras: string, name: string, labelId: number) => `${ras}: ${name} (label ${labelId})`,
  unlabelled: (ras: string, word: string) => `${ras}: ${word}`,
  asStage:
    'Each plane faces the way its 3D cut does. Neurological: the patient’s left on the screen’s left; radiological: their right there.',
  conventions: { neurological: 'neurological', radiological: 'radiological' },
  conventionMarks: { neurological: 'Neurological', radiological: 'Radiological' },
  seenFrom: {
    right: 'from the right',
    left: 'from the left',
    anterior: 'from the front',
    posterior: 'from behind',
    superior: 'from above',
    inferior: 'from below',
  },
  adjective: { sagittal: 'sagittal', coronal: 'coronal', axial: 'axial' },
  saved: (adjective: string) => `Saved the ${adjective} section as a PNG.`,
  canvasAria: (name: string, edges: string) =>
    `${name} MRI. Click to place the crosshair; use the position slider to change slice. ${edges}.`,
  edges: {
    top: 'at the top',
    right: 'at the right',
    bottom: 'at the bottom',
    left: 'at the left',
  },
  direction: {
    R: 'patient right',
    L: 'patient left',
    S: 'superior',
    I: 'inferior',
    P: 'posterior',
    A: 'anterior',
  },
};

export const fr: typeof en = {
  title: 'Coupes IRM liées',
  subtitle: 'Cliquez pour placer le réticule. Les flèches le déplacent de 1\u202fmm.',
  close: 'Fermer',
  resize: 'Largeur de l’IRM liée',
  resizeHint: 'Faites glisser pour redimensionner. Double-cliquez pour la largeur habituelle.',
  savePng: 'Enregistrer PNG',
  contrastWindow: 'Fenêtre',
  windowCenter: 'Niveau',
  crosshair: 'Réticule',
  outlines: 'Contours des surfaces',
  outlineKey: { white: 'Surface blanche', pial: 'Surface piale' },
  outlinesNote:
    'Contours des surfaces\u202f: là où les surfaces blanche et piale des deux hémisphères coupent chaque plan, découpées dans leurs triangles.',
  outlinesFailed: 'Les surfaces n’ont pas pu être chargées.',
  overlay: 'Superposition',
  overlays: { none: 'Aucune', segmentation: 'Segmentation', colours: 'Vue 3D' },
  coloursNote:
    'Segmentation utilise les couleurs d’aseg (FreeSurfer). Vue 3D reprend les couleurs des faces coupées. Là où une grille de coupe identifie la région sélectionnée, l’IRM la teinte et en trace le contour. L’affichage de l’accord des segmentations masque ces marques.',
  resetDisplay: 'Réinitialiser l’affichage',
  faOpacity: 'Opacité FA',
  faFailed: 'La carte FA n’a pas pu être chargée.',
  lookupFailed:
    'Impossible d’identifier la région à cet endroit. Déplacez le réticule pour réessayer.',
  fa: (value: string) => `FA\u00a0${value}`,
  tracts:
    'Faisceaux\u202f: les trajectoires que trace la vue 3D, à moins de 2\u202fmm de chaque coupe, colorées selon leur direction (rouge gauche–droite, vert avant–arrière, bleu haut–bas).',
  faNote: 'FA\u202f: anisotropie fractionnelle de l’image de diffusion de ce même sujet.',
  labels: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
  planes: 'Plan de coupe',
  positionLabel: (name: string) => {
    const adj = { Sagittal: 'sagittale', Coronal: 'coronale', Axial: 'axiale' }[name] ?? name;
    return `Position ${adj}`;
  },
  sliceAria: (name: string) => {
    const adj = { Sagittal: 'sagittale', Coronal: 'coronale', Axial: 'axiale' }[name] ?? name;
    return `Coupe IRM ${adj}. Cliquez pour placer le réticule ; les touches fléchées changent de coupe.`;
  },
  sliderAria: (name: string) => {
    const adj = { Sagittal: 'sagittale', Coronal: 'coronale', Axial: 'axiale' }[name] ?? name;
    return `Position IRM ${adj}`;
  },
  note: (anatomy: { individual: boolean }) =>
    `Grille de 1\u202fmm ${anatomy.individual ? 'd’un sujet unique' : 'd’un gabarit moyenné'} · coordonnées RAS de surface.`,
  readout: (ras: string, name: string, labelId: number) =>
    `${ras}\u202f: ${name} (étiquette ${labelId})`,
  unlabelled: (ras: string, word: string) => `${ras}\u202f: ${word}`,
  asStage:
    'Chaque plan est orienté comme sa coupe 3D. Neurologique\u202f: la gauche du patient à gauche de l’écran\u202f; radiologique\u202f: sa droite.',
  conventions: { neurological: 'neurologique', radiological: 'radiologique' },
  conventionMarks: { neurological: 'Neurologique', radiological: 'Radiologique' },
  seenFrom: {
    right: 'depuis la droite',
    left: 'depuis la gauche',
    anterior: 'depuis l’avant',
    posterior: 'depuis l’arrière',
    superior: 'depuis le haut',
    inferior: 'depuis le bas',
  },
  adjective: { sagittal: 'sagittale', coronal: 'coronale', axial: 'axiale' },
  saved: (adjective: string) => `Coupe ${adjective} enregistrée au format PNG.`,
  canvasAria: (name: string, edges: string) =>
    `Coupe IRM ${name}. Cliquez pour placer le réticule ; utilisez le curseur de position pour changer de coupe. ${edges}.`,
  edges: { top: 'en haut', right: 'à droite', bottom: 'en bas', left: 'à gauche' },
  direction: {
    R: 'droite du patient',
    L: 'gauche du patient',
    S: 'supérieur',
    I: 'inférieur',
    P: 'postérieur',
    A: 'antérieur',
  },
};
