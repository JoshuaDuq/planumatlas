export const en = {
  heading: 'Functional networks',
  yeo: 'Yeo 7 networks',
  yeo17: 'Yeo 17 networks',
  yeo17Note:
    'A second clustering of the same data, not a subdivision of the seven: a region can lie in a network named after another of the seven. Counted and thresholded as above.',
  yeo17Loading: 'Loading the 17 networks…',
  yeo17Failed: 'The 17 networks could not be loaded.',
  cabNp: 'CAB-NP networks',
  cabNpNote: 'The whole HCP-MMP area is assigned to one network by CAB-NP (Ji et al. 2019).',
  notes: {
    vertices:
      'Shares of assigned source vertices; unassigned vertices excluded. Shares below 5% hidden without rescaling.',
    voxels:
      'Shares of assigned cortical voxels; unassigned voxels excluded. Shares below 5% hidden without rescaling.',
  },
  territory:
    'Striatal voxels assigned to this cortical network in the registered map (Choi et al. 2012).',
  striatal: 'Striatal networks (Choi et al. 2012)',
  striatalNote:
    'Share of this structure’s voxels in each network’s striatal territory. Shares below 5% hidden without rescaling.',
  striatalUnassigned: (share: string) => `${share} lies outside the striatum the atlas labels.`,
  // A striatal structure too small for shares names the networks round it.
  striatalWithin: (radius: string) =>
    `Every striatal voxel within ${radius} of this structure lies in this network’s striatal territory.`,
  striatalBorder: (radius: string) =>
    `A border between networks passes within ${radius} of this structure; the network holding most of that neighbourhood comes first.`,
  striatalSmall: (floor: string, radius: string) =>
    `A structure under ${floor} is given no shares: registration lands one structure in ten more than ${radius} off.`,
  striatalCaveat:
    'A group atlas registered onto this brain from FSL’s MNI152 template: borders sit a few millimetres off. The atlas assigns networks by resting-state connectivity. Each unlabelled voxel takes the network of the nearest labelled voxel in the same structure.',
  confidence: (confident: string, low: string, filled: string) =>
    `Choi’s confidence: ${confident} of its labelled voxels confident, ${low} low, ${filled} filled.`,
  confidenceNote: (minimum: string) =>
    `Confident: a share of at least ${minimum} of the voxel’s 25 most correlated cortical vertices lies in its network; low: less; filled: the atlas did not reach it. The cut draws low and filled voxels paler.`,
  putamenCaveat:
    'Choi et al. are least confident around the dorsal putamen, where signal from the adjacent insula is only partly removed: part of its salience share may come from the insula.',
  caveat: 'Group resting-state networks, not measured function in this brain.',
};

export const fr: typeof en = {
  heading: 'Réseaux fonctionnels',
  yeo: 'Réseaux de Yeo (7)',
  yeo17: 'Réseaux de Yeo (17)',
  yeo17Note:
    'Un second regroupement des mêmes données, et non une subdivision des sept\u202f: une région peut se trouver dans un réseau nommé d’après un autre des sept. Parts comptées et masquées comme ci-dessus.',
  yeo17Loading: 'Chargement des 17 réseaux…',
  yeo17Failed: 'Impossible de charger les 17 réseaux.',
  cabNp: 'Réseaux CAB-NP',
  cabNpNote: 'L’aire HCP-MMP entière est assignée à un seul réseau par CAB-NP (Ji et al. 2019).',
  notes: {
    vertices:
      'Parts des sommets source assignés\u202f; sommets non assignés exclus. Parts inférieures à 5\u202f% masquées sans renormalisation.',
    voxels:
      'Parts des voxels corticaux assignés\u202f; voxels non assignés exclus. Parts inférieures à 5\u202f% masquées sans renormalisation.',
  },
  territory:
    'Voxels du striatum attribués à ce réseau cortical sur la carte recalée (Choi et al. 2012).',
  striatal: 'Réseaux striataux (Choi et al. 2012)',
  striatalNote:
    'Part des voxels de cette structure dans le territoire striatal de chaque réseau. Parts inférieures à 5\u202f% masquées sans renormalisation.',
  striatalUnassigned: (share: string) =>
    `${share} se trouve hors du striatum que l’atlas étiquette.`,
  striatalWithin: (radius: string) =>
    `Tous les voxels du striatum à moins de ${radius} de cette structure se trouvent dans le territoire striatal de ce réseau.`,
  striatalBorder: (radius: string) =>
    `Une limite entre réseaux passe à moins de ${radius} de cette structure\u202f; le réseau qui occupe la plus grande part de ce voisinage vient en premier.`,
  striatalSmall: (floor: string, radius: string) =>
    `Une structure de moins de ${floor} ne reçoit aucune part\u202f: le recalage place une structure sur dix à plus de ${radius} de sa position.`,
  striatalCaveat:
    'Un atlas de groupe recalé sur ce cerveau depuis le gabarit MNI152 de FSL\u202f: les limites sont décalées de quelques millimètres. L’atlas attribue les réseaux selon la connectivité au repos. Chaque voxel manquant prend le réseau du voxel étiqueté le plus proche dans la même structure.',
  confidence: (confident: string, low: string, filled: string) =>
    `Confiance de Choi\u202f: ${confident} de ses voxels étiquetés confiants, ${low} faibles, ${filled} comblés.`,
  confidenceNote: (minimum: string) =>
    `Confiant\u202f: une part d’au moins ${minimum} des 25 sommets corticaux les plus corrélés au voxel appartient à son réseau\u202f; faible\u202f: moins\u202f; comblé\u202f: l’atlas ne l’atteignait pas. La coupe dessine les voxels faibles et comblés plus pâles.`,
  putamenCaveat:
    'Choi et al. sont le moins confiants autour du putamen dorsal, où le signal de l’insula voisine n’est que partiellement retiré\u202f: une partie de sa part de saillance peut venir de l’insula.',
  caveat: 'Réseaux de repos de groupe, sans mesure fonctionnelle de ce cerveau.',
};
