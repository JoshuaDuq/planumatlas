export const en = {
  intro: (radius: string) =>
    `Keep the radius at ${radius} and move the dot through fixation. Select a position to inspect its predicted cortical territory.`,
  axis: 'Direction',
  axes: { horizontal: 'Rightward', vertical: 'Upward', dot: 'Towards the dot' },
  extent: 'Range',
  chart: 'Visual area',
  all: 'V1–V3',
  legend: { left: 'Left hemisphere', right: 'Right hemisphere' },
  hatched: (limit: string) => `Extrapolated beyond ${limit}`,
  position: 'Position along the line in degrees',
  zero: 'No predicted centre falls inside these dots in the selected area.',
  at: (distance: string, x: string, y: string) => `${distance} along the line · x ${x} · y ${y}`,
  apply: 'Show on map',
  subset: 'The second value in each cell is the extrapolated portion of that total.',
  noSubset: 'No extrapolated territory at this position.',
  part: 'including',
  partial: (limit: string) =>
    `This dot extends beyond the template at ${limit}. The table includes only centres in the template.`,
  model:
    'The model predicts receptive-field centres from anatomy. This brain had no retinotopy scan.',
  download: 'All positions (CSV)',
  notes: 'How to read the chart and sources',
  guide:
    'Zero marks fixation. Positive positions follow the chosen direction. The two bars at each position share the same scale across the chart. The scale updates when the range or area changes.',
  method: (limit: string) =>
    `We add the midthickness area of vertices whose predicted receptive-field centres lie inside or on the dot. Hatching marks the part with centres farther than ${limit} from fixation, beyond the HCP stimulus. The map’s colours show a different quantity, predicted response strength.`,
  credit: 'HCP acknowledgement',
  creditFailed: 'HCP acknowledgement unavailable.',
};
export const fr = {
  intro: (radius: string) =>
    `Gardez un rayon de ${radius} et déplacez le point en passant par la fixation. Choisissez une position pour examiner son territoire cortical prédit.`,
  axis: 'Direction',
  axes: { horizontal: 'Vers la droite', vertical: 'Vers le haut', dot: 'Vers le point' },
  extent: 'Étendue',
  chart: 'Aire visuelle',
  all: 'V1–V3',
  legend: { left: 'Hémisphère gauche', right: 'Hémisphère droit' },
  hatched: (limit: string) => `Extrapolé au-delà de ${limit}`,
  position: 'Position en degrés sur la droite',
  zero: 'Aucun centre prédit dans l’aire choisie ne tombe dans ces points.',
  at: (distance: string, x: string, y: string) => `${distance} sur la droite · x ${x} · y ${y}`,
  apply: 'Voir sur la carte',
  subset:
    'La deuxième valeur de chaque cellule indique la portion extrapolée comprise dans le total.',
  noSubset: 'Aucune surface extrapolée à cette position.',
  part: 'dont',
  partial: (limit: string) =>
    `Ce point dépasse la limite du modèle à ${limit}. Le tableau ne compte que les centres du modèle.`,
  model:
    'Le modèle prédit les centres des champs récepteurs à partir de l’anatomie. Aucune rétinotopie n’a été mesurée dans ce cerveau.',
  download: 'Toutes les positions (CSV)',
  notes: 'Lecture du graphique et sources',
  guide:
    'Le zéro marque la fixation. Les positions positives suivent la direction choisie. Les deux barres à chaque position ont la même échelle sur tout le graphique. Elle varie selon l’étendue ou l’aire choisie.',
  method: (limit: string) =>
    `Nous additionnons la surface à mi-épaisseur des sommets dont le centre prédit du champ récepteur tombe dans le point ou sur son bord. Les hachures indiquent la part dont les centres dépassent ${limit} de la fixation, au-delà du stimulus HCP. Les couleurs de la carte indiquent l’intensité de la réponse prédite.`,
  credit: 'Remerciements au HCP',
  creditFailed: 'Remerciements au HCP indisponibles.',
};
