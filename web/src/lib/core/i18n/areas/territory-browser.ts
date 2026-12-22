export const en = {
  first: 'A · Territory',
  second: 'B · Also in',
  all: 'All branches',
  none: 'No second territory',
  search: 'Region name',
  clear: 'Clear search',
  side: 'Region side',
  any: 'All sides',
  basis: 'Region type',
  section: { cortex: 'Cortex', structures: 'Structures', near: 'Nearby' },
  vertices:
    'Share of each parcel’s vertices. Planum samples the midpoint between the pial and white surfaces.',
  voxels: 'Share of each structure’s voxels.',
  near: (limit: string, radius: string) =>
    'Structures under ' +
    limit +
    ' with the selected labels within ' +
    radius +
    '. Names only, in alphabetical order by structure.',
  unavailable:
    'This template has no proximity results. Small structures without shares are absent.',
  order: 'Largest reported share first.',
  nearbyFloor: (threshold: string) =>
    'A nearby label accounts for at least ' +
    threshold +
    ' of labelled voxels in the neighbourhood. It need not occur inside the structure.',
  paired: 'Both territories must occur. The smaller share determines the order, largest first.',
  caution:
    'These registered maps show typical territories. They cannot identify individual vessels, infarcts or watershed zones.',
  grouping:
    'Groups follow Liu et al. The PCA group includes the anterior choroidal and thalamoperforating territory. Group membership does not specify arterial origin.',
  limits:
    'The authors used anatomical knowledge for the callosal territory, which they name medial lenticulostriate, and for the anterior thalamoperforating territory. They divided the middle and posterior cerebral territories into lobar parts along gyri.',
  floor: (threshold: string) =>
    'Each group adds only the reported branches. Planum omits individual shares below ' +
    threshold +
    ' and leaves their combined remainder separate from tissue outside the map.',
  cerebellar:
    'The atlas’s superior cerebellar label reaches cerebral cortex, which no cerebellar artery supplies. Planum gives that cortex its nearest cerebral territory, usually that of the posterior cerebral artery.',
  omitted: 'Omitted small shares',
  unassigned: 'No territory label',
  inspect: 'Show on brain',
  sources: 'How to read these results and sources',
  file: 'Region data',
  empty: 'No matches in this group. Try another region type or change the filters.',
  more: 'Show more',
  download: 'Download matches (CSV)',
  nearOnly: 'Labels near the structure',
  credit: 'HCP data acknowledgement',
  creditFailed: 'HCP acknowledgement unavailable.',
};

export const fr: typeof en = {
  first: 'A · Territoire',
  second: 'B · Aussi dans',
  all: 'Toutes les branches',
  none: 'Aucun second territoire',
  search: 'Nom de région',
  clear: 'Effacer la recherche',
  side: 'Côté de la région',
  any: 'Tous les côtés',
  basis: 'Type de région',
  section: { cortex: 'Cortex', structures: 'Structures', near: 'Proximité' },
  vertices:
    'Part des sommets de chaque parcelle. Planum échantillonne à mi-chemin entre la surface piale et celle de la substance blanche.',
  voxels: 'Part des voxels de chaque structure.',
  near: (limit, radius) =>
    'Structures de moins de ' +
    limit +
    ' dont le voisinage à ' +
    radius +
    ' contient les étiquettes choisies. Seuls les noms figurent ici, par ordre alphabétique des structures.',
  unavailable:
    'Ce gabarit ne fournit aucun voisinage. Les petites structures sans parts mesurées sont absentes.',
  order: 'Par part publiée décroissante.',
  nearbyFloor: (threshold) =>
    'Chaque étiquette voisine représente au moins ' +
    threshold +
    ' des voxels étiquetés du voisinage. Elle peut être absente de la structure.',
  paired:
    'Les deux territoires doivent être présents. Le tri suit la plus petite des deux parts, par ordre décroissant.',
  caution:
    'Ces cartes recalées montrent des territoires typiques. Elles ne permettent pas de repérer les vaisseaux individuels, les infarctus ou les zones jonctionnelles.',
  grouping:
    'Le regroupement suit Liu et coll. Le groupe PCA comprend le territoire choroïdien antérieur et thalamoperforant. Le groupe ne précise pas l’origine artérielle.',
  limits:
    'Les auteurs se sont appuyés sur l’anatomie pour le territoire calleux, qu’ils nomment lenticulostrié médial, et pour le territoire thalamoperforant antérieur. Ils ont divisé les territoires cérébraux moyen et postérieur en parties lobaires selon les gyrus.',
  floor: (threshold) =>
    'La part d’un groupe additionne les seules branches publiées. Planum omet les parts individuelles sous ' +
    threshold +
    ' et distingue leur somme du tissu sans territoire.',
  cerebellar:
    'Dans l’atlas, l’étiquette cérébelleuse supérieure atteint le cortex cérébral, qu’aucune artère cérébelleuse n’irrigue. Planum attribue à ce cortex le territoire cérébral le plus proche, le plus souvent celui de l’artère cérébrale postérieure.',
  omitted: 'Petites parts omises',
  unassigned: 'Sans étiquette territoriale',
  inspect: 'Voir sur le cerveau',
  sources: 'Interprétation et sources',
  file: 'Données régionales',
  empty: 'Aucun résultat dans ce groupe. Changez de type de région ou modifiez les filtres.',
  more: 'Voir plus',
  download: 'Télécharger les résultats (CSV)',
  nearOnly: 'Étiquettes à proximité de la structure',
  credit: 'Remerciements HCP',
  creditFailed: 'Remerciements HCP indisponibles.',
};
