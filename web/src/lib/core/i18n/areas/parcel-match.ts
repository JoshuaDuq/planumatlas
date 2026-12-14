// Match whole parcels, fetched with it (BUILD-15); its title is `comparison.match`.
export const en = {
  intro: (atlas: string) =>
    `Which whole ${atlas} parcels best cover this region? “Best” maximizes pial Dice on this brain.`,
  best: 'Best set',
  single: 'Best single',
  all: 'All',
  clear: 'Clear',
  selected: (n: number) => `${n} ${n === 1 ? 'parcel' : 'parcels'} selected`,
  covered: 'Region covered',
  inside: 'Set inside region',
  shared: 'Shared',
  missed: 'Region missed',
  extra: 'Set outside region',
  outline: 'Outline on the brain',
  column: 'Parcel',
  regionShare: '% of region',
  parcelShare: '% of parcel',
  unassigned: (share: string) =>
    `${share} of the region has no assigned parcel and stays outside every set.`,
  none: 'No named parcel overlaps this region.',
  export: 'Download match CSV',
  method:
    'Dice is twice the shared area divided by the sum of the region and set areas. The set includes each checked parcel in full. Only named parcels with positive overlap are offered. The two columns divide each intersection by the region’s area and by the parcel’s own area, respectively.',
  source: 'Dice (1945)',
  data: 'Pial areas (JSON)',
  limits: 'A spatial match alone cannot establish a shared function.',
};

export const fr: typeof en = {
  intro: (atlas: string) =>
    `Quelles parcelles entières de l’atlas ${atlas} recouvrent le mieux cette région\u202f? Le meilleur choix maximise le coefficient de Dice sur la surface piale de ce cerveau.`,
  best: 'Meilleur ensemble',
  single: 'Meilleure parcelle',
  all: 'Tout',
  clear: 'Effacer',
  selected: (n: number) => (n > 1 ? `${n} parcelles sélectionnées` : `${n} parcelle sélectionnée`),
  covered: 'Part de la région couverte',
  inside: 'Part de l’ensemble dans la région',
  shared: 'Surface commune',
  missed: 'Région non couverte',
  extra: 'Ensemble hors région',
  outline: 'Tracer sur le cerveau',
  column: 'Parcelle',
  regionShare: '% de la région',
  parcelShare: '% de la parcelle',
  unassigned: (share: string) =>
    `La part non assignée de la région (${share}) reste hors de tout ensemble.`,
  none: 'Aucune parcelle nommée ne recouvre cette région.',
  export: 'Télécharger l’ensemble en CSV',
  method:
    'Le coefficient de Dice est le double de la surface commune divisé par la somme des surfaces de la région et de l’ensemble. Chaque parcelle cochée est retenue en entier. Seules les parcelles nommées qui recouvrent la région en partie ou en totalité sont proposées. Les colonnes rapportent chaque intersection à la surface de la région puis à celle de la parcelle.',
  source: 'Dice (1945)',
  data: 'Surfaces piales (JSON)',
  limits: 'Une correspondance spatiale ne suffit pas à établir une fonction commune.',
};
