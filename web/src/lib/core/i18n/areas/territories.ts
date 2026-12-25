export const en = {
  browser: 'Find regions by territory',
  heading: 'Arterial territory',
  basis: {
    vertices:
      'Share of this region’s vertices in each territory, sampled halfway between the pial and white matter surfaces.',
    voxels: 'Share of this region’s voxels in each territory.',
  },
  unassigned: (share: string) => `${share} lies in no territory the atlas draws.`,
  // A structure too small for shares names the territories round it.
  near: (names: string) => `Near: ${names}`,
  within: (radius: string) =>
    `Only this territory accounts for at least 1% of the labelled voxels within ${radius} of this structure.`,
  border: (radius: string) =>
    `A territory border passes within ${radius} of this structure; the territory holding most of that neighbourhood comes first.`,
  small: (floor: string, radius: string) =>
    `A structure under ${floor} is given no shares: registration lands one structure in ten more than ${radius} off.`,
  caveat:
    'Typical territories from the infarcts of 1\u202f298 stroke patients (Liu et al. 2023), registered onto this brain: not this brain’s own vessels. Infarcts outline six of the 15 branches; the others follow gyri or anatomical knowledge. Collateral flow and variant anatomy move real territories by centimetres.',
  differs:
    'Anatomical studies differ from this atlas in places. The anterior cerebral artery supplies the straight gyrus and medial orbital cortex. The superior cerebellar artery supplies much of the dentate nucleus and most of the superior cerebellar peduncle. The posterior cerebral artery contributes much more to the hippocampus than the anterior choroidal artery.',
};

export const fr: typeof en = {
  browser: 'Régions par territoire',
  heading: 'Territoire artériel',
  basis: {
    vertices:
      'Part des sommets de cette région dans chaque territoire, mesurée à mi-distance entre la surface piale et celle de la substance blanche.',
    voxels: 'Part des voxels de cette région dans chaque territoire.',
  },
  unassigned: (share: string) => `${share} ne se trouve dans aucun territoire de l’atlas.`,
  near: (names: string) => `À proximité\u202f: ${names}`,
  within: (radius: string) =>
    `Dans un rayon de ${radius} autour de cette structure, seul ce territoire représente au moins 1\u202f% des voxels étiquetés.`,
  border: (radius: string) =>
    `Une limite de territoire passe à moins de ${radius} de cette structure\u202f; le territoire qui occupe la plus grande part de ce voisinage vient en premier.`,
  small: (floor: string, radius: string) =>
    `Une structure de moins de ${floor} ne reçoit aucune part\u202f: le recalage place une structure sur dix à plus de ${radius} de sa position.`,
  caveat:
    'Territoires typiques, d’après les infarctus de 1\u202f298 patients victimes d’AVC (Liu et al. 2023), recalés sur ce cerveau\u202f: pas ses propres vaisseaux. Les infarctus délimitent six des 15 branches\u202f; les autres suivent les gyrus ou les connaissances anatomiques. La circulation collatérale et les variantes anatomiques déplacent les territoires réels de plusieurs centimètres.',
  differs:
    'Les études anatomiques diffèrent de cet atlas par endroits. L’artère cérébrale antérieure irrigue le gyrus droit (gyrus rectus) et le cortex orbitaire médial. L’artère cérébelleuse supérieure irrigue une grande partie du noyau dentelé et la majeure partie du pédoncule cérébelleux supérieur. L’artère cérébrale postérieure contribue bien plus à l’hippocampe que l’artère choroïdienne antérieure.',
};
