import { withUnit } from '../../format.ts';

const stimulationTarget = ['−38', '+44', '+26'];

/** What the reader can open from the tour's list: the basics, or one subject in a few stops. */
export type GuideTopic = 'basics' | 'drawn' | 'inside' | 'findings' | 'adding';

/** One stop of the tour: what it points at and what it shows are the tour's (features/guide/tour.ts). */
export interface GuideStop {
  id:
    | 'welcome'
    | 'openRegion'
    | 'regionDetail'
    | 'masthead'
    | 'atlas'
    | 'colour'
    | 'subject'
    | 'internalAnatomy'
    | 'directions'
    | 'section'
    | 'linkedMri'
    | 'medial'
    | 'explode'
    | 'functions'
    | 'deficits'
    | 'circuits'
    | 'tracts'
    | 'lesion'
    | 'coordinate'
    | 'overlay'
    | 'topics';
  title: string;
  body: string;
  /** What the stop covers, in the line under its topic's name in the list. */
  label?: string;
}

export const en = {
  next: 'Next',
  previous: 'Back',
  done: 'Done',
  close: 'Close the tour',
  // The last button of the basics on a first visit: the tour hands the brain over.
  explore: 'Start exploring',
  progress: (stop: number, stops: number) => `${stop} of ${stops}`,
  // Above a card that waits for the reader to do what it says, and once they have.
  yourTurn: 'Try it',
  useArrows: 'Use arrow keys',
  didIt: 'Done',
  template: {
    welcome:
      'An average of MRI scans from 152 young adults, for learning and research. Drag to turn it. Scroll or pinch to zoom.',
    tracts:
      'Tracts shows white-matter bundles from the HCP1065 population atlas on this template. Colour shows the orientation of each streamline.',
  },
  // The Functions stop, titled with the function listed first for the region the tour follows.
  leadingFunction:
    'Functions maps where studies report activation more often than on average over the brain. This one is listed first for the region. Darker areas have a higher z.',
  // The list of topics: opened from the settings menu, and at the end of the basics or of a topic.
  topicsTitle: 'How to use Planum',
  allTopics: 'All topics',
  topicSeen: 'Seen',
  topicsKept: 'This list stays in the ⋯ menu, under How to use Planum.',
  topics: {
    basics: 'The basics',
    drawn: 'What is drawn',
    inside: 'Looking inside',
    findings: 'Findings and pathways',
    adding: 'Adding to the brain',
  } as Record<GuideTopic, string>,
  stops: [
    {
      id: 'welcome',
      title: 'Welcome to Planum',
      label: 'turn it',
      body: 'One person’s brain, reconstructed from their MRI, for learning and research. Drag to turn it. Scroll or pinch to zoom.',
    },
    {
      id: 'openRegion',
      title: 'Choose a region',
      label: 'choose a region',
      body: 'Click or tap the brain, or search for a name. The next steps follow the region you choose.',
    },
    {
      id: 'regionDetail',
      title: 'The region in detail',
      body: 'The panel gathers what is known about this region. Focus greys out the rest of the brain.',
    },
    {
      id: 'masthead',
      title: 'Change what is drawn',
      label: 'change the colours',
      body: 'Open the top bar to change the brain, its atlas, its colours or its internal anatomy. The colours now show functional networks.',
    },
    {
      id: 'section',
      title: 'Cut through it',
      label: 'cut through it',
      body: 'Section cuts the brain on a plane, here through this region. Drag the slider to move the cut.',
    },
    {
      id: 'functions',
      title: 'Map a function',
      label: 'map a function',
      body: 'Functions maps where studies report activation more often than on average over the brain, here for language. Darker areas have a higher z.',
    },
    {
      id: 'atlas',
      title: 'Choose an atlas',
      label: 'atlas',
      body: 'Atlas sets how the cortex is divided into regions. This one is HCP-MMP, with 180 areas per hemisphere. Each choice has a note on what it shows.',
    },
    {
      id: 'colour',
      title: 'Change the colours',
      label: 'colours',
      body: 'Colour sets what the surface shows, from lobes and functional networks to blood supply or sulcal depth. Here each lobe has one colour.',
    },
    {
      id: 'subject',
      title: 'One person or an average',
      label: 'subject',
      body: 'Subject sets the brain. CDMD sub_013 is one person’s, reconstructed from their MRI. The MNI template averages 152 adults and is the one fMRIPrep uses by default. Choosing one reloads the page, so the list waits for the tour to end.',
    },
    {
      id: 'internalAnatomy',
      title: 'Change the internal anatomy',
      label: 'internal anatomy',
      body: 'Internal anatomy sets how the structures under the cortex are divided. The Teaching set is an overview and NextBrain is the finest. This one is FreeSurfer aseg, inside the left hemisphere.',
    },
    {
      id: 'directions',
      title: 'Look from any side',
      label: 'views',
      body: 'Choose a letter to look from that side, here S for superior. Drag with Shift or two fingers to pan. Double-click or double-tap to centre a spot.',
    },
    {
      id: 'linkedMri',
      title: 'The scan behind it',
      label: 'MRI',
      body: 'The MRI this brain was reconstructed from, in three planes. Click the brain and the crosshair follows. Click the scan to select what lies there.',
    },
    {
      id: 'medial',
      title: 'The inner surface',
      label: 'inner surface',
      body: 'Use Display › Hemisphere to show the left hemisphere. Look from the right to see its inner surface.',
    },
    {
      id: 'explode',
      title: 'Pull it apart',
      label: 'exploded view',
      body: 'Display › Exploded view moves each structure out whole, in its measured shape, so the deep anatomy shows.',
    },
    {
      id: 'deficits',
      title: 'Map a deficit',
      label: 'deficits',
      body: 'Deficits paints the regions that lesion studies tie to a deficit, here aphasia.',
    },
    {
      id: 'circuits',
      title: 'Follow a pathway',
      label: 'circuits',
      body: 'Circuits walks through a pathway one landmark at a time, here the visual pathway from the optic chiasm.',
    },
    {
      id: 'tracts',
      title: 'White matter',
      label: 'white matter',
      body: 'Tracts draws white-matter bundles reconstructed from this brain’s own diffusion scan, coloured by orientation.',
    },
    {
      id: 'lesion',
      title: 'Place a lesion',
      label: 'a lesion',
      body: `Add › Lesion places a sphere and lists what it reaches. This one has a radius of ${withUnit(10, 'mm')} and is centred in the left precentral gyrus.`,
    },
    {
      id: 'coordinate',
      title: 'Find a coordinate',
      label: 'a coordinate',
      body: `Add › Coordinate places a published MNI coordinate on this brain and names what lies there. This point (${withUnit(stimulationTarget.join(', '), 'mm')}) is a left prefrontal stimulation target.`,
    },
    {
      id: 'overlay',
      title: 'Bring your own map',
      label: 'your own map',
      body: 'Add › Overlay draws your own NIfTI map, in MNI space, on this brain and its cuts. The file never leaves your computer.',
    },
    {
      id: 'topics',
      title: 'Where next?',
      body: '',
    },
  ] as GuideStop[],
};

export const fr: typeof en = {
  next: 'Suivant',
  previous: 'Retour',
  done: 'Terminé',
  close: 'Fermer la visite',
  explore: 'Explorer',
  progress: (stop: number, stops: number) => `${stop} sur ${stops}`,
  yourTurn: 'Essayez',
  useArrows: 'Utiliser les flèches',
  didIt: 'Fait',
  template: {
    welcome:
      'Une moyenne des IRM de 152 jeunes adultes, pour l’apprentissage et la recherche. Glissez pour tourner le cerveau. Molette ou pincement pour zoomer.',
    tracts:
      'L’onglet Faisceaux montre sur ce modèle les faisceaux de substance blanche de l’atlas de population HCP1065. La couleur indique l’orientation de chaque trajectoire.',
  },
  leadingFunction:
    'Fonctions cartographie où des études rapportent une activation plus souvent qu’en moyenne dans le cerveau. Celle-ci vient en tête pour la région. Les aires foncées ont un z plus élevé.',
  topicsTitle: 'Utiliser Planum',
  allTopics: 'Tous les thèmes',
  topicSeen: 'Vu',
  topicsKept: 'Cette liste reste dans le menu ⋯, sous Utiliser Planum.',
  topics: {
    basics: 'Les bases',
    drawn: 'Ce qui est dessiné',
    inside: 'À l’intérieur',
    findings: 'Résultats et voies',
    adding: 'Ajouter au cerveau',
  },
  stops: [
    {
      id: 'welcome',
      title: 'Bienvenue dans Planum',
      label: 'tourner',
      body: 'Le cerveau d’une personne, reconstruit à partir de son IRM, pour l’apprentissage et la recherche. Glissez pour le tourner. Molette ou pincement pour zoomer.',
    },
    {
      id: 'openRegion',
      title: 'Choisir une région',
      label: 'choisir une région',
      body: 'Cliquez ou touchez le cerveau, ou cherchez un nom. Les étapes suivantes suivent la région choisie.',
    },
    {
      id: 'regionDetail',
      title: 'La région en détail',
      body: 'Le panneau réunit ce que l’on sait de cette région. Cibler grise le reste du cerveau.',
    },
    {
      id: 'masthead',
      title: 'Changer ce qui est dessiné',
      label: 'changer les couleurs',
      body: 'Ouvrez la barre du haut pour changer le cerveau, son atlas, ses couleurs ou son anatomie interne. Les couleurs montrent maintenant les réseaux fonctionnels.',
    },
    {
      id: 'section',
      title: 'Couper le cerveau',
      label: 'couper',
      body: 'Coupe tranche le cerveau selon un plan, ici à travers cette région. Faites glisser le curseur pour déplacer la coupe.',
    },
    {
      id: 'functions',
      title: 'Cartographier une fonction',
      label: 'cartographier une fonction',
      body: 'Fonctions cartographie où des études rapportent une activation plus souvent qu’en moyenne dans le cerveau, ici pour le langage. Les aires foncées ont un z plus élevé.',
    },
    {
      id: 'atlas',
      title: 'Choisir un atlas',
      label: 'atlas',
      body: 'Atlas fixe le découpage du cortex en régions. Celui-ci est HCP-MMP, avec 180 aires par hémisphère. Chaque choix porte une note sur ce qu’il montre.',
    },
    {
      id: 'colour',
      title: 'Changer les couleurs',
      label: 'couleurs',
      body: 'Couleur fixe ce que la surface montre, des lobes et des réseaux fonctionnels à la vascularisation ou à la profondeur sulcale. Ici, chaque lobe a sa couleur.',
    },
    {
      id: 'subject',
      title: 'Une personne ou une moyenne',
      label: 'sujet',
      body: 'Sujet fixe le cerveau. CDMD sub_013 est celui d’une personne, reconstruit à partir de son IRM. Le modèle MNI est la moyenne de 152 adultes, et celui que fMRIPrep utilise par défaut. Choisir l’un recharge la page, donc la liste attend la fin de la visite.',
    },
    {
      id: 'internalAnatomy',
      title: 'Changer l’anatomie interne',
      label: 'anatomie interne',
      body: 'Anatomie interne fixe le découpage des structures sous le cortex. L’Ensemble pédagogique en donne un aperçu et NextBrain est le plus fin. Celui-ci est FreeSurfer aseg, à l’intérieur de l’hémisphère gauche.',
    },
    {
      id: 'directions',
      title: 'Regarder de tous les côtés',
      label: 'vues',
      body: 'Choisissez une lettre pour regarder de ce côté, ici S pour supérieur. Glissez avec Maj ou à deux doigts pour déplacer la vue. Double-cliquez ou touchez deux fois un point pour le centrer.',
    },
    {
      id: 'linkedMri',
      title: 'L’examen d’origine',
      label: 'IRM',
      body: 'L’IRM d’où ce cerveau a été reconstruit, en trois plans. Cliquez le cerveau et le réticule suit. Cliquez l’examen pour sélectionner ce qui s’y trouve.',
    },
    {
      id: 'medial',
      title: 'La face interne',
      label: 'face interne',
      body: 'Dans Affichage › Hémisphère, choisissez l’hémisphère gauche. Regardez-le depuis la droite pour voir sa face interne.',
    },
    {
      id: 'explode',
      title: 'Écarter les structures',
      label: 'vue éclatée',
      body: 'Affichage › Vue éclatée déplace chaque structure d’un bloc, dans sa forme mesurée, pour montrer l’anatomie profonde.',
    },
    {
      id: 'deficits',
      title: 'Cartographier un déficit',
      label: 'déficits',
      body: 'Déficits peint les régions que les études lésionnelles associent à un déficit, ici l’aphasie.',
    },
    {
      id: 'circuits',
      title: 'Suivre une voie',
      label: 'circuits',
      body: 'Circuits parcourt une voie repère par repère, ici la voie visuelle à partir du chiasma optique.',
    },
    {
      id: 'tracts',
      title: 'La substance blanche',
      label: 'substance blanche',
      body: 'Faisceaux trace les faisceaux de substance blanche reconstruits à partir de l’IRM de diffusion de ce cerveau, colorés selon leur orientation.',
    },
    {
      id: 'lesion',
      title: 'Placer une lésion',
      label: 'une lésion',
      body: `Ajouter › Lésion place une sphère et indique les structures qu’elle atteint. Celle-ci a un rayon de ${withUnit(10, 'mm', 'fr')} et son centre se trouve dans le gyrus précentral gauche.`,
    },
    {
      id: 'coordinate',
      title: 'Trouver une coordonnée',
      label: 'une coordonnée',
      body: `Ajouter › Coordonnée place une coordonnée MNI publiée sur ce cerveau et indique la région correspondante. Ce point (${withUnit(stimulationTarget.join('\u202f; '), 'mm', 'fr')}) est une cible de stimulation préfrontale gauche.`,
    },
    {
      id: 'overlay',
      title: 'Apporter votre carte',
      label: 'votre carte',
      body: 'Ajouter › Superposition affiche votre propre carte NIfTI, dans l’espace MNI, sur ce cerveau et ses coupes. Le fichier ne quitte jamais votre ordinateur.',
    },
    {
      id: 'topics',
      title: 'Et ensuite\u202f?',
      body: '',
    },
  ] as GuideStop[],
};
