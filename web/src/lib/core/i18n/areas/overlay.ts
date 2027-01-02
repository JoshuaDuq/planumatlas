import { grouped } from '../../format.ts';

export const en = {
  failed: (name: string) => `${name} could not be shown:`,
  waiting: (name: string) => `${name} is loaded but not drawn. Give it a threshold in Overlay.`,
  shape: (dims: string, voxel: string) => `${dims} voxels of ${voxel}`,
  range: (low: string, high: string) => `values ${low} to ${high}`,
  mask: 'a mask of 0 and 1',
  series: (count: string, every: string | null) =>
    every ? `${count} volumes, one every ${every}` : `${count} volumes`,
  volume: 'Volume',
  volumeOf: (place: string, count: string, time: string | null) =>
    `${place} of ${count}${time ? ` · ${time}` : ''}`,
  keyVolume: (title: string, at: string) => `${title} · ${at}`,
  captionVolume: (place: string, count: string, time: string | null) =>
    `volume ${place} of ${count}${time ? ` at ${time}` : ''}`,
  course: 'Map over time',
  courseIntro: (title: string) =>
    `The mean of the non-zero points of ${title} in this region at each volume, before the threshold. Choose a point to draw that volume.`,
  courseCounts: (valued: string, total: string) =>
    `The mean is over the ${valued} of the region’s ${total} whole millimetres where this volume has a value.`,
  courseLoading: 'Reading the region’s volumes…',
  courseFailed: 'The region’s course could not be read.',
  courseNone: 'This region has no solid on the stage to read the map in.',
  courseEmpty: 'The map has no value in this region.',
  courseLabel: (title: string, region: string) => `${title} in ${region} over time`,
  courseValue: (at: string, value: string) => `${at}: ${value}`,
  courseNoValue: 'no value',
  courseTime: 'Time',
  courseValues: 'Values',
  courseMean: (statistic: string | null) => `Mean ${statistic ?? 'value'}`,
  courseValued: 'Millimetres with a value',
  statistic: 'Statistic',
  captionOver: (title: string) => `drawn over ${title}`,
  captionMinVoxels: (count: string) => `clusters of ${count} voxels or more`,
  byViewer: 'NeuroVault’s display range, not a significance threshold.',
  captionByViewer: 'NeuroVault’s display range, not a significance threshold',
  reachNone: 'The map has no value on the cerebral cortex shown.',
  reachBelow: (largest: string) =>
    `No value on the cerebral cortex shown reaches this range. The largest there is ${largest} in magnitude.`,
  reachClusters: (count: string) =>
    `No cluster of ${count} voxels or more in this range reaches the cerebral cortex shown.`,
  surface: 'Cortex surface',
  surfaces: { pial: 'Pial', mid: 'Mid-thickness', white: 'White' },
  keyRange: (statistic: string | null, from: string, to: string) =>
    `${statistic ? `${statistic} ` : ''}${from} to ${to}`,
  captionTemplate: (label: string) => `from ${label}`,
  captionUnstated: (label: string) => `from MNI, template not stated, read as ${label}`,
  captionScale: (statistic: string | null, threshold: string, max: string) =>
    `|${statistic ?? 'value'}| > ${threshold}, colours to ${max}`,
  captionOpacity: (share: string) => `opacity ${share}`,
  readout: (title: string, statistic: string | null, value: string) =>
    `${title}: ${statistic ? `${statistic} = ` : ''}${value}`,
  unexpected: 'Something unexpected stopped it; the details are in the browser’s console.',
  // Why a file cannot be read or placed, by MapFileError code (core/user-map/map-file-error.ts).
  reasons: {
    header: 'This file ends inside its NIfTI header.',
    pair: 'This is the header of a .hdr/.img pair; save the map as a single .nii file.',
    magic: 'This file is not NIfTI-1: its header has no NIfTI magic.',
    nifti2: 'This is a NIfTI-2 file; save it as NIfTI-1 to open it here.',
    notNifti: 'This file is not a NIfTI image.',
    surface:
      'This file holds values on the cortical surface (CIFTI, GIFTI or FreeSurfer), and Overlay reads volumes. If the analysis also saved this map as a volume, open that NIfTI file.',
    mgz: 'This is a FreeSurfer volume (MGH or MGZ). Convert it to NIfTI with mri_convert to open it here.',
    gzip: 'This .gz file could not be decompressed. It may be truncated, damaged or compressed in several parts, as by bgzip. In the last case, decompress it and open it again.',
    fileSize: (size: number, limit: number) =>
      `This file is ${grouped(size)} bytes, over the limit of ${grouped(limit)}.`,
    declared: (size: number, limit: number) =>
      `This file’s header describes ${grouped(size)} bytes, over the limit of ${grouped(limit)}.`,
    inflated: (size: number) =>
      `Decompressed, this file runs past the ${grouped(size)} bytes its header describes.`,
    rank: (rank: number) =>
      `This file is neither a 3-D volume nor a series of them: it has ${rank} ${rank === 1 ? 'dimension' : 'dimensions'}.`,
    emptyAxis: (dims: string) => `This file’s dimensions ${dims} include an empty axis.`,
    dimensions: (dims: string) =>
      `This file’s dimensions are ${dims}; only a series of volumes along the fourth can be shown.`,
    tooManyVolumes: (volumes: number, limit: number) =>
      `This file holds ${grouped(volumes)} volumes; up to ${grouped(limit)} of its size can be shown. Save fewer as their own file.`,
    tooLarge: (dims: string, limit: number) =>
      `This volume is ${dims} voxels, over the limit of ${grouped(limit)}.`,
    storedType: (name: string, code: number) =>
      `This file stores ${name} values (data type ${code}); save the map as float32.`,
    unknownType: (code: number) => `This file’s data type code ${code} is not a NIfTI-1 type.`,
    offset: (offset: number) =>
      `This file’s data offset (vox_offset ${offset}) lies inside its header.`,
    truncated: (needed: number, size: number) =>
      `This file is truncated: its data needs ${grouped(needed)} bytes but the file has ${grouped(size)}.`,
    intercept: (intercept: number) => `This file’s scaling intercept (scl_inter) is ${intercept}.`,
    overflow: (value: number) => `This file holds the value ${value}, beyond the float32 range.`,
    inexact: (value: string) =>
      `This file holds the 64-bit integer ${value.replace('-', '−')}, which is too large to be read exactly.`,
    spatialUnits:
      'This grid uses unsupported spatial units. Convert the image geometry to millimetres.',
    orientation:
      'This file states no orientation (sform and qform codes are 0), so it cannot be placed.',
    affineFinite: 'This file’s affine has a non-finite entry.',
    singular: 'This file’s affine is singular: its voxel axes do not span 3-D space.',
    quaternion: 'This file’s qform quaternion is not a rotation (b² + c² + d² > 1).',
    slice: 'This map is a single slice along one axis; it needs three dimensions.',
    noFinite: 'This map holds no finite values.',
    inversion: (points: number) =>
      `The registration to this template cannot be inverted at ${grouped(points)} ${points === 1 ? 'point' : 'points'}, so a map in it cannot be placed on this brain.`,
    zeros: 'This map holds only zeros.',
    outside: 'This map does not reach the brain; check the template it is in.',
    secondSeries:
      'The other map is already a series of volumes, and only one map can be; remove it to step through this one.',
    noImage:
      'NeuroVault gave no image for this number. Check that it exists and is public, and check the connection.',
    otherTemplate: (template: string) =>
      `NeuroVault gives its template as ${template}, not a human MNI one.`,
    notMni: 'NeuroVault finds that this image does not line up with its MNI template.',
    labels: 'This image is a parcellation: its values are label numbers, not measurements.',
    pValues:
      'This is a map of p values, where the smallest are the strongest; a threshold here would draw the weakest.',
    noVolume: 'NeuroVault holds no volume for this image.',
    noFile: 'NeuroVault did not provide this image’s file, which may be missing there.',
  },
};

export const fr: typeof en = {
  failed: (name: string) => `${name} n’a pas pu être affiché :`,
  waiting: (name: string) =>
    `${name} est chargé, mais pas affiché. Donnez-lui un seuil dans Superposition.`,
  shape: (dims: string, voxel: string) => `${dims} voxels de ${voxel}`,
  range: (low: string, high: string) => `valeurs de ${low} à ${high}`,
  mask: 'un masque de 0 et de 1',
  series: (count: string, every: string | null) =>
    every ? `${count} volumes, un toutes les ${every}` : `${count} volumes`,
  volume: 'Volume',
  volumeOf: (place: string, count: string, time: string | null) =>
    `${place} sur ${count}${time ? ` · ${time}` : ''}`,
  keyVolume: (title: string, at: string) => `${title} · ${at}`,
  captionVolume: (place: string, count: string, time: string | null) =>
    `volume ${place} sur ${count}${time ? ` à ${time}` : ''}`,
  course: 'Carte dans le temps',
  courseIntro: (title: string) =>
    `La moyenne des points non nuls de ${title} dans cette région à chaque volume, avant le seuil. Choisissez un point pour afficher ce volume.`,
  courseCounts: (valued: string, total: string) =>
    `La moyenne porte sur les ${valued} des ${total} millimètres entiers de la région où ce volume a une valeur.`,
  courseLoading: 'Lecture des volumes de la région…',
  courseFailed: 'Le décours de la région n’a pas pu être lu.',
  courseNone: 'Cette région n’a pas de solide sur la scène où lire la carte.',
  courseEmpty: 'La carte n’a aucune valeur dans cette région.',
  courseLabel: (title: string, region: string) => `${title} dans ${region} au fil du temps`,
  courseValue: (at: string, value: string) => `${at} : ${value}`,
  courseNoValue: 'aucune valeur',
  courseTime: 'Temps',
  courseValues: 'Valeurs',
  courseMean: (statistic: string | null) =>
    `${statistic ?? 'Valeur'} moyen${statistic ? '' : 'ne'}`,
  courseValued: 'Millimètres avec une valeur',
  statistic: 'Statistique',
  captionOver: (title: string) => `affichée par-dessus ${title}`,
  captionMinVoxels: (count: string) => `amas de ${count} voxels ou plus`,
  byViewer: 'Plage d’affichage de NeuroVault, et non un seuil de significativité.',
  captionByViewer: 'plage d’affichage de NeuroVault, et non un seuil de significativité',
  reachNone: 'La carte n’a aucune valeur sur le cortex cérébral affiché.',
  reachBelow: (largest: string) =>
    `Aucune valeur sur le cortex cérébral affiché n’atteint cette plage. La plus grande y est de ${largest} en valeur absolue.`,
  reachClusters: (count: string) =>
    `Aucun amas de ${count} voxels ou plus dans cette plage n’atteint le cortex cérébral affiché.`,
  surface: 'Surface du cortex',
  surfaces: { pial: 'Piale', mid: 'Mi-épaisseur', white: 'Blanche' },
  keyRange: (statistic: string | null, from: string, to: string) =>
    `${statistic ? `${statistic} ` : ''}de ${from} à ${to}`,
  captionTemplate: (label: string) => `depuis ${label}`,
  captionUnstated: (label: string) => `depuis MNI, gabarit non précisé, lu comme ${label}`,
  captionScale: (statistic: string | null, threshold: string, max: string) =>
    `|${statistic ?? 'valeur'}| > ${threshold}, couleurs jusqu’à ${max}`,
  captionOpacity: (share: string) => `opacité ${share}`,
  readout: (title: string, statistic: string | null, value: string) =>
    `${title} : ${statistic ? `${statistic} = ` : ''}${value}`,
  unexpected:
    'Une erreur inattendue l’en a empêché ; le détail figure dans la console du navigateur.',
  reasons: {
    header: 'Ce fichier s’arrête au milieu de son en-tête NIfTI.',
    pair: 'Ceci est l’en-tête d’une paire .hdr/.img ; enregistrez la carte en un seul fichier .nii.',
    magic: 'Ce fichier n’est pas au format NIfTI-1 : son en-tête ne porte pas la signature NIfTI.',
    nifti2: 'Ceci est un fichier NIfTI-2 ; enregistrez-le au format NIfTI-1 pour l’ouvrir ici.',
    notNifti: 'Ce fichier n’est pas une image NIfTI.',
    surface:
      'Ce fichier contient des valeurs sur la surface du cortex (CIFTI, GIFTI ou FreeSurfer), et Superposition lit des volumes. Si l’analyse a aussi enregistré cette carte sous forme de volume, ouvrez ce fichier NIfTI.',
    mgz: 'Ceci est un volume FreeSurfer (MGH ou MGZ). Convertissez-le en NIfTI avec mri_convert pour l’ouvrir ici.',
    gzip: 'Ce fichier .gz n’a pas pu être décompressé. Il est peut-être tronqué, endommagé ou compressé en plusieurs parties, comme par bgzip. Dans ce dernier cas, décompressez-le et ouvrez-le de nouveau.',
    fileSize: (size: number, limit: number) =>
      `Ce fichier fait ${grouped(size)} octets, au-delà de la limite de ${grouped(limit)}.`,
    declared: (size: number, limit: number) =>
      `L’en-tête de ce fichier décrit ${grouped(size)} octets, au-delà de la limite de ${grouped(limit)}.`,
    inflated: (size: number) =>
      `Décompressé, ce fichier dépasse les ${grouped(size)} octets que décrit son en-tête.`,
    rank: (rank: number) =>
      `Ce fichier n’est ni un volume 3D ni une série de volumes : il a ${rank} ${rank < 2 ? 'dimension' : 'dimensions'}.`,
    emptyAxis: (dims: string) => `Les dimensions ${dims} de ce fichier comprennent un axe vide.`,
    dimensions: (dims: string) =>
      `Les dimensions de ce fichier sont ${dims} ; seule une série de volumes selon la quatrième peut être affichée.`,
    tooManyVolumes: (volumes: number, limit: number) =>
      `Ce fichier contient ${grouped(volumes)} volumes ; jusqu’à ${grouped(limit)} de cette taille peuvent être affichés. Enregistrez-en moins dans leur propre fichier.`,
    tooLarge: (dims: string, limit: number) =>
      `Ce volume compte ${dims} voxels, au-delà de la limite de ${grouped(limit)}.`,
    storedType: (name: string, code: number) =>
      `Ce fichier stocke des valeurs ${name} (type de données ${code}) ; enregistrez la carte en float32.`,
    unknownType: (code: number) =>
      `Le code de type de données ${code} de ce fichier n’est pas un type NIfTI-1.`,
    offset: (offset: number) =>
      `Le décalage des données de ce fichier (vox_offset ${offset}) tombe dans son en-tête.`,
    truncated: (needed: number, size: number) =>
      `Ce fichier est tronqué : ses données demandent ${grouped(needed)} octets, mais le fichier en compte ${grouped(size)}.`,
    intercept: (intercept: number) =>
      `L’ordonnée à l’origine de la mise à l’échelle (scl_inter) de ce fichier vaut ${intercept}.`,
    overflow: (value: number) =>
      `Ce fichier contient la valeur ${value}, hors de la plage des float32.`,
    inexact: (value: string) =>
      `Ce fichier contient l’entier de 64 bits ${value.replace('-', '−')}, trop grand pour être lu exactement.`,
    spatialUnits:
      'Les unités spatiales de cette grille ne sont pas prises en charge. Convertissez la géométrie de l’image en millimètres.',
    orientation:
      'Ce fichier n’indique aucune orientation (codes sform et qform à 0) : il ne peut pas être placé.',
    affineFinite: 'La matrice affine de ce fichier contient une valeur non finie.',
    singular:
      'La matrice affine de ce fichier est singulière : ses axes de voxels n’engendrent pas l’espace 3D.',
    quaternion: 'Le quaternion qform de ce fichier n’est pas une rotation (b² + c² + d² > 1).',
    slice: 'Cette carte n’est qu’une seule coupe selon un axe ; il lui faut trois dimensions.',
    noFinite: 'Cette carte ne contient aucune valeur finie.',
    inversion: (points: number) =>
      `Le recalage vers ce gabarit ne peut pas être inversé en ${grouped(points)} ${points < 2 ? 'point' : 'points'}\u202f; une carte dans ce gabarit ne peut pas être placée sur ce cerveau.`,
    zeros: 'Cette carte ne contient que des zéros.',
    outside: 'Cette carte n’atteint pas le cerveau ; vérifiez le gabarit dans lequel elle est.',
    secondSeries:
      'L’autre carte est déjà une série de volumes, et une seule carte peut l’être ; retirez-la pour parcourir celle-ci.',
    noImage:
      'NeuroVault n’a donné aucune image pour ce numéro. Vérifiez qu’elle existe et qu’elle est publique, et vérifiez la connexion.',
    otherTemplate: (template: string) =>
      `Selon NeuroVault, son gabarit est ${template}, et non un gabarit MNI humain.`,
    notMni: 'Selon NeuroVault, cette image n’est pas alignée sur son gabarit MNI.',
    labels:
      'Cette image est une parcellisation\u202f: ses valeurs sont des numéros de parcelles, pas des mesures.',
    pValues:
      'C’est une carte de valeurs p, où les plus petites sont les plus fortes\u202f; un seuil afficherait ici les plus faibles.',
    noVolume: 'NeuroVault ne contient aucun volume pour cette image.',
    noFile: 'NeuroVault n’a pas fourni le fichier de cette image, qui en est peut-être absent.',
  },
};
