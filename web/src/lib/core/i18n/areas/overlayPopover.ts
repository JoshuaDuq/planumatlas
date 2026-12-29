/** What only the Overlay popover says. Loaded with it; the wording read outside it is `overlay`. */
export const en = {
  intro:
    'Draw a statistical map or mask in an MNI template on this brain. The file is read on this computer and never sent.',
  space: 'Template',
  choose: 'Choose a NIfTI file…',
  another: 'Choose another file…',
  reading: (name: string) => `Reading ${name}…`,
  reach: (share: string) => `reaches ${share} of the cortex`,
  volumeHint:
    'Every volume is drawn at the same threshold and colour scale. Clusters are listed while it is paused.',
  play: 'Play',
  pause: 'Pause',
  title: 'Title',
  titleHint: 'Names the map in the key, saved images and tables, in place of the file’s name.',
  value: 'Value',
  threshold: 'Threshold',
  thresholdHint:
    'Values whose magnitude is above it are drawn. The map is drawn once a threshold is given; 0 draws every value but zero.',
  max: 'Colours up to',
  invalid: 'Give a threshold of 0 or more, below the top of the scale.',
  opacity: 'Opacity',
  colours: 'Colours',
  colourScales: { 'red-yellow': 'Red–yellow, blue–light blue', 'green-magenta': 'Green, magenta' },
  maps: 'Maps',
  add: 'Add another map…',
  onTop: 'Draw on top',
  covers: (title: string) => `Covers ${title} where both pass their thresholds.`,
  coveredBy: (title: string) => `Covered by ${title} where both pass their thresholds.`,
  hues: 'The two colour scales differ in hue, which red–green colour blindness can lose.',
  minVoxels: 'Minimum cluster size, voxels',
  minVoxelsHint:
    'Clusters of fewer of the map’s own voxels are neither drawn nor listed, as nilearn’s cluster_threshold.',
  minVoxelsInvalid: 'Give a whole number of voxels, 0 or more.',
  surfaceHint:
    'This brain’s own surfaces, with the same vertices and values: deeper ones open the sulci. A cut draws the pial.',
  show: 'Show on the brain',
  settings: 'Map settings',
  everyCluster: 'every cluster',
  settingsLine: (template: string, statistic: string, clusters: string, surface: string) =>
    `${template} · ${statistic} · ${clusters} · ${surface.toLowerCase()} surface`,
  remove: 'Remove',
  caveat:
    'A template-space map carried onto this brain by the template’s registration: its place on this person’s folds, not this person’s data.',
  clusters: (count: number) => `Clusters and peaks (${count})`,
  clustersLoading: 'Finding clusters…',
  clustersNone: 'No value passes the threshold.',
  clustersNoneAtSize:
    'No clusters meet both the threshold and the minimum size. Try a lower threshold or a smaller minimum size.',
  clustersFailed: 'The clusters could not be found.',
  clustersHint:
    'As nilearn’s get_clusters_table, in template millimetres. Choose a peak to place it as a coordinate and see the regions around it on this brain.',
  peak: (label: string, value: string, at: string) => `${label} · ${value} at ${at}`,
  clusterSize: (size: string) => `${size}\u202fmm³`,
  morePeaks: (count: number) => `${count} more in the CSV`,
  download: 'Download CSV',
};

export const fr: typeof en = {
  intro:
    'Affichez sur ce cerveau une carte statistique ou un masque dans un gabarit MNI. Le fichier est lu sur cet ordinateur et n’est jamais envoyé.',
  space: 'Gabarit',
  choose: 'Choisir un fichier NIfTI…',
  another: 'Choisir un autre fichier…',
  reading: (name: string) => `Lecture du fichier ${name}…`,
  reach: (share: string) => `couvre ${share} du cortex`,
  volumeHint:
    'Chaque volume est affiché au même seuil et à la même échelle de couleurs. Les amas sont listés pendant la pause.',
  play: 'Lire',
  pause: 'Pause',
  title: 'Titre',
  titleHint:
    'Nomme la carte dans la légende, les images enregistrées et les tableaux, à la place du nom du fichier.',
  value: 'Valeur',
  threshold: 'Seuil',
  thresholdHint:
    'Les valeurs dont la grandeur le dépasse sont affichées. La carte s’affiche une fois le seuil donné ; 0 affiche toute valeur non nulle.',
  max: 'Couleurs jusqu’à',
  invalid: 'Donnez un seuil de 0 ou plus, sous le haut de l’échelle.',
  opacity: 'Opacité',
  colours: 'Couleurs',
  colourScales: { 'red-yellow': 'Rouge–jaune, bleu–bleu clair', 'green-magenta': 'Vert, magenta' },
  maps: 'Cartes',
  add: 'Ajouter une carte…',
  onTop: 'Afficher au-dessus',
  covers: (title: string) => `Couvre ${title} là où les deux dépassent leur seuil.`,
  coveredBy: (title: string) => `Couverte par ${title} là où les deux dépassent leur seuil.`,
  hues: 'Les deux échelles de couleurs diffèrent par la teinte, que le daltonisme rouge–vert peut confondre.',
  minVoxels: 'Taille minimale des amas, voxels',
  minVoxelsHint:
    'Les amas de moins de voxels de la carte ne sont ni affichés ni listés, comme cluster_threshold de nilearn.',
  minVoxelsInvalid: 'Donnez un nombre entier de voxels, 0 ou plus.',
  surfaceHint:
    'Les surfaces propres à ce cerveau, aux mêmes sommets et valeurs : les plus profondes ouvrent les sillons. Une coupe affiche la piale.',
  show: 'Afficher sur le cerveau',
  settings: 'Réglages de la carte',
  everyCluster: 'tous les amas',
  settingsLine: (template: string, statistic: string, clusters: string, surface: string) =>
    `${template} · ${statistic} · ${clusters} · surface ${surface.toLowerCase()}`,
  remove: 'Retirer',
  caveat:
    'Une carte dans l’espace du gabarit, portée sur ce cerveau par le recalage du gabarit : sa place sur les plis de cette personne, pas des données de cette personne.',
  clusters: (count: number) => `Amas et pics (${count})`,
  clustersLoading: 'Recherche des amas…',
  clustersNone: 'Aucune valeur ne dépasse le seuil.',
  clustersNoneAtSize:
    'Aucun amas ne remplit les deux critères. Essayez un seuil plus bas ou réduisez la taille minimale.',
  clustersFailed: 'Les amas n’ont pas pu être trouvés.',
  clustersHint:
    'Comme get_clusters_table de nilearn, en millimètres du gabarit. Choisissez un pic pour le placer comme coordonnée et voir les régions qui l’entourent sur ce cerveau.',
  peak: (label: string, value: string, at: string) => `${label} · ${value} à ${at}`,
  clusterSize: (size: string) => `${size}\u202fmm³`,
  morePeaks: (count: number) => `${count} de plus dans le CSV`,
  download: 'Télécharger le CSV',
};
