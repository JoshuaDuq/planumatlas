// The donor section, loaded with the section rather than with the page.
type Plane = 'coronal' | 'axial' | 'sagittal';
type Side = 'left' | 'right';

export const en = {
  heading: 'Donor tissue',
  compare: 'Compare donor sections',
  notThisBrain: 'Not this brain.',
  donor: (number: number, side: Side) =>
    `Donor ${number} of NextBrain’s five, a ${side} hemisphere studied after death.`,
  outline: 'The outline is that donor’s own label, drawn on this section.',
  outlineJoined:
    'The outline joins that donor’s own labels for this region’s parts, drawn on this section.',
  stain: 'Luxol fast blue (myelin)',
  plane: {
    coronal: 'Coronal section from behind',
    axial: 'Axial section',
    sagittal: 'Sagittal section',
  },
  source: (donorCase: string, block: number, section: number) =>
    `Casamitjana et al., Nature 2025 · UCL BrainAtlas ${donorCase}, block ${block}, slice ${section}`,
  picture: (number: number, plane: Plane) =>
    `Luxol fast blue ${plane} section from donor ${number}, with the donor’s label outlined.`,
  failed: 'The donor section could not be loaded.',
  // The index of the regions that have a section.
  indexFailed: 'The list of donor sections could not be loaded.',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  panHint: 'When zoomed in, drag or press the arrow keys to move the view.',
};

const FEMININE: Record<Plane, string> = {
  coronal: 'coronale',
  axial: 'axiale',
  sagittal: 'sagittale',
};

export const fr: typeof en = {
  heading: 'Tissu d’un donneur',
  compare: 'Comparer des coupes de donneurs',
  notThisBrain: 'Pas ce cerveau.',
  donor: (number: number, side: Side) =>
    `Donneur ${number} des cinq de NextBrain, un hémisphère ${side === 'left' ? 'gauche' : 'droit'} étudié après le décès.`,
  outline: 'Le contour est l’étiquette de ce donneur, tracée sur cette coupe.',
  outlineJoined:
    'Le contour réunit les étiquettes de ce donneur pour les parties de cette région, tracées sur cette coupe.',
  stain: 'Luxol fast blue (myéline)',
  plane: {
    coronal: 'Coupe coronale, vue de derrière',
    axial: 'Coupe axiale',
    sagittal: 'Coupe sagittale',
  },
  source: (donorCase: string, block: number, section: number) =>
    `Casamitjana et al., Nature 2025 · UCL BrainAtlas ${donorCase}, bloc ${block}, coupe ${section}`,
  picture: (number: number, plane: Plane) =>
    `Coupe ${FEMININE[plane]} colorée au Luxol fast blue, donneur ${number}, avec l’étiquette du donneur en contour.`,
  failed: 'La coupe du donneur n’a pas pu être chargée.',
  indexFailed: 'La liste des coupes de donneurs n’a pas pu être chargée.',
  zoomIn: 'Zoom avant',
  zoomOut: 'Zoom arrière',
  panHint: 'Une fois la vue agrandie, faites glisser ou appuyez sur les flèches pour la déplacer.',
};
