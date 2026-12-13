export const en = {
  target: 'Region or domain',
  group: 'Whole domains',
  side: 'Side of map',
  both: 'Both sides',
  sort: 'Order by',
  ofSample: 'Of sample',
  ofLobule: 'Of lobule',
  orderSample: 'Share of sample',
  orderLobule: 'Share of lobule',
  sample: 'Matching voxels in all lobules',
  explanation:
    'Read each overlap as a share of all matches across CerebNet lobules, then as a share of the lobule itself.',
  ranges: (floor: string) =>
    `Shares below ${floor} per map label are omitted in the source. Hatching shows the possible range.`,
  scope:
    'These overlaps describe a registered group atlas. They cannot establish an individual’s function.',
  method: 'How to read the ranges and sources',
  details:
    'Rows are ordered by the lower limit. Planum samples the map at each lobule voxel centre. The sample excludes tissue outside these lobules. The map side and the anatomical side can differ. Midline lobules may span both sides.',
  bounds:
    'Each omitted share is limited by the publication threshold and the number of remaining labelled voxels. The extremes for one lobule allow other lobules to vary in the opposite direction. The limits reflect omissions only. Registration and segmentation errors can also affect the overlaps.',
  mni: 'Here CerebNet segments an averaged scan with blurred fissures.',
  file: 'Source counts and fractions',
  open: 'Open lobule in 3D',
  chosen: 'Selected',
  matches: 'Matching voxels',
  total: 'Lobule voxels',
  unassigned: 'Outside all map labels',
  omitted: 'Omitted across all labels',
  csv: 'All lobules · CSV',
  possible: 'Only possible or no overlap',
  unavailable: 'The source counts could not be verified on this anatomy.',
  undefined: 'A sample with no matches is possible. Its percentages are undefined.',
};

export const fr: typeof en = {
  target: 'Région ou domaine',
  group: 'Domaines entiers',
  side: 'Côté de la carte',
  both: 'Les deux côtés',
  sort: 'Classer par',
  ofSample: 'De l’échantillon',
  ofLobule: 'Du lobule',
  orderSample: 'Part de l’échantillon',
  orderLobule: 'Part du lobule',
  sample: 'Voxels correspondants dans l’ensemble des lobules',
  explanation:
    'Chaque recouvrement est rapporté à tous les voxels correspondants des lobules de CerebNet, puis à tous les voxels du lobule.',
  ranges: (floor: string) =>
    `La source omet les parts inférieures à ${floor} par étiquette. Les hachures indiquent la plage possible.`,
  scope:
    'Les recouvrements décrivent un atlas de groupe recalé. Ils ne permettent pas de déterminer la fonction chez un individu.',
  method: 'Interprétation des limites et sources',
  details:
    'Le classement suit la limite inférieure. Planum échantillonne la carte au centre de chaque voxel des lobules. Les tissus en dehors de ces lobules sont exclus. Le côté de la carte et le côté anatomique peuvent différer. Les lobules médians peuvent couvrir les deux côtés.',
  bounds:
    'Le seuil de publication et le nombre de voxels étiquetés restants limitent chaque part omise. Pour calculer les extrêmes d’un lobule, les autres lobules varient en sens inverse. Ces limites reflètent uniquement les omissions. Les erreurs de recalage et de segmentation peuvent aussi modifier le recouvrement.',
  mni: 'Ici, CerebNet segmente une image moyenne dont les fissures sont floues.',
  file: 'Effectifs et fractions sources',
  open: 'Voir le lobule en 3D',
  chosen: 'Sélection',
  matches: 'Voxels correspondants',
  total: 'Voxels du lobule',
  unassigned: 'Hors des étiquettes de la carte',
  omitted: 'Omis, toutes étiquettes confondues',
  csv: 'Tous les lobules · CSV',
  possible: 'Recouvrement seulement possible ou nul',
  unavailable: 'Impossible de vérifier les effectifs sources sur cette anatomie.',
  undefined: 'L’échantillon pourrait être vide. Ses pourcentages sont alors indéfinis.',
};
