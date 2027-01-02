/**
 * The Overlay tool's region table of a map, and the space its header or name gives. Loaded with the tool; the rest
 * of the tool's wording is `overlay`.
 */
export const en = {
  download: 'Download region table',
  hint: (series: boolean): string =>
    series
      ? 'A CSV for the atlas and structures shown: the mean of each region’s non-zero points in every volume, before the threshold. Coverage is the share of the region’s points that are non-zero, in the volume with the fewest.'
      : 'A CSV for the atlas and structures shown: the mean, SD and median of each region’s non-zero points, before the threshold. Coverage is the share of the region’s points that are non-zero.',
  small: (volume: string): string =>
    `Structures under ${volume} have no value: a registered map is not placed closely enough for them.`,
  loading: 'Reading every region…',
  failed: 'The region table could not be made.',
  /** A NIFTI_XFORM code for a space that is no MNI template, and the template the map is read in. */
  header: { 1: 'scanner coordinates', 3: 'Talairach coordinates' } as Record<number, string>,
  headerSays: (named: string, template: string): string =>
    `The file’s header gives ${named}. The map is read as ${template}.`,
  /** The label of the BIDS `space` entity in the file's name, where the map is read in another space. */
  nameSays: (named: string, template: string): string =>
    `The file’s name gives the space ${named}. The map is read as ${template}.`,
  /** The same of a map read in the reader's scan's own space, which a template is not. */
  onScan: {
    header: { 3: 'Talairach coordinates', 4: 'MNI152 coordinates' } as Record<number, string>,
    headerSays: (named: string): string =>
      `The file’s header gives ${named}. The map is read in this scan’s own space, so it may be misplaced.`,
    nameSays: (named: string): string =>
      `The file’s name gives the space ${named}. The map is read in this scan’s own space, so it may be misplaced.`,
  },
};

export const fr: typeof en = {
  download: 'Télécharger le tableau des régions',
  hint: (series: boolean) =>
    series
      ? 'Un CSV pour l’atlas et les structures affichés\u202f: la moyenne des points non nuls de chaque région à chaque volume, avant le seuil. La couverture est la part des points de la région qui sont non nuls, dans le volume qui en a le moins.'
      : 'Un CSV pour l’atlas et les structures affichés\u202f: la moyenne, l’écart type et la médiane des points non nuls de chaque région, avant le seuil. La couverture est la part des points de la région qui sont non nuls.',
  small: (volume) =>
    `Les structures de moins de ${volume} n’ont pas de valeur : une carte recalée n’y est pas placée assez précisément.`,
  loading: 'Lecture de chaque région…',
  failed: 'Le tableau des régions n’a pas pu être produit.',
  header: { 1: 'des coordonnées du scanner', 3: 'des coordonnées de Talairach' },
  headerSays: (named, template) =>
    `L’en-tête du fichier indique ${named}. La carte est lue comme ${template}.`,
  nameSays: (named, template) =>
    `Le nom du fichier indique l’espace ${named}. La carte est lue comme ${template}.`,
  onScan: {
    header: { 3: 'des coordonnées de Talairach', 4: 'des coordonnées MNI152' },
    headerSays: (named) =>
      `L’en-tête du fichier indique ${named}. La carte est lue dans l’espace de l’IRM et peut donc être mal placée.`,
    nameSays: (named) =>
      `Le nom du fichier indique l’espace ${named}. La carte est lue dans l’espace de l’IRM et peut donc être mal placée.`,
  },
};
