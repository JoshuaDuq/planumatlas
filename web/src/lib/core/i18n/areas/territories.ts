export const en = {
  browser: 'Find regions by territory',
  heading: 'Typical arterial supply',
  basis: {
    vertices:
      'Share of this region’s vertices in each territory, sampled halfway between the pial and white matter surfaces.',
    voxels: 'Share of this region’s voxels in each territory.',
  },
  unassigned: (share: string) => `${share} lies in no territory the atlas draws.`,
  // A structure too small for shares names the territories round it.
  within: (radius: string) =>
    `Only this territory accounts for at least 1% of the labelled voxels within ${radius} of this structure.`,
  border: (radius: string) =>
    `A territory border passes within ${radius} of this structure; the territory holding most of that neighbourhood comes first.`,
  small: (floor: string, radius: string) =>
    `A structure under ${floor} is given no shares: registration lands one structure in ten more than ${radius} off.`,
  caveat:
    'Typical territories from where infarcts fell in 1\u202f298 stroke patients (Liu et al. 2023), registered onto this brain: not this brain’s own vessels. Collateral flow and variant anatomy move real territories by centimetres.',
};

export const fr: typeof en = {
  browser: 'Régions par territoire',
  heading: 'Vascularisation artérielle typique',
  basis: {
    vertices:
      'Part des sommets de cette région dans chaque territoire, mesurée à mi-distance entre la surface piale et celle de la substance blanche.',
    voxels: 'Part des voxels de cette région dans chaque territoire.',
  },
  unassigned: (share: string) => `${share} ne se trouve dans aucun territoire de l’atlas.`,
  within: (radius: string) =>
    `Dans un rayon de ${radius} autour de cette structure, seul ce territoire représente au moins 1\u202f% des voxels étiquetés.`,
  border: (radius: string) =>
    `Une limite de territoire passe à moins de ${radius} de cette structure\u202f; le territoire qui occupe la plus grande part de ce voisinage vient en premier.`,
  small: (floor: string, radius: string) =>
    `Une structure de moins de ${floor} ne reçoit aucune part\u202f: le recalage place une structure sur dix à plus de ${radius} de sa position.`,
  caveat:
    'Territoires typiques, d’après la localisation des infarctus de 1\u202f298 patients victimes d’AVC (Liu et al. 2023), recalés sur ce cerveau\u202f: pas ses propres vaisseaux. La circulation collatérale et les variantes anatomiques déplacent les territoires réels de plusieurs centimètres.',
};
