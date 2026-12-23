import { grouped } from '../../format.ts';

export const en = {
  // The checked bundles count even when the minimum length filters every streamline.
  bundlesDrawn: (selected: number, total: number) =>
    `${selected} of ${total} tract ${total === 1 ? 'bundle' : 'bundles'} selected`,
  classes: {
    association: 'Association tracts',
    projection: 'Projection tracts',
    commissural: 'Commissural tracts',
    cerebellar: 'Cerebellar tracts',
  },
  whole: 'Whole',
  brainOpacity: 'Brain outline opacity',
  minimum: 'Minimum length (mm)',
  cortexOpacity: 'Cortex opacity',
  keepTracts: 'Keep tracts on other tabs',
  mriOpen: 'MRI with tracts',
  reloadMri: 'Reload the page, then open the MRI again.',
  openMriAgain: (label: string) => `Choose “${label}” again.`,
  nativeCanvas:
    'Reference brain and tracts. Drag or use arrow keys to rotate, scroll or press plus and minus to zoom. Select tract bundles in the side panel.',
  outlineLimit: 'MRI-derived brain outline; no cortical atlas labels on this outline.',
  mriHint:
    'The linked MRI uses the same scan and draws the tracts within 2\u202fmm of each slice; a cut slices both layers together.',
  metricsScope:
    'Counts and lengths use complete source streamlines after the length filter. Section cuts affect the view only.',
  outlineProvenance: 'Brain outline method and provenance',
  search: 'Search tracts',
  findByRegion: 'Find tracts by cortical region',
  // Only the dataset's own bundles are listed: a tract it does not reconstruct is not a misspelling.
  noMatchHint: (count: number, dataset: string) =>
    `Only the ${count} tract bundles reconstructed in ${dataset} are listed, and none matches this name.`,
  retry: 'Reload reference dataset',
  tryAgain: 'Try again',
  // Spoken, not shown.
  matches: (count: number) => `${count} tract ${count === 1 ? 'bundle' : 'bundles'}`,
  loaded: (name: string) => `Loaded: ${name}`,
  notLoaded: (names: string) => `Not loaded: ${names}.`,
  restored: 'Default tracts restored.',
  exported: 'Lengths CSV exported.',
  ready: 'Reference dataset ready.',
  loading: 'Loading reference dataset…',
  restore: 'Restore default tracts',
  exportMetrics: 'Export lengths CSV',
  streamlines: (shown: number, total: number) =>
    shown === total
      ? `${grouped(total)} ${total === 1 ? 'streamline' : 'streamlines'}`
      : `${grouped(shown)} of ${grouped(total)} streamlines`,
  drawnHeading: 'Selected bundles',
  drawnMore: (count: number) => `and ${grouped(count)} more`,
  mean: 'mean',
  range: 'range',
  noShown: 'No streamlines meet this length filter.',
  about: 'About this data',
  // A tract's profile. The count is this tracking run's, not a connection strength.
  perSegment: 'Per segment',
  endsUnfiltered:
    'Region percentages include all streamlines in this run, even those hidden by the length filter.',
  profileRun: (part: string, count: string) => `${part}: ${count} in this tracking run`,
  endsHeading: 'Where its streamlines end',
  endsNone: (share: string) => `No cortical region holds ${share} of its ends.`,
  endsNote: (radius: string, share: string) =>
    `Shares use all streamline ends in this run, regardless of the length filter. Each end is rounded to the nearest voxel centre and counts for every cortical region (Destrieux) with a voxel centre within ${radius} of that point. Regions below ${share} are omitted. A streamline count is this tracking run’s and does not measure connection strength.`,
  settings: 'Tract display',
  // Keyed by the code of a failure (diffusion/translations.js:56).
  errors: {
    'asset-fetch':
      'The reference data could not be downloaded. Check the connection, then try again.',
    'asset-updated':
      'A reference data file on the server no longer matches this page; Planum has probably been updated. Reload the page to continue.',
    'invalid-data': 'The reference data could not be read.',
    failed: 'The reference data could not be displayed.',
  },
};

export const fr: typeof en = {
  bundlesDrawn: (selected: number, total: number) =>
    `${selected} ${selected > 1 ? 'faisceaux sélectionnés' : 'faisceau sélectionné'} sur ${total}`,
  classes: {
    association: 'Faisceaux d’association',
    projection: 'Faisceaux de projection',
    commissural: 'Faisceaux commissuraux',
    cerebellar: 'Faisceaux cérébelleux',
  },
  whole: 'Entier',
  brainOpacity: 'Opacité du contour cérébral',
  minimum: 'Longueur minimale (mm)',
  cortexOpacity: 'Opacité du cortex',
  keepTracts: 'Garder les faisceaux sur les autres onglets',
  mriOpen: 'IRM avec faisceaux',
  reloadMri: 'Rechargez la page, puis rouvrez l’IRM.',
  openMriAgain: (label: string) => `Sélectionnez de nouveau « ${label} ».`,
  nativeCanvas:
    'Cerveau de référence et faisceaux. Glisser ou utiliser les flèches pour tourner, défiler ou appuyer sur plus et moins pour zoomer. Sélectionner les faisceaux dans le panneau.',
  outlineLimit: 'Contour cérébral dérivé de l’IRM, sans étiquettes corticales sur ce contour.',
  mriHint:
    'L’IRM liée utilise la même image et trace les faisceaux à moins de 2\u202fmm de chaque coupe\u202f; une coupe tranche les deux couches ensemble.',
  metricsScope:
    'Les nombres et longueurs utilisent les trajectoires sources complètes après le filtre de longueur. Les coupes modifient seulement la vue.',
  outlineProvenance: 'Méthode et provenance du contour cérébral',
  search: 'Rechercher des faisceaux',
  noMatchHint: (count: number, dataset: string) =>
    `Seuls les ${count} faisceaux reconstruits dans ${dataset} sont listés, et aucun ne correspond à ce nom.`,
  retry: 'Recharger les données de référence',
  tryAgain: 'Réessayer',
  matches: (count: number) => `${count} ${count === 1 ? 'faisceau' : 'faisceaux'}`,
  loaded: (name: string) => `Chargé : ${name}`,
  notLoaded: (names: string) => `Échec du chargement\u202f: ${names}.`,
  restored: 'Faisceaux initiaux rétablis.',
  exported: 'CSV des longueurs exporté.',
  ready: 'Données de référence prêtes.',
  loading: 'Chargement des données de référence…',
  restore: 'Rétablir les faisceaux initiaux',
  findByRegion: 'Trouver des faisceaux par région corticale',
  exportMetrics: 'Exporter les longueurs CSV',
  streamlines: (shown: number, total: number) =>
    shown === total
      ? `${grouped(total)} ${total === 1 ? 'trajectoire' : 'trajectoires'}`
      : `${grouped(shown)} sur ${grouped(total)} trajectoires`,
  drawnHeading: 'Faisceaux sélectionnés',
  drawnMore: (count: number) => `et ${grouped(count)} de plus`,
  mean: 'moyenne',
  range: 'étendue',
  noShown: 'Aucune trajectoire ne satisfait ce filtre de longueur.',
  about: 'À propos de ces données',
  perSegment: 'Par segment',
  endsUnfiltered:
    'Les pourcentages par région incluent toutes les trajectoires de ce suivi, même celles masquées par le filtre de longueur.',
  profileRun: (part: string, count: string) => `${part}\u202f: ${count} dans ce suivi`,
  endsHeading: 'Où se terminent ses trajectoires',
  endsNone: (share: string) => `Aucune région corticale ne reçoit ${share} de ses extrémités.`,
  endsNote: (radius: string, share: string) =>
    `Les pourcentages portent sur toutes les extrémités de ce suivi, quel que soit le filtre de longueur. Chaque extrémité est ramenée au centre du voxel le plus proche. Elle compte pour chaque région corticale (Destrieux) ayant un centre de voxel à ${radius} ou moins de ce point. Les régions sous ${share} sont omises. Le nombre de trajectoires est celui de ce suivi et ne mesure pas la force d’une connexion.`,
  settings: 'Affichage des faisceaux',
  errors: {
    'asset-fetch':
      'Les données de référence n’ont pas pu être téléchargées. Vérifiez la connexion, puis réessayez.',
    'asset-updated':
      'Un fichier de données de référence du serveur ne correspond plus à cette page\u202f; Planum a probablement été mis à jour. Rechargez la page pour continuer.',
    'invalid-data': 'Les données de référence n’ont pas pu être lues.',
    failed: 'Les données de référence n’ont pas pu être affichées.',
  },
};
