/** The region sheet's section on a series: the map's mean in the region over time. Loaded with the section. */
export const en = {
  course: 'Map over time',
  courseIntro: (title: string) =>
    `The mean of the non-zero points of ${title} in this region at each volume, before the threshold. Choose a point to draw that volume.`,
  courseCounts: (valued: string, total: string) =>
    `The mean is over the ${valued} of the region’s ${total} whole millimetres where this volume has a value.`,
  courseLoading: 'Reading the region’s volumes…',
  courseFailed: 'The region’s course could not be read.',
  courseNone: 'This region has no solid on the stage to read the map in.',
  courseEmpty: 'The map has no value in this region.',
  courseLabel: (title: string, region: string) => `${title} in ${region} over time`,
  courseValue: (at: string, value: string) => `${at}: ${value}`,
  courseNoValue: 'no value',
  courseTime: 'Time',
  courseValues: 'Values',
  courseMean: (statistic: string | null) => `Mean ${statistic ?? 'value'}`,
  courseValued: 'Millimetres with a value',
};

export const fr: typeof en = {
  course: 'Carte dans le temps',
  courseIntro: (title: string) =>
    `La moyenne des points non nuls de ${title} dans cette région à chaque volume, avant le seuil. Choisissez un point pour afficher ce volume.`,
  courseCounts: (valued: string, total: string) =>
    `La moyenne porte sur les ${valued} des ${total} millimètres entiers de la région où ce volume a une valeur.`,
  courseLoading: 'Lecture des volumes de la région…',
  courseFailed: 'Le décours de la région n’a pas pu être lu.',
  courseNone: 'Cette région n’a pas de solide sur la scène où lire la carte.',
  courseEmpty: 'La carte n’a aucune valeur dans cette région.',
  courseLabel: (title: string, region: string) => `${title} dans ${region} au fil du temps`,
  courseValue: (at: string, value: string) => `${at} : ${value}`,
  courseNoValue: 'aucune valeur',
  courseTime: 'Temps',
  courseValues: 'Valeurs',
  courseMean: (statistic: string | null) =>
    `${statistic ?? 'Valeur'} moyen${statistic ? '' : 'ne'}`,
  courseValued: 'Millimètres avec une valeur',
};
