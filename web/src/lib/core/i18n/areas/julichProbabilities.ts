// A coordinate's Julich-Brain probabilities, fetched with the coordinate report (BUILD-15).

export const en = {
  heading: 'At the coordinate itself',
  section: 'Julich-Brain probabilities',
  note: 'Julich-Brain estimates the probability of finding each area at the 1 mm voxel nearest this MNI point. These estimates describe the coordinate in the atlas and come from post-mortem maps.',
  differs:
    'The sphere’s Julich-Brain shares count the atlas’s surface map on this brain, made from the same brains another way: their largest area can differ from the most probable one here.',
  none: (floor: string) => `No area is at least ${floor} probable here.`,
  gap: 'not yet mapped',
  otherSpace: (space: string) =>
    `Julich-Brain’s maps are in MNI152NLin2009cAsym; a coordinate given in ${space} has none here.`,
  loading: 'Reading Julich-Brain’s maps…',
  failed: 'Julich-Brain’s probabilities could not be read.',
  source: (version: string) => `Julich-Brain ${version} (Amunts et al. 2020), CC BY-NC-SA 4.0`,
};

export const fr: typeof en = {
  heading: 'À la coordonnée elle-même',
  section: 'Probabilités Julich-Brain',
  note: 'Julich-Brain estime la probabilité de trouver chaque aire au voxel de 1 mm le plus proche de ce point MNI. Ces estimations issues de cartes post-mortem décrivent la coordonnée dans l’atlas.',
  differs:
    'Les parts Julich-Brain de la sphère comptent la carte de surface de l’atlas sur ce cerveau, faite à partir des mêmes cerveaux par une autre voie : leur aire la plus grande peut différer de la plus probable ici.',
  none: (floor) => `Aucune aire n’atteint ${floor} de probabilité ici.`,
  gap: 'pas encore cartographiée',
  otherSpace: (space) =>
    `Les cartes de Julich-Brain sont dans MNI152NLin2009cAsym ; une coordonnée donnée dans ${space} n’en a pas ici.`,
  loading: 'Lecture des cartes de Julich-Brain…',
  failed: 'Les probabilités de Julich-Brain n’ont pas pu être lues.',
  source: (version) => `Julich-Brain ${version} (Amunts et al. 2020), CC BY-NC-SA 4.0`,
};
