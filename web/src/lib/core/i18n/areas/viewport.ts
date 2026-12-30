import { decimal, withUnit } from '../../format.ts';

const megabytes = (bytes: number, unit: 'MB' | 'Mo', lang: 'en' | 'fr') =>
  withUnit(decimal(bytes / 1_048_576, 1, lang), unit, lang);

export const en = {
  navigationHint: 'Drag to rotate, scroll to zoom, click to inspect',
  navigationHintTracts: 'Drag to rotate, scroll to zoom',
  // On a cut, white matter that belongs to no region; the Linked MRI's readout says the same.
  cerebralWhiteMatter: 'Cerebral white matter',
  // For a finger rather than a mouse.
  navigationHintTouch: 'Drag to rotate, pinch to zoom, tap to inspect',
  navigationHintTractsTouch: 'Drag to rotate, pinch to zoom',
  // Shown while the model has keyboard focus.
  keyboardHint: '3D view: arrow keys rotate, + − zoom',
  viewAria: 'Anatomical view',
  showKey: 'Show colour key',
  // A named view: the orientation gizmo's buttons, and the caption written onto an exported image.
  namedView: (name: string) => `${name} view`,
  sectionTool: 'Section',
  // Add holds the three that bring something onto the brain; its choice is named for a screen reader.
  placeTool: 'Add',
  placeChoice: 'What to add to the brain',
  // Add's tooltip: what it holds, since its one word does not say (2026-11-20 review).
  placeHint: (things: string) => `Add to the brain: ${things}`,
  lesionTool: 'Lesion',
  coordinateTool: 'Coordinate',
  overlayTool: 'Overlay',
  // Add's one line on a phone, whose stage is too narrow for Overlay's controls beside the brain.
  overlayNarrow: 'Overlay, for your own brain map, needs a wider screen.',
  displayTool: 'Display',
  // The stage dock and the orientation gizmo's turn buttons.
  dockLabel: '3D viewer tools',
  orbitGroup: 'Turn the model',
  orbitLeft: 'Turn left',
  orbitRight: 'Turn right',
  orbitUp: 'Turn up',
  orbitDown: 'Turn down',
  // Streamline colour is each segment's local direction: |x| red, |y| green, |z| blue.
  directionKey: {
    title: 'Local streamline orientation',
    leftRight: 'Left–right (red)',
    anteriorPosterior: 'Anterior–posterior (green)',
    superiorInferior: 'Superior–inferior (blue)',
  },
  // Visually hidden after a stage-key row whose colour is not drawn (WCAG 1.4.1).
  keyAbsent: 'Not shown in this view',
  snapshot: 'Save image (PNG)',
  fullscreen: 'Full screen',
  exitFullscreen: 'Exit full screen',
  snapshotSaved: (file: string) => `Image saved as ${file}.`,
  snapshotSelected: (name: string) => `Selected: ${name}`,
  // What the stage shows, where no panel says it: a saved image's caption, a frame's line.
  onStage: {
    tracts: 'Tracts',
    more: (count: number) => `${count} more`,
    lesion: 'Simulated lesion',
    radius: (radius: string) => `${radius} radius`,
  },
  // Save image's menu: image pixels per pixel of the stage, then the clipboard.
  snapshotAt: (scale: number) => `Save at ${scale}×`,
  copyImage: 'Copy image',
  imageCopied: 'Image copied',
  imageFailed: 'Could not copy the image',
  // An embedded page (embed=1): a still until the reader asks for the brain, and a way out to Planum.
  posterAlt:
    'Still picture of this brain, its regions in colour, with its tracts drawn through them',
  posterMapAlt: 'Still picture of this brain in grey, from the left, without the map',
  loadBrain: (megabytes: number) => `Load the 3D brain (about ${withUnit(megabytes, 'MB')})`,
  openInPlanum: 'Open in Planum',
  templateNotStated: 'template not stated',
  loadingAnatomy: 'Loading anatomy…',
  loadingWithTotal: (l: number, t: number) =>
    `Loading anatomy · ${megabytes(l, 'MB', 'en')} / ${megabytes(t, 'MB', 'en')}`,
  loadingInternal: 'Loading internal anatomy…',
  loadingInternalWithTotal: (l: number, t: number) =>
    `Loading internal anatomy · ${megabytes(l, 'MB', 'en')} / ${megabytes(t, 'MB', 'en')}`,
  progressAria: 'Anatomy download',
  loaded: 'Anatomy loaded.',
  canvasRole: '3D anatomy viewer',
  canvasLabel:
    'Brain model. Drag or use the arrow keys to rotate, Shift and an arrow key to move it, scroll or press plus and minus to zoom, click a region to select.',
  error: 'Something went wrong.',
  retry: 'Retry',
};

export const fr: typeof en = {
  navigationHint: 'Glisser : tourner, molette : zoom, clic : inspecter',
  navigationHintTracts: 'Glisser : tourner, molette : zoom',
  cerebralWhiteMatter: 'Substance blanche cérébrale',
  navigationHintTouch: 'Glisser\u202f: tourner, pincer\u202f: zoom, toucher\u202f: inspecter',
  navigationHintTractsTouch: 'Glisser\u202f: tourner, pincer\u202f: zoom',
  keyboardHint: 'Vue 3D (flèches\u202f: tourner, + −\u202f: zoom)',
  viewAria: 'Vue anatomique',
  showKey: 'Afficher la légende',
  namedView: (name: string) => `Vue ${name.toLowerCase()}`,
  sectionTool: 'Coupe',
  placeTool: 'Ajouter',
  placeChoice: 'Quoi ajouter au cerveau',
  placeHint: (things: string) => `Ajouter au cerveau\u202f: ${things}`,
  lesionTool: 'Lésion',
  coordinateTool: 'Coordonnée',
  overlayTool: 'Superposition',
  overlayNarrow:
    'La superposition, pour votre propre carte cérébrale, demande un écran plus large.',
  displayTool: 'Affichage',
  dockLabel: 'Outils du visualiseur 3D',
  orbitGroup: 'Faire pivoter le modèle',
  orbitLeft: 'Tourner à gauche',
  orbitRight: 'Tourner à droite',
  orbitUp: 'Tourner vers le haut',
  orbitDown: 'Tourner vers le bas',
  directionKey: {
    title: 'Orientation locale des trajectoires',
    leftRight: 'Gauche–droite (rouge)',
    anteriorPosterior: 'Antéro-postérieur (vert)',
    superiorInferior: 'Supéro-inférieur (bleu)',
  },
  keyAbsent: 'Absent de cette vue',
  snapshot: 'Enregistrer l’image (PNG)',
  fullscreen: 'Plein écran',
  exitFullscreen: 'Quitter le plein écran',
  snapshotAt: (scale: number) => `Enregistrer en ${scale}×`,
  copyImage: 'Copier l’image',
  imageCopied: 'Image copiée',
  imageFailed: 'Impossible de copier l’image',
  posterAlt: 'Image fixe de ce cerveau, ses régions en couleur, traversées par ses faisceaux',
  posterMapAlt: 'Image fixe de ce cerveau en gris, vu de la gauche, sans la carte',
  loadBrain: (megabytes: number) =>
    `Charger le cerveau en 3D (environ ${withUnit(megabytes, 'Mo', 'fr')})`,
  openInPlanum: 'Ouvrir dans Planum',
  templateNotStated: 'gabarit non précisé',
  snapshotSaved: (file: string) => `Image enregistrée : ${file}.`,
  snapshotSelected: (name: string) => `Sélection : ${name}`,
  onStage: {
    tracts: 'Faisceaux',
    more: (count: number) => `${count} de plus`,
    lesion: 'Lésion simulée',
    radius: (radius: string) => `rayon de ${radius}`,
  },
  loadingAnatomy: 'Chargement de l’anatomie…',
  loadingWithTotal: (l: number, t: number) =>
    `Chargement de l’anatomie · ${megabytes(l, 'Mo', 'fr')} / ${megabytes(t, 'Mo', 'fr')}`,
  loadingInternal: 'Chargement de l’anatomie interne…',
  loadingInternalWithTotal: (l: number, t: number) =>
    `Chargement de l’anatomie interne · ${megabytes(l, 'Mo', 'fr')} / ${megabytes(t, 'Mo', 'fr')}`,
  progressAria: 'Téléchargement de l’anatomie',
  loaded: 'Anatomie chargée.',
  canvasRole: 'visionneuse anatomique 3D',
  canvasLabel:
    'Modèle du cerveau. Glissez ou utilisez les flèches pour tourner, Maj et une flèche pour le déplacer, défilez ou appuyez sur plus et moins pour zoomer, cliquez sur une région pour la sélectionner.',
  error: 'Une erreur est survenue.',
  retry: 'Réessayer',
};
