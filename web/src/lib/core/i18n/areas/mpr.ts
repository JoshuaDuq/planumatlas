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
  overlay: 'Labels',
  overlays: { none: 'None', segmentation: 'Segmentation', colours: '3D view' },
  coloursNote:
    'Segmentation uses the FreeSurfer aseg colours. 3D view uses the colours of the labels the cut samples: FreeSurfer’s below the cortex with the teaching set, and NextBrain’s own cortical labels with NextBrain. They can differ from the cut faces. The selected region is tinted in its colour and outlined where a cut grid labels it. Showing segmentation agreement hides these marks.',
  resetDisplay: 'Reset display',
  faOpacity: 'FA opacity',
  faFailed: 'The FA map could not be loaded.',
  lookupFailed: 'Could not identify the region at this point. Move the crosshair to try again.',
  fa: (value: string) => `FA\u00a0${value}`,
  tracts:
    'Tracts: the streamlines the 3D view draws, within 2\u202fmm of each slice, coloured by orientation (red left–right, green front–back, blue up–down).',
  faNote: 'FA: fractional anisotropy of this subject’s own diffusion scan.',
  labels: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
  planes: 'Section plane',
  positionLabel: (name: string) => `${name} position`,
  note: (anatomy: { individual: boolean }) =>
    `1\u202fmm ${anatomy.individual ? 'single-subject' : 'averaged-template'} grid · surface RAS coordinates.`,
  // What the CDMD scan's own contrast does not show; the MNI template and a reader's scan differ.
  scanContrast:
    'On this scan the pallidum and lateral thalamus are nearly the same grey as the internal capsule. Their borders come from the segmentation, and the MNI template shows them better. The right hemisphere is also slightly brighter than the left.',
  ras: (position: string) => `${position} surface RAS`,
  // Under the position on a saved picture.
  space: 'Surface RAS',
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
  overlay: 'Étiquettes',
  overlays: { none: 'Aucune', segmentation: 'Segmentation', colours: 'Vue 3D' },
  coloursNote:
    'Segmentation utilise les couleurs d’aseg (FreeSurfer). Vue 3D utilise les couleurs des étiquettes que lit la coupe\u202f: celles de FreeSurfer sous le cortex avec l’ensemble pédagogique, et les étiquettes corticales de NextBrain avec NextBrain. Elles peuvent différer des faces coupées. La région sélectionnée est teintée de sa couleur et son contour est tracé là où une grille de coupe l’identifie. L’affichage de l’accord des segmentations masque ces marques.',
  resetDisplay: 'Réinitialiser l’affichage',
  faOpacity: 'Opacité FA',
  faFailed: 'La carte FA n’a pas pu être chargée.',
  lookupFailed:
    'Impossible d’identifier la région à cet endroit. Déplacez le réticule pour réessayer.',
  fa: (value: string) => `FA\u00a0${value}`,
  tracts:
    'Faisceaux\u202f: les trajectoires que trace la vue 3D, à moins de 2\u202fmm de chaque coupe, colorées selon leur orientation (rouge gauche–droite, vert avant–arrière, bleu haut–bas).',
  faNote: 'FA\u202f: anisotropie fractionnelle de l’image de diffusion de ce même sujet.',
  labels: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
  planes: 'Plan de coupe',
  positionLabel: (name: string) => {
    const adj = { Sagittal: 'sagittale', Coronal: 'coronale', Axial: 'axiale' }[name] ?? name;
    return `Position ${adj}`;
  },
  note: (anatomy: { individual: boolean }) =>
    `Grille de 1\u202fmm ${anatomy.individual ? 'd’un sujet unique' : 'd’un gabarit moyenné'} · coordonnées RAS de surface.`,
  scanContrast:
    'Sur cet examen, le pallidum et le thalamus latéral ont presque le même gris que la capsule interne. Leurs limites proviennent de la segmentation, et le gabarit MNI les montre mieux. L’hémisphère droit est aussi un peu plus clair que le gauche.',
  ras: (position: string) => `${position}, RAS de surface`,
  space: 'RAS de surface',
  asStage:
    'Chaque plan est orienté comme sa coupe 3D. Neurologique\u202f: la gauche du patient à gauche de l’écran\u202f; radiologique\u202f: sa droite.',
  conventions: { neurological: 'neurologique', radiological: 'radiologique' },
  conventionMarks: { neurological: 'Neurologique', radiological: 'Radiologique' },
  seenFrom: {
    right: 'vue de droite',
    left: 'vue de gauche',
    anterior: 'vue de face',
    posterior: 'vue de derrière',
    superior: 'vue de dessus',
    inferior: 'vue de dessous',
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
