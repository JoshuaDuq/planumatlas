/**
 * The Overlay tool's region table of a map. Loaded with the tool (BUILD-15); the rest of the tool's
 * wording is `overlay`.
 */
export const en = {
  download: 'Download region table',
  hint: (series: boolean): string =>
    series
      ? 'A CSV of each region’s mean in every volume, before the threshold, for the atlas and structures shown.'
      : 'A CSV of each region’s mean, SD and median, before the threshold, for the atlas and structures shown.',
  loading: 'Reading every region…',
  failed: 'The region table could not be made.',
};

export const fr: typeof en = {
  download: 'Télécharger le tableau des régions',
  hint: (series: boolean) =>
    series
      ? 'Un CSV de la moyenne de chaque région à chaque volume, avant le seuil, pour l’atlas et les structures affichés.'
      : 'Un CSV de la moyenne, de l’écart type et de la médiane de chaque région, avant le seuil, pour l’atlas et les structures affichés.',
  loading: 'Lecture de chaque région…',
  failed: 'Le tableau des régions n’a pas pu être produit.',
};
