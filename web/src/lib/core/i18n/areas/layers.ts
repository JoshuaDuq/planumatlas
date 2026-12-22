import type { KeyGround } from '../../../types/index.ts';

const EN_AREAS: Record<KeyGround, string> = {
  tissue: 'Tissue-coloured areas',
  scan: 'Areas where the scan shows',
  grey: 'Grey areas',
};
const FR_AREAS: Record<KeyGround, string> = {
  tissue: 'Les aires couleur de tissu',
  scan: 'Les aires où l’IRM reste visible',
  grey: 'Les aires grises',
};

// BigBrain's cortical layers: the region sheet's section and the stage key.
export const en = {
  heading: 'Cortical layers (BigBrain)',
  tableCaption:
    'Each layer’s share of the cortex’s thickness in this parcel, and the cells counted in it where its area was sampled',
  columns: {
    layer: 'Layer',
    share: 'Share of thickness (%)',
    cells: 'Cells per (0.1 mm)³',
  },
  patches: (count: number, area: string) =>
    `Cell density is the mean over ${count} image patches of ${area} from the same brain, ± one standard deviation. The count covers all cell bodies detected by the algorithm, including those of non-neuronal cells.`,
  paint: 'Paint layer IV across the cortex',
  compare: 'Compare cortical layers',
  shown: 'On the brain: layer IV’s share of the cortex’s thickness, from BigBrain.',
  note: 'A neural network segmented six cortical layers in BigBrain, the post-mortem brain of a 65-year-old man. Before postprocessing, it correctly classified an average of 83% of points in held-out test regions. Its confidence is lowest for layer IV: it gives motor area 4a about 8%, where layers drawn by hand on the same brain give 1%. Registration and parcel names transfer these estimates to the brain shown here.',
  basis:
    'Each share is the layer’s area-weighted mean thickness divided by the sum for all six layers. Uniform shrinkage cancels out in this ratio.',
  failed: 'The layers could not be downloaded.',
  retry: 'Retry',
  paper: 'Paper (Wagstyl et al. 2020)',
  collection: 'Layers (BigBrainWarp)',
  cellData: 'Cells (EBRAINS)',
  keyTitle: 'Layer IV’s share of the cortex’s thickness',
  // Numbers arrive formatted; `to` is null for the open top step.
  step: (from: string, to: string | null) => (to ? `${from} to under ${to}` : `${from} or more`),
  keyNote: (ground: KeyGround) =>
    `BigBrain, one histological brain; darker is more. ${EN_AREAS[ground]} have no six layers or too little data.`,
};

export const fr: typeof en = {
  heading: 'Couches corticales (BigBrain)',
  tableCaption:
    'La part de chaque couche dans l’épaisseur du cortex de cette parcelle, et les cellules qui y sont comptées là où son aire a été échantillonnée',
  columns: {
    layer: 'Couche',
    share: 'Part de l’épaisseur (%)',
    cells: 'Cellules par (0,1 mm)³',
  },
  patches: (count: number, area: string) =>
    `Pour ${area}, la densité cellulaire est la moyenne sur ${count} images de ce même cerveau, ± un écart-type. Le décompte inclut tous les corps cellulaires détectés par l’algorithme, y compris ceux des cellules non neuronales.`,
  paint: 'Peindre la couche IV sur tout le cortex',
  compare: 'Comparer les couches corticales',
  shown: 'Sur le cerveau : la part de la couche IV dans l’épaisseur du cortex, d’après BigBrain.',
  note: 'Un réseau de neurones a segmenté les six couches corticales de BigBrain, le cerveau d’un homme de 65 ans examiné après sa mort. Avant le post-traitement, il a correctement classé en moyenne 83 % des points des régions de test exclues de l’entraînement. Sa confiance est la plus faible pour la couche IV : il en donne environ 8 % dans l’aire motrice 4a, contre 1 % pour les couches tracées à la main sur ce même cerveau. Le recalage et le nom des parcelles permettent de reporter ces estimations sur le cerveau affiché.',
  basis:
    'Chaque part est l’épaisseur moyenne de la couche, pondérée par la surface, divisée par la somme des moyennes des six couches. Une rétraction uniforme du tissu ne change pas ce rapport.',
  failed: 'Les couches n’ont pas pu être téléchargées.',
  retry: 'Réessayer',
  paper: 'Article (Wagstyl et al. 2020)',
  collection: 'Couches (BigBrainWarp)',
  cellData: 'Cellules (EBRAINS)',
  keyTitle: 'Part de la couche IV dans l’épaisseur du cortex',
  step: (from: string, to: string | null) =>
    to ? `de ${from} à moins de ${to}` : `${from} ou plus`,
  keyNote: (ground: KeyGround) =>
    `BigBrain, un seul cerveau histologique ; plus foncé, plus grande. ${FR_AREAS[ground]} n’ont pas six couches ou trop peu de données.`,
};
