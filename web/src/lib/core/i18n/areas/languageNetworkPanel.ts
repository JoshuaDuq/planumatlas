// The language network panel's wording, fetched with the panel; its name is in `languageNetwork`.
import { percent } from '../../format.ts';

export const en = {
  intro: (people: number) =>
    `The share of ${people.toLocaleString('en')} people whose language areas include each point of the cortex. Each person read or heard sentences. The atlas defines their language areas as the 10% of surface vertices with the highest t-values for sentences versus a control, pooling both hemispheres.`,
  key: 'Share of people',
  range: (floor: number, top: number) => `${percent(floor)} to ${percent(top)} or more`,
  under: (floor: number) => `Under ${percent(floor)}`,
  table: 'Cortex the network covers',
  shareColumn: 'Share of people',
  side: (side: 'left' | 'right'): string =>
    side === 'left' ? 'Left hemisphere' : 'Right hemisphere',
  atLeast: (floor: number) => `${percent(floor)} or more`,
  percent: (fraction: number) => percent(fraction),
  left: (share: number) =>
    `The left hemisphere holds ${percent(share)} of the overlap summed over the cortex.`,
  maximum: (left: number, right: number) =>
    `The highest share is ${percent(left)} on the left and ${percent(right)} on the right.`,
  limits: 'What the map leaves out',
  // On a reader's scan with an outlined lesion.
  lesion: 'The cortex the lesion takes: the figures cover the rest of each hemisphere.',
  group: (people: number) =>
    `A group overlap of ${people.toLocaleString('en')} other people, carried onto this brain through its folding: not this brain’s own language areas.`,
  comprehension:
    'The contrast picks out high-level comprehension and production of language. Hearing speech sounds and moving the mouth to speak lie largely outside it.',
  individual:
    'Language areas vary from person to person. The atlas’s authors advise an individual localiser wherever one can be run.',
  sources: 'Sources',
  dataset: 'LanA atlas, surface version (figshare)',
  paper: 'Lipkin et al. 2022, the LanA atlas',
};

export const fr: typeof en = {
  intro: (people) =>
    `La part de ${people.toLocaleString('fr')} personnes dont les aires du langage comprennent chaque point du cortex. Chaque personne a lu ou entendu des phrases. Pour définir ses aires du langage, l’atlas retient les 10 % des sommets du maillage cortical dont la statistique t est la plus élevée pour le contraste entre phrases et condition témoin, les deux hémisphères confondus.`,
  key: 'Part des personnes',
  range: (floor, top) => `De ${percent(floor, 'fr')} à ${percent(top, 'fr')} ou plus`,
  under: (floor) => `Moins de ${percent(floor, 'fr')}`,
  table: 'Cortex couvert par le réseau',
  shareColumn: 'Part des personnes',
  side: (side) => (side === 'left' ? 'Hémisphère gauche' : 'Hémisphère droit'),
  atLeast: (floor) => `${percent(floor, 'fr')} ou plus`,
  percent: (fraction) => percent(fraction, 'fr'),
  left: (share) =>
    `L’hémisphère gauche porte ${percent(share, 'fr')} du chevauchement additionné sur le cortex.`,
  maximum: (left, right) =>
    `La part la plus élevée est de ${percent(left, 'fr')} à gauche et de ${percent(right, 'fr')} à droite.`,
  limits: 'Ce que la carte laisse de côté',
  lesion:
    'Le cortex occupé par la lésion\u202f: les chiffres portent sur le reste de chaque hémisphère.',
  group: (people) =>
    `Un chevauchement de groupe de ${people.toLocaleString('fr')} autres personnes, porté sur ce cerveau par ses plissements : ce ne sont pas les aires du langage de ce cerveau.`,
  comprehension:
    'Le contraste fait ressortir la compréhension et la production du langage de haut niveau. Entendre les sons de la parole et bouger la bouche pour parler en sortent en grande partie.',
  individual:
    'Les aires du langage varient d’une personne à l’autre. Les auteurs de l’atlas conseillent un localisateur individuel partout où l’on peut en faire passer un.',
  sources: 'Sources',
  dataset: 'Atlas LanA, version de surface (figshare)',
  paper: 'Lipkin et al. 2022, l’atlas LanA',
};
