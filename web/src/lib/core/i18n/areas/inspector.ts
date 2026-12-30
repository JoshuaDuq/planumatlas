export const en = {
  clearSelection: 'Clear selection',
  noRegionSelected: 'No region selected',
  // The region sheet's two indexes: what is known about the region, then research data measured on it.
  aboutIndex: 'About this region',
  researchIndex: 'Research data',
  segmentationLimits: 'Segmentation limits',
  // An HCP-MMP code, titled in the atlas's own word.
  areaTitle: (code: string) => `Area ${code}`,
  hintCortex: 'Select a region on the model or in the anatomy list.',
  hintStructures: 'Cortex is hidden. Internal structures are selectable.',
  hemisphere: 'Hemisphere',
  group: 'Lobe / System',
  surfaceArea: 'Pial surface area',
  // FreeSurfer's mean ± standard deviation over the region's vertices.
  meanThickness: 'Mean thickness',
  thicknessLoading: 'Loading thickness…',
  thicknessFailed: 'The thickness measurement could not be loaded.',
  volume: 'Volume',
  // Under NextBrain's own volume, where the drawn label holds under half of it.
  drawnVolume: (volume: string) => `${volume} drawn`,
  touchesLesion:
    'The outlined lesion touches this region. Only what lies outside the lesion is measured.',
  // In place of a caudate's volume, on a reader's scan.
  mostlyCsf:
    'Not given. The label lies mostly in cerebrospinal fluid, as can happen beside an enlarged ventricle.',
  // CDMD's BrainSegVolNotVent; the template is scaled to the same mean (docs/features/mni-template.md).
  smallBrain:
    'This person’s brain is small: 888\u202fcm³, against a mean of 1,133\u202fcm³ in this dataset’s 26 adults.',
  centroid: 'Centroid',
  sourceLabel: 'Source label',
  // The datasheet's one closed row, its summary hinting at the area or volume.
  measurements: 'Measurements',
  compareSides: 'Compare left and right',
  // Section headings; `network` also names the group of a region whose atlas groups by network.
  lead: { network: 'Network', functions: 'Functions', deficits: 'Linked deficits' },
  // Column heads over a section's rows.
  heads: { share: '% of region', z: 'z', group: 'Group', cases: 'Cases' },
  // Between names that hold commas themselves, in a closed section's value.
  nameBreak: '; ',
  copyValue: { copy: 'Copy', copied: 'Copied', failed: 'Could not copy' },
  linkedMri: 'Linked MRI',
  // A function's or deficit's structures beneath its opaque cortex, shown by hiding the cortex.
  showDeep: (count: number) => `Show ${count} deep ${count === 1 ? 'structure' : 'structures'}`,
  showCortex: 'Show the cortex',
  focus: 'Focus',
  isolate: 'Isolate',
  restore: 'Restore',
  // Opens the row of dissection commands (Isolate, Hide) under Focus and Linked MRI.
  moreActions: 'More',
  // One line each on what the command does: the button's tooltip and its description.
  focusHint: 'Frame this region in its colour, with the rest in grey',
  isolateHint: 'Show this region alone, framed',
  showParts: 'Parts',
  showPartsHint: (level: string) => `Show its parts alone, as ${level} draws them`,
  restoreHint: 'Show the rest of the brain again, framed whole',
  hideHint: 'Remove this region from view; Undo brings it back',
  // The reader's own highlights: More's toggle, and the strip above the panel that lists them.
  highlight: 'Highlight',
  highlightHint: 'Mark this region in a colour of your own; the stage keys it as yours',
  highlightFull: (max: number) => `At most ${max} regions can be highlighted; remove one first`,
  highlighted: (name: string, color: string) => `Highlighted in ${color.toLowerCase()}: ${name}.`,
  unhighlighted: (name: string) => `Highlight removed: ${name}.`,
  highlightColors: {
    blue: 'Blue',
    raspberry: 'Raspberry',
    green: 'Green',
    amber: 'Amber',
    violet: 'Violet',
    pink: 'Pink',
  },
  highlightStrip: {
    title: 'Your highlights',
    colorOf: (name: string, color: string) => `Colour of ${name}: ${color.toLowerCase()}`,
    colors: 'Colours',
    remove: (name: string) => `Remove the highlight of ${name}`,
    removeHint: 'Remove highlight',
    elsewhere: {
      atlas: 'Not drawn on this atlas',
      detail: 'Not drawn in this internal anatomy',
      colour: 'Not drawn under this colour',
      beneath: 'Beneath the brain’s surface',
    },
    aside: 'Not drawn while this tab shows its evidence; they come back when you leave it.',
    overlay: 'Not drawn while an overlay is shown.',
    lifted: 'Not drawn under the colour you chose.',
    show: 'Show on the brain',
  },
  constituentsHeading: 'Parts',
  constituentsNote:
    'Union of source regions. Surface smoothed; volume from the source segmentation. Small regions without a surface appear on cuts.',
  constituentCutOnly: 'Cut only',
};

export const fr: typeof en = {
  clearSelection: 'Effacer la sélection',
  noRegionSelected: 'Aucune région sélectionnée',
  aboutIndex: 'À propos de cette région',
  researchIndex: 'Données de recherche',
  segmentationLimits: 'Limites de la segmentation',
  areaTitle: (code: string) => `Aire ${code}`,
  hintCortex: 'Sélectionnez une région sur le modèle ou dans la liste anatomique.',
  hintStructures: 'Le cortex est masqué. Les structures internes sont sélectionnables.',
  hemisphere: 'Hémisphère',
  group: 'Lobe / Système',
  surfaceArea: 'Surface piale',
  meanThickness: 'Épaisseur moyenne',
  thicknessLoading: 'Chargement de l’épaisseur…',
  thicknessFailed: 'Impossible de charger la mesure d’épaisseur.',
  volume: 'Volume',
  drawnVolume: (volume: string) => `${volume} représentés`,
  touchesLesion:
    'La lésion délimitée touche cette région. Seul ce qui se trouve hors de la lésion est mesuré.',
  mostlyCsf:
    'Non donné. L’étiquette se trouve surtout dans le liquide cérébro-spinal, ce qui peut arriver à côté d’un ventricule élargi.',
  smallBrain:
    'Le cerveau de cette personne est petit\u202f: 888\u202fcm³, contre 1\u202f133\u202fcm³ en moyenne chez les 26 adultes de ce jeu de données.',
  centroid: 'Centroïde',
  sourceLabel: 'Étiquette source',
  measurements: 'Mesures',
  compareSides: 'Comparer gauche et droite',
  lead: { network: 'Réseau', functions: 'Fonctions', deficits: 'Déficits associés' },
  heads: { share: '% de la région', z: 'z', group: 'Groupe', cases: 'Cas' },
  nameBreak: '\u202f; ',
  copyValue: { copy: 'Copier', copied: 'Copié', failed: 'Copie impossible' },
  linkedMri: 'IRM liée',
  showDeep: (count: number) =>
    `Afficher ${count} ${count === 1 ? 'structure profonde' : 'structures profondes'}`,
  showCortex: 'Afficher le cortex',
  focus: 'Cibler',
  isolate: 'Isoler',
  restore: 'Rétablir',
  moreActions: 'Plus',
  focusHint: 'Cadrer cette région dans sa couleur, le reste en gris',
  isolateHint: 'Afficher cette région seule, cadrée',
  showParts: 'Parties',
  showPartsHint: (level: string) => `Afficher ses parties seules, telles que ${level} les dessine`,
  restoreHint: 'Réafficher le reste du cerveau, cadré en entier',
  hideHint: 'Retirer cette région de la vue\u202f; Annuler la rétablit',
  highlight: 'Surligner',
  highlightHint:
    'Marquer cette région d’une couleur de votre choix ; la légende la présente comme la vôtre',
  highlightFull: (max: number) =>
    `${max} régions au plus peuvent être surlignées ; retirez-en une d’abord`,
  highlighted: (name: string, color: string) =>
    `Région surlignée en ${color.toLowerCase()} : ${name}.`,
  unhighlighted: (name: string) => `Surlignage retiré : ${name}.`,
  highlightColors: {
    blue: 'Bleu',
    raspberry: 'Framboise',
    green: 'Vert',
    amber: 'Ambre',
    violet: 'Violet',
    pink: 'Rose',
  },
  highlightStrip: {
    title: 'Vos surlignages',
    colorOf: (name: string, color: string) => `Couleur de ${name} : ${color.toLowerCase()}`,
    colors: 'Couleurs',
    remove: (name: string) => `Retirer le surlignage de ${name}`,
    removeHint: 'Retirer le surlignage',
    elsewhere: {
      atlas: 'Non affichée sur cet atlas',
      detail: 'Non affichée dans cette anatomie interne',
      colour: 'Non affichée sous cette couleur',
      beneath: 'Sous la surface du cerveau',
    },
    aside:
      'Non affichés tant que cet onglet montre ses données publiées ; ils reviennent quand vous le quittez.',
    overlay: 'Non affichés pendant qu’une superposition est affichée.',
    lifted: 'Non affichés sous la couleur choisie.',
    show: 'Afficher sur le cerveau',
  },
  constituentsHeading: 'Parties',
  constituentsNote:
    'Union de régions sources. Surface lissée\u202f; volume issu de la segmentation source. Les petites régions sans surface apparaissent en coupe.',
  constituentCutOnly: 'Coupe seulement',
};
