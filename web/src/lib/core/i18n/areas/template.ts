/**
 * Wording only the MNI template shows: what an average leaves out, its averaged tracts, and its
 * own space placed without registration. Loaded with that brain alone (`loadTemplateCopy`), off CDMD's
 * first visit.
 */
export const en = {
  sphereCountScope: 'This count excludes streamlines of the corpus callosum.',
  sphereTracts: {
    lesion:
      'These reconstructed streamlines come from the HCP1065 population atlas. A crossing does not establish how many axons pass through the lesion or whether they are disconnected. Almost no corticospinal streamline reaches the face area.',
    coordinate:
      'These reconstructed streamlines come from the HCP1065 population atlas. A nearby streamline does not establish a connection to the coordinate or give an axon count.',
  },
  /** The positions a person's copy gives in surface RAS. */
  cuts: {
    axes: {
      off: 'Position (mm)',
      sagittal: 'MNI x (mm): − left / + right',
      coronal: 'MNI y (mm): − posterior / + anterior',
      axial: 'MNI z (mm): − inferior / + superior',
      oblique: 'Normal offset from the MNI origin (mm)',
    },
    exactPositionAria: 'Exact cut position in MNI millimetres',
    unit: 'MNI mm',
    frame: 'MNI152NLin2009cAsym coordinates',
    at: (position: string) => `${position} MNI`,
  },
  mprSpace: 'MNI',
  mprNote: '1\u202fmm averaged-template grid at the drawn size · MNI152NLin2009cAsym coordinates.',
  centroid: 'Centroid (MNI)',
  centre: (point: string) => `Centre ${point} MNI`,
  radius: (size: string) => `${size} radius at the drawn size`,
  drawn: (scale: string) => `Drawn at ${scale} of its size`,
  lengths: 'Lengths are at the drawn size, 0.9 of the template’s own.',
  area: 'At the drawn size, 0.81 of the template’s own area.',
  volume: 'At the drawn size, 0.73 of the template’s own volume.',
  sphere: 'Radius and volume are at the drawn size, 0.9 and 0.73 of the template’s own.',
  landed: (point: string) => `Lands at ${point} in MNI152NLin2009cAsym`,
  provenance: (scale: string) =>
    `An average of 152 young adults’ MRI, scaled by ${scale} to the mean brain size of the CDMD adults. Averaging smooths its folds and blurs its scan, and it has no spinal cord. Its cerebellar lobules are CerebNet’s segmentation of the averaged scan, which no longer shows the fissures of the hemispheres. Its tracts are an averaged atlas’s (HCP1065), not tracked in it. Coordinates and maps in its own space are placed on it directly, with no registration; those in SPM12’s space through a registration. Cut positions and coordinates are in its own millimetres; areas, volumes, lengths and the scale bar are at the drawn size.`,
  coordinateCaveat:
    'A location on an average brain: not anyone’s own peak, nor what a brain does there. The sphere’s 5\u202fmm radius is at the drawn size, 5.6\u202fmm in the template’s own.',
  deficitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'profile maps' : 'profiles map'} structures this template does not have, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  circuitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'circuit needs' : 'circuits need'} structures this template does not have, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Streamlines: ${bundle}, on ${dataset} only; this template has none.`,
  tractMissesLandmarks: (bundle: string, dataset: string) =>
    `Streamlines: ${bundle}, on ${dataset} only; this template’s averaged bundle does not join these landmarks.`,
  anatomy: {
    scope: 'An average of 152 adults’ brains and the atlases drawn on it.',
    shows:
      'Five cortical atlases, Destrieux, Desikan-Killiany, HCP-MMP1.0, Julich-Brain 3.1 and Schaefer 2018, drawn on the template’s pial surface and on cut faces, with a teaching set, FreeSurfer’s aseg and NextBrain inside. Its tracts are an averaged atlas’s, and it has no spinal cord.',
    source:
      'The ICBM 152 2009c nonlinear asymmetric template (MNI152NLin2009cAsym), an average of 152 young adults’ MRI, reconstructed with FreeSurfer 8.2 at 0.9 of its size, the mean brain size of the CDMD adults. Destrieux and Desikan-Killiany are its own annotations; HCP-MMP, Julich-Brain and Schaefer are carried from fsaverage through registered spheres.',
    caution:
      'An average, not a person: averaging smooths the folds and blurs small structures, so nobody’s anatomy looks like this. Its cerebellar lobules are drawn where CerebNet places them on the averaged scan, which no longer shows the fissures of the hemispheres. Every segmentation is a model estimate, and clinical accuracy has not been validated.',
  },
  tracts: {
    scope: 'White matter from an atlas averaged over other people.',
    shows:
      '23 white-matter bundles of a population-averaged atlas, placed on the template by its scale alone, with no registration: the atlas and the template share one space. Colour is local orientation: red left–right, green front–back, blue up–down.',
    source:
      'The HCP1065 population-averaged tractography atlas (Yeh 2022; CC BY-SA 4.0), from diffusion scans of Human Connectome Project young adults. Its author describes it as an update of the HCP842 atlas, built from 842 people (Yeh et al. 2018). Every fourth streamline is kept, and each is trimmed back into the brain at its ends. The superior longitudinal fasciculus comes in its three parts and the corpus callosum whole.',
    caution:
      'An average over many people, not tracked in any one brain: nobody’s pathways run exactly here, and an average hides how much they vary. Streamline counts are the atlas’s own density, not axon counts or connection strength. Almost no corticospinal streamline reaches the face area. The cingulum includes its parahippocampal parts, which are nearly absent from the MGH CDMD bundle. No FA map and no tract profile is published for the template.',
  },
  coordinate: {
    source:
      'This brain is MNI152NLin2009cAsym itself, so a coordinate in it is placed by scaling it by 0.9, with no registration; an unstated “MNI” is read as MNI152NLin2009cAsym. SPM12’s space is carried onto it through a registration (SynthMorph); no other template is offered. Talairach is not accepted.',
    caution:
      'The landing is a location on an average brain, not anyone’s peak and not what a brain does there.',
  },
  overlay: {
    source:
      'Your file, read in the browser; it never leaves your computer. A map in MNI152NLin2009cAsym is drawn on this template directly, scaled by 0.9, with no registration; a map in SPM12’s space is carried through a registration.',
    caution:
      'MNI152NLin2009cAsym or SPM12 only: a map in another template, native space or Talairach lands in the wrong place, and no NIfTI header states which MNI template a map is in. A link carries a NeuroVault image, not your own file.',
  },
};

export const fr: typeof en = {
  sphereCountScope: 'Ce comptage exclut les trajectoires du corps calleux.',
  sphereTracts: {
    lesion:
      'Ces trajectoires reconstruites proviennent de l’atlas de population HCP1065. Une traversée de la lésion ne permet ni de compter les axones ni de mesurer une déconnexion. Presque aucune trajectoire corticospinale n’atteint l’aire du visage.',
    coordinate:
      'Ces trajectoires reconstruites proviennent de l’atlas de population HCP1065. Un passage à proximité de la coordonnée ne permet ni de compter les axones ni d’établir une connexion.',
  },
  cuts: {
    axes: {
      off: 'Position (mm)',
      sagittal: 'x MNI (mm)\u202f: − gauche / + droite',
      coronal: 'y MNI (mm)\u202f: − postérieur / + antérieur',
      axial: 'z MNI (mm)\u202f: − inférieur / + supérieur',
      oblique: 'Décalage normal depuis l’origine MNI (mm)',
    },
    exactPositionAria: 'Position exacte de coupe en millimètres MNI',
    unit: 'mm MNI',
    frame: 'coordonnées MNI152NLin2009cAsym',
    at: (position: string) => `${position}, MNI`,
  },
  mprSpace: 'MNI',
  mprNote:
    'Grille de 1\u202fmm d’un gabarit moyenné, à la taille dessinée · coordonnées MNI152NLin2009cAsym.',
  centroid: 'Centroïde (MNI)',
  centre: (point: string) => `Centre ${point}, MNI`,
  radius: (size: string) => `rayon de ${size} à la taille dessinée`,
  drawn: (scale: string) => `Dessiné à ${scale} de sa taille`,
  lengths: 'Les longueurs sont à la taille dessinée, soit 0,9 de celles du gabarit.',
  area: 'À la taille dessinée, soit 0,81 de l’aire du gabarit.',
  volume: 'À la taille dessinée, soit 0,73 du volume du gabarit.',
  sphere: 'Le rayon et le volume sont à la taille dessinée, soit 0,9 et 0,73 de ceux du gabarit.',
  landed: (point: string) => `Placée en ${point} dans MNI152NLin2009cAsym`,
  provenance: (scale: string) =>
    `La moyenne des IRM de 152 jeunes adultes, réduite d’un facteur ${scale} à la taille moyenne du cerveau des adultes de CDMD. La moyenne lisse ses plis et brouille son IRM, et il n’a pas de moelle épinière. Ses lobules cérébelleux sont la segmentation par CerebNet de l’IRM moyenne, qui ne montre plus les fissures des hémisphères. Ses faisceaux sont ceux d’un atlas moyen (HCP1065), et n’y ont pas été suivis. Les coordonnées et les cartes dans son propre espace y sont placées directement, sans recalage ; celles de l’espace de SPM12, par un recalage. Les positions de coupe et les coordonnées sont dans ses propres millimètres\u202f; les aires, les volumes, les longueurs et la barre d’échelle sont à la taille dessinée.`,
  coordinateCaveat:
    'Un emplacement sur un cerveau moyen : ni le pic propre de quelqu’un, ni ce qu’un cerveau fait à cet endroit. Le rayon de 5\u202fmm de la sphère est à la taille dessinée, 5,6\u202fmm à celle du gabarit.',
  deficitsElsewhere: (count: number) =>
    `${count} ${count > 1 ? 'autres profils cartographient' : 'autre profil cartographie'} des structures que ce gabarit n’a pas, et ${count > 1 ? 'ne sont' : 'n’est'} que sur CDMD sub_013.`,
  circuitsElsewhere: (count: number) =>
    `${count} ${count > 1 ? 'autres parcours demandent' : 'autre parcours demande'} des structures que ce gabarit n’a pas, et ${count > 1 ? 'ne sont' : 'n’est'} que sur CDMD sub_013.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Trajectoires\u202f: ${bundle}, sur ${dataset} seulement\u202f; ce gabarit n’en a pas.`,
  tractMissesLandmarks: (bundle: string, dataset: string) =>
    `Trajectoires\u202f: ${bundle}, sur ${dataset} seulement\u202f; le faisceau moyen de ce gabarit ne relie pas ces repères.`,
  anatomy: {
    scope: 'La moyenne des cerveaux de 152 adultes et les atlas tracés dessus.',
    shows:
      'Cinq atlas corticaux, Destrieux, Desikan-Killiany, HCP-MMP1.0, Julich-Brain 3.1 et Schaefer 2018, tracés sur la surface piale du gabarit et sur les faces de coupe, avec à l’intérieur un ensemble pédagogique, l’aseg de FreeSurfer et NextBrain. Ses faisceaux sont ceux d’un atlas moyen, et il n’a pas de moelle épinière.',
    source:
      'Le gabarit ICBM 152 2009c non linéaire asymétrique (MNI152NLin2009cAsym), moyenne des IRM de 152 jeunes adultes, reconstruit avec FreeSurfer 8.2 à 0,9 de sa taille, la taille moyenne du cerveau des adultes de CDMD. Destrieux et Desikan-Killiany sont ses propres annotations ; HCP-MMP, Julich-Brain et Schaefer sont reportés depuis fsaverage par des sphères recalées.',
    caution:
      'Une moyenne, pas une personne : la moyenne lisse les plis et brouille les petites structures, si bien que l’anatomie de personne ne ressemble à ceci. Ses lobules cérébelleux sont tracés là où CerebNet les place sur l’IRM moyenne, qui ne montre plus les fissures des hémisphères. Chaque segmentation est une estimation de modèle, et l’exactitude clinique n’a pas été validée.',
  },
  tracts: {
    scope: 'La substance blanche d’un atlas moyenné sur d’autres personnes.',
    shows:
      '23 faisceaux de substance blanche d’un atlas moyen de population, placés sur le gabarit par sa seule mise à l’échelle, sans recalage\u202f: l’atlas et le gabarit partagent un même espace. La couleur suit l’orientation locale\u202f: rouge gauche–droite, vert avant–arrière, bleu haut–bas.',
    source:
      'L’atlas de tractographie moyen de population HCP1065 (Yeh 2022\u202f; CC BY-SA 4.0), issu d’IRM de diffusion de jeunes adultes du Human Connectome Project. Son auteur le décrit comme une mise à jour de l’atlas HCP842, construit à partir de 842 personnes (Yeh et al. 2018). Une trajectoire sur quatre est conservée, et chacune est raccourcie à ses extrémités pour rester dans le cerveau. Le faisceau longitudinal supérieur y est en trois parties et le corps calleux entier.',
    caution:
      'Une moyenne de nombreuses personnes, qui n’a été suivie dans aucun cerveau\u202f: les voies de personne ne passent exactement ici, et une moyenne cache leur variabilité. Le nombre de trajectoires est la densité propre de l’atlas, et non un nombre d’axones ni la force d’une connexion. Presque aucune trajectoire corticospinale n’atteint l’aire du visage. Le cingulum comprend ses parties parahippocampiques, presque absentes du faisceau MGH CDMD. Ni carte de FA ni profil de faisceau ne sont publiés pour le gabarit.',
  },
  coordinate: {
    source:
      'Ce cerveau est MNI152NLin2009cAsym lui-même : une coordonnée de cet espace y est placée en la multipliant par 0,9, sans recalage ; un « MNI » sans précision est lu comme MNI152NLin2009cAsym. L’espace de SPM12 y est reporté par un recalage (SynthMorph) ; aucun autre gabarit n’est proposé. Talairach n’est pas accepté.',
    caution:
      'Le point d’arrivée est un emplacement sur un cerveau moyen, et non le pic de quelqu’un ni ce qu’un cerveau fait à cet endroit.',
  },
  overlay: {
    source:
      'Votre fichier, lu dans le navigateur ; il ne quitte jamais votre ordinateur. Une carte en MNI152NLin2009cAsym est tracée directement sur ce gabarit, multipliée par 0,9, sans recalage ; une carte dans l’espace de SPM12 y est reportée par un recalage.',
    caution:
      'MNI152NLin2009cAsym ou SPM12 seulement : une carte dans un autre gabarit, en espace natif ou Talairach tombe au mauvais endroit, et aucun en-tête NIfTI n’indique dans quel gabarit MNI se trouve une carte. Un lien conserve une image de NeuroVault, pas votre fichier.',
  },
};
