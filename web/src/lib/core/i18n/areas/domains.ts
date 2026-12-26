import type { KeyGround } from '../../../types/index.ts';

const EN_AREAS: Record<KeyGround, string> = {
  tissue: 'tissue-coloured areas',
  scan: 'areas where the scan shows',
  grey: 'grey areas',
};
const FR_AREAS: Record<KeyGround, string> = {
  tissue: 'les aires couleur tissu',
  scan: 'les aires où l’IRM reste visible',
  grey: 'les aires grises',
};
/** A phrase opening a sentence. */
const cap = (phrase: string) => phrase[0]!.toUpperCase() + phrase.slice(1);

export const en = {
  // Numbers arrive formatted (format.ts `decimal`).
  term: (term: string) => `“${term}”`,
  none: (threshold: string) => `No function reaches z\u00a0${threshold} here.`,
  noteStructure: (source: string) =>
    `Mean meta-analytic consistency over this whole structure on SynthSeg’s segmentation of the MNI152 template for each term, from ${source}. Weaker evidence than a cortical area: the 6\u202fmm kernel is large beside a nucleus, and studies report fewer coordinates here. Not what this brain does, and not what damage here would impair.`,
  noteUnit:
    'This teaching-set unit takes the score of the FreeSurfer structure most of it lies in on this brain.',
  note: (source: string) =>
    `Mean meta-analytic consistency over this whole HCP-MMP area for each term, from ${source}. Its z tests whether studies using the term report activation here more often than on average over the brain, and grows with the number of studies as well as with the difference. Not specific to the term, not what this brain does, and not what damage here would impair.`,
  // A Julich-Brain or Schaefer area, averaged over its own fsaverage parcel.
  noteAtlas: (atlas: string, source: string) =>
    `Mean meta-analytic consistency over this whole ${atlas} area on fsaverage for each term, from ${source}. Its z tests whether studies using the term report activation here more often than on average over the brain, and grows with the number of studies as well as with the difference. Not specific to the term, not what this brain does, and not what damage here would impair.`,
  // A Destrieux or Desikan-Killiany region, by the HCP-MMP areas it holds. Numbers arrive formatted.
  noneShare: (floor: string) => `No function’s areas cover ${floor} of this region.`,
  noteShare: (atlas: string, source: string, threshold: string) =>
    `The share of this ${atlas} region lying in HCP-MMP areas whose mean meta-analytic consistency reaches z\u00a0${threshold} for each term, on fsaverage, and the mean z over that share, from ${source}; listed by share times z. z tests whether studies using the term report activation there more often than on average over the brain, and grows with the number of studies as well as with the difference. Not specific to the term, not what this brain does, and not what damage here would impair.`,
  noteSpread:
    'Each peak counts for 6\u202fmm around it, so a small region can take the values of its neighbours.',
  population: 'Clinical group',
  keyTitle: 'Neuropsychological functions',
  // Numbers arrive formatted (format.ts `decimal`); `to` is null for the open top band.
  band: (from: string, to: string | null) =>
    (to ? `${from} ≤ z < ${to}` : `z ≥ ${from}`).replaceAll(' ', '\u00a0'),
  // `ground` is what shows where nothing is painted.
  // `floor` is the threshold the paint starts at, formatted: the published 3, or the reader's.
  keyScale: (ground: KeyGround, floor: string, gaps = false) =>
    `Mean consistency z per area; darker is more consistent. ${cap(EN_AREAS[ground])} fall below ${floor}${gaps ? ' or have no score' : ''}.`,
  keyScaleTerm: (ground: KeyGround, floor: string, gaps = false) =>
    `Neurosynth term. Mean consistency z per area; darker is more consistent. ${cap(EN_AREAS[ground])} fall below ${floor}${gaps ? ' or have no score' : ''}.`,
  keyAll: (ground: KeyGround) =>
    `Colour shows which of 11 functions has the highest association z (its studies against all others), among those at z\u00a0≥\u00a03. ${cap(EN_AREAS[ground])} have none, or an association z below 1.96.`,
  keyCompare: (ground: KeyGround) =>
    `Areas each function reaches at z\u00a0≥\u00a03, and those both reach. ${cap(EN_AREAS[ground])} reach neither.`,
  keyShared: 'Both',
  // Against the reader's map: `floor` and `threshold` arrive formatted.
  keyMap: (scan: boolean) =>
    `Your map’s positive values over the function’s areas: where they overlap on this brain, not a statistical test. ${scan ? 'The scan shows where' : 'Grey cortex is where'} neither reaches.`,
  keyMapFunction: (name: string, floor: string) => `${name}, z\u00a0≥\u00a0${floor}`,
  keyMapAbove: (title: string, threshold: string) => `${title} above ${threshold}`,
  termOf: (name: string, term: string) => `${name}: “${term}”`,
  lesionCheck: (items: string[]) =>
    `Lesion check, as the share of each parcel in the function’s areas: ${items.join('; ')}.`,
  lesionItem: (deficit: string, references: string, parcels: string) =>
    `${deficit} (${references}): ${parcels}`,
  parcelCoverage: (parcel: string, share: string) => `${parcel} ${share}`,
  parcelOffSurface: (parcel: string) => `${parcel}, not measured`,
  noParcelsListed: 'no parcels listed for this finding',
  noLesionCheck: 'No lesion study in Planum’s deficit evidence checks this domain.',
};

export const fr: typeof en = {
  term: (term: string) => `« ${term} »`,
  none: (threshold: string) => `Aucune fonction n’atteint z\u00a0${threshold} ici.`,
  noteStructure: (source: string) =>
    `Constance méta-analytique moyenne sur toute la structure de la segmentation SynthSeg du gabarit MNI152 pour chaque terme, d’après ${source}. Données plus faibles que pour une aire corticale\u202f: le noyau de lissage de 6\u00a0mm est grand à côté d’un noyau, et les études y rapportent moins de coordonnées. Ni ce que fait ce cerveau, ni ce qu’une lésion ici altérerait.`,
  noteUnit:
    'Cette unité de l’ensemble pédagogique reçoit la valeur de la structure FreeSurfer qui en contient la plus grande partie dans ce cerveau.',
  note: (source: string) =>
    `Constance méta-analytique moyenne sur l’aire HCP-MMP entière pour chaque terme, d’après ${source}. Son z teste si les études qui emploient le terme rapportent une activation ici plus souvent qu’en moyenne dans le cerveau, et croît avec le nombre d’études comme avec l’écart. Elle n’est pas propre au terme et n’indique ni ce que fait ce cerveau, ni ce qu’une lésion ici altérerait.`,
  noteAtlas: (atlas: string, source: string) =>
    `Constance méta-analytique moyenne sur l’aire ${atlas} entière, sur fsaverage, pour chaque terme, d’après ${source}. Son z teste si les études qui emploient le terme rapportent une activation ici plus souvent qu’en moyenne dans le cerveau, et croît avec le nombre d’études comme avec l’écart. Elle n’est pas propre au terme et n’indique ni ce que fait ce cerveau, ni ce qu’une lésion ici altérerait.`,
  noneShare: (floor: string) => `Les aires d’aucune fonction ne couvrent ${floor} de cette région.`,
  noteShare: (atlas: string, source: string, threshold: string) =>
    `La part de cette région ${atlas} située dans les aires HCP-MMP dont la constance méta-analytique moyenne atteint z\u00a0${threshold} pour chaque terme, sur fsaverage, et le z moyen sur cette part, d’après ${source}\u202f; classées par part multipliée par z. Le z teste si les études qui emploient le terme y rapportent une activation plus souvent qu’en moyenne dans le cerveau, et croît avec le nombre d’études comme avec l’écart. Il n’est pas propre au terme et n’indique ni ce que fait ce cerveau, ni ce qu’une lésion ici altérerait.`,
  noteSpread:
    'Chaque pic compte pour les 6\u202fmm qui l’entourent\u202f: une petite région peut donc prendre les valeurs de ses voisines.',
  population: 'Groupe clinique',
  keyTitle: 'Fonctions neuropsychologiques',
  band: (from: string, to: string | null) =>
    (to ? `${from} ≤ z < ${to}` : `z ≥ ${from}`).replaceAll(' ', '\u00a0'),
  keyScale: (ground: KeyGround, floor: string, gaps = false) =>
    `Constance z moyenne par aire\u202f; plus foncé, plus constant. ${cap(FR_AREAS[ground])} sont sous ${floor}${gaps ? ' ou n’ont pas de score' : ''}.`,
  keyScaleTerm: (ground: KeyGround, floor: string, gaps = false) =>
    `Terme Neurosynth. Constance z moyenne par aire\u202f; plus foncé, plus constant. ${cap(FR_AREAS[ground])} sont sous ${floor}${gaps ? ' ou n’ont pas de score' : ''}.`,
  keyAll: (ground: KeyGround) =>
    `La couleur indique celle des 11 fonctions dont le z d’association (ses études face à toutes les autres) est le plus élevé, parmi celles à z\u00a0≥\u00a03. ${cap(FR_AREAS[ground])} n’en ont aucune, ou un z d’association inférieur à 1,96.`,
  keyCompare: (ground: KeyGround) =>
    `Les aires que chaque fonction atteint à z\u00a0≥\u00a03, et celles que les deux atteignent. ${cap(FR_AREAS[ground])} n’en atteignent aucune.`,
  keyShared: 'Les deux',
  keyMap: (scan: boolean) =>
    `Les valeurs positives de votre carte sur les aires de la fonction\u202f: là où elles se recouvrent sur ce cerveau, et non un test statistique. ${scan ? 'L’IRM reste visible là où' : 'Le cortex gris est là où'} aucune n’atteint.`,
  keyMapFunction: (name: string, floor: string) => `${name}, z\u00a0≥\u00a0${floor}`,
  keyMapAbove: (title: string, threshold: string) => `${title} au-dessus de ${threshold}`,
  termOf: (name: string, term: string) => `${name}\u202f: « ${term} »`,
  lesionCheck: (items: string[]) =>
    `Vérification lésionnelle, en part de chaque parcelle située dans les aires de la fonction\u202f: ${items.join('\u202f; ')}.`,
  lesionItem: (deficit: string, references: string, parcels: string) =>
    `${deficit} (${references})\u202f: ${parcels}`,
  parcelCoverage: (parcel: string, share: string) => `${parcel} ${share}`,
  // « part », not the parcel, takes the participle: a region's own name may be masculine (« gyrus »).
  parcelOffSurface: (parcel: string) => `${parcel}, part non mesurée`,
  noLesionCheck:
    'Aucune étude lésionnelle des données de déficits de Planum ne vérifie ce domaine.',
  noParcelsListed: 'aucune parcelle indiquée pour ce constat',
};
