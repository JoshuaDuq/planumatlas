export const en = {
  heading: (target: string) => `Overlap with ${target}`,
  partner: 'Compare with',
  match: {
    title: 'Match whole parcels',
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
  },
  denominator: 'Shares of this region’s full pial surface.',
  // A row's name, around what it shows: "Highlight overlap with X 956.4 mm², 34.4 % of this region".
  highlightWith: 'Highlight overlap with',
  ofRegion: 'of this region',
  more: (count: number) => `${count} more overlapping ${count === 1 ? 'region' : 'regions'}`,
  columns: ['Region', 'Area (mm²)', 'Share (%)'],
  unassigned: 'Unassigned',
  export: 'Download CSV',
  loading: 'Loading atlas comparison…',
  highlightLoading: 'Loading overlap outline…',
  retry: 'Retry comparison',
  // Spoken when the panel loads and after the CSV export (r2-status-live).
  ready: 'Atlas comparison loaded.',
  exported: 'Atlas comparison CSV downloaded.',
  viewNote:
    'Turn off sections to outline overlaps. Measurements use the full region, including hidden parts.',
  methodHeading: 'Method and sources',
  method:
    'Surface area on this brain’s original pial triangles, using the same midpoint/centroid boundaries as the viewer. Percentages include unassigned area and are not rescaled. Small overlaps remain in the table and export. Values shown are rounded; CSV retains full precision.',
  /** How each group atlas reaches this brain, said for the atlases a comparison pairs. */
  projected: {
    'hcp-mmp':
      'HCP-MMP labels are projected from a group atlas through registered spheres, not boundaries measured on this brain.',
    julich:
      'Julich-Brain areas are projected from a group maximum-probability map through registered spheres, not boundaries measured on this brain; its gap maps, cortex not yet mapped, count as unassigned. An overlap does not carry an area’s receptor measurements to another region.',
    schaefer:
      'Schaefer parcels are a group resting-state parcellation on fsaverage, projected through registered spheres, not boundaries measured on this brain; its medial wall counts as unassigned.',
  } as Record<string, string>,
  correspondence: 'This is spatial correspondence, not functional equivalence.',
};

export const fr: typeof en = {
  heading: (target: string) => `Recouvrement avec ${target}`,
  partner: 'Comparer avec',
  match: {
    title: 'Associer des parcelles entières',
    intro: (atlas: string) =>
      `Quelles parcelles entières de l’atlas ${atlas} recouvrent le mieux cette région\u202f? Le meilleur choix maximise le coefficient de Dice sur la surface piale de ce cerveau.`,
    best: 'Meilleur ensemble',
    single: 'Meilleure parcelle',
    all: 'Tout',
    clear: 'Effacer',
    selected: (n: number) =>
      n > 1 ? `${n} parcelles sélectionnées` : `${n} parcelle sélectionnée`,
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
  },
  denominator: 'Parts de toute la surface piale de cette région.',
  highlightWith: 'Tracer le recouvrement avec',
  ofRegion: 'de cette région',
  more: (count: number) =>
    count === 1 ? '1 autre région en recouvrement' : `${count} autres régions en recouvrement`,
  columns: ['Région', 'Surface (mm²)', 'Part (%)'],
  unassigned: 'Non assigné',
  export: 'Télécharger CSV',
  loading: 'Chargement de la comparaison des atlas…',
  highlightLoading: 'Chargement du contour de recouvrement…',
  retry: 'Réessayer la comparaison',
  ready: 'Comparaison des atlas chargée.',
  exported: 'Fichier CSV de la comparaison des atlas téléchargé.',
  viewNote:
    'Désactivez les coupes pour tracer les recouvrements. Les mesures portent sur toute la région, y compris les parties masquées.',
  methodHeading: 'Méthode et sources',
  method:
    'Surface des triangles piaux originaux de ce cerveau, avec les mêmes limites par milieux et centroïdes que dans le modèle. Les pourcentages incluent la surface non assignée et ne sont pas renormalisés. Les petits recouvrements restent dans le tableau et l’export. Les valeurs affichées sont arrondies\u202f; le CSV conserve toute la précision.',
  projected: {
    'hcp-mmp':
      'Les étiquettes HCP-MMP sont projetées depuis un atlas de groupe par les sphères recalées, sans mesure des limites sur ce cerveau.',
    julich:
      'Les aires de Julich-Brain sont projetées depuis une carte de probabilité maximale de groupe par les sphères recalées, sans mesure des limites sur ce cerveau\u202f; ses cartes lacunaires, cortex non encore cartographié, comptent comme non assignées. Un recouvrement ne transfère pas les mesures de récepteurs d’une aire à une autre région.',
    schaefer:
      'Les parcelles de Schaefer sont une parcellisation de groupe au repos sur fsaverage, projetée par les sphères recalées, sans mesure des limites sur ce cerveau\u202f; sa paroi médiane compte comme non assignée.',
  },
  correspondence: 'Il s’agit d’une correspondance spatiale, sans équivalence fonctionnelle.',
};
