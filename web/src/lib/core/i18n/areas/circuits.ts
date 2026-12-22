function results(circuits: number, maps: number) {
  const routes = `${circuits} guided ${circuits === 1 ? 'circuit' : 'circuits'}`;
  if (!maps) return routes;
  const titles = `${maps} ${maps === 1 ? 'map' : 'maps'}`;
  return circuits ? `${titles} and ${routes}` : titles;
}

function resultats(circuits: number, maps: number) {
  const parcours = `${circuits} ${circuits > 1 ? 'circuits guidés' : 'circuit guidé'}`;
  if (!maps) return parcours;
  const cartes = `${maps} ${maps > 1 ? 'cartes' : 'carte'}`;
  return circuits ? `${cartes} et ${parcours}` : cartes;
}

export const en = {
  heading: 'Guided learning',
  search: 'Search circuits and maps',
  noResults: 'Try a circuit, landmark or map name.',
  searchCount: (circuits: number, maps = 0) => `${results(circuits, maps)} found`,
  mapBridge: (circuits: number, maps: number, query: string) =>
    `Circuits: ${results(circuits, maps)} ${circuits + maps === 1 ? 'matches' : 'match'} “${query}”`,
  landmarks: 'Landmarks',
  landmark: 'Landmark',
  visited: 'seen',
  landmarkCount: (count: number) => `${count} ${count === 1 ? 'landmark' : 'landmarks'}`,
  coverage: (circuits: number, landmarks: number) =>
    `${circuits} guided ${circuits === 1 ? 'circuit' : 'circuits'}, ${landmarks} ${landmarks === 1 ? 'landmark' : 'landmarks'}`,
  schematic: 'Schematic relationships · not measured connectivity or tractography',
  connections: 'Connections and scope',
  previousLandmark: 'Previous landmark',
  nextLandmark: 'Next landmark',
  returnToLandmark: 'Return to landmark',
  otherSelection: 'You are exploring another region.',
  landmarkUnselected: 'The landmark is not selected.',
  mapping: 'What this atlas shows',
  clinical: 'Clinical context',
  clinicalLink: 'Open deficit evidence',
  clinicalNote:
    'Reference anatomy. Clinical accuracy has not been validated; these associations do not predict an individual patient’s deficit.',
  deficitEvidence: 'Deficit evidence',
  background: 'Circuit background',
  evidence: 'Sources',
  revised: 'Content checked',
  loading: 'Opening landmark…',
  opening: {
    route: 'Opening the whole route…',
    mri: 'Opening linked MRI…',
    map: 'Opening the visual field map…',
    bodyMap: 'Opening the body map…',
    languageNetwork: 'Opening the language network…',
  },
  mriNote:
    'The linked MRI opens at a point in the landmark near its centroid. MRI labels can use a different atlas.',
  streamlines: (bundle: string, dataset: string) => `Streamlines: ${bundle}, ${dataset}`,
  tractMisses: (bundle: string) =>
    `Streamlines: none drawn. ${bundle} does not join these landmarks on MGH CDMD sub_013 or on the MNI template.`,
  step: (index: number, total: number) => `Landmark ${index + 1} of ${total}`,
  stepShort: (index: number, total: number) => `${index + 1} of ${total}`,
  inCircuits: 'Guided circuits',
  // Why a region of another atlas than the landmark's is linked to it.
  area: (code: string) => `area ${code}`,
  landmarkHeld: (share: string, landmark: string) => `Holds ${share} of the landmark (${landmark})`,
  withinLandmark: (share: string, landmark: string) =>
    `${share} of this region lies in the landmark (${landmark})`,
  ofDeficit: 'Guided circuits',
  startRoute: 'Start route',
  wholeRoute: 'Whole route',
  routeNote:
    'Each number marks where its landmark lies in this brain, seen through the cortex: an order, not the path the fibres take. Choose a number, here or on the picture, to open it.',
  routeMark: (index: number, name: string) => `Landmark ${index + 1}: ${name}`,
  explodedRouteNote:
    'The numbers give the order of the landmarks. In Exploded view, choose a landmark from the list.',
  openMap: 'Explore the visual field map',
  signs: 'Excitation and inhibition',
  trace: 'Trace excitation and inhibition',
  landmarkSections: 'Tour landmarks on MRI',
  sign: { excitatory: 'Excitatory', inhibitory: 'Inhibitory' },
  projection: {
    excitatory: (from: string, to: string) => `${from} to ${to}: excitatory`,
    inhibitory: (from: string, to: string) => `${from} to ${to}: inhibitory`,
  },
  signsNote:
    'Signs as each landmark’s explanation states them. The boxes are not positions and the lines are not fibre paths.',
};

export const fr: typeof en = {
  heading: 'Apprentissage guidé',
  search: 'Rechercher un circuit ou une carte',
  noResults: 'Essayez le nom d’un circuit, d’un repère ou d’une carte.',
  searchCount: (circuits: number, maps = 0) => {
    const list = resultats(circuits, maps);
    if (maps && !circuits) return `${list} ${maps > 1 ? 'trouvées' : 'trouvée'}`;
    return `${list} ${circuits + maps > 1 ? 'trouvés' : 'trouvé'}`;
  },
  mapBridge: (circuits: number, maps: number, query: string) =>
    `Circuits\u202f: ${resultats(circuits, maps)} ${circuits + maps > 1 ? 'correspondent' : 'correspond'} à «\u00a0${query}\u00a0»`,
  landmarks: 'Repères',
  landmark: 'Repère',
  visited: 'vu',
  landmarkCount: (count: number) => `${count} ${count > 1 ? 'repères' : 'repère'}`,
  coverage: (circuits: number, landmarks: number) =>
    `${circuits} ${circuits > 1 ? 'parcours guidés' : 'parcours guidé'}, ${landmarks} ${landmarks > 1 ? 'repères' : 'repère'}`,
  schematic: 'Relations schématiques · sans mesure de connectivité ni tractographie',
  connections: 'Connexions et portée',
  previousLandmark: 'Repère précédent',
  nextLandmark: 'Repère suivant',
  returnToLandmark: 'Revenir au repère',
  otherSelection: 'Vous explorez une autre région.',
  landmarkUnselected: 'Le repère n’est pas sélectionné.',
  mapping: 'Ce que montre cet atlas',
  clinical: 'Contexte clinique',
  clinicalLink: 'Ouvrir les données sur le déficit',
  clinicalNote:
    'Anatomie de référence. L’exactitude clinique n’a pas été validée ; ces associations ne prédisent pas le déficit d’un patient individuel.',
  deficitEvidence: 'Données sur le déficit',
  background: 'Contexte du parcours',
  evidence: 'Sources',
  revised: 'Contenu vérifié',
  loading: 'Ouverture du repère…',
  opening: {
    route: 'Ouverture du trajet complet…',
    mri: 'Ouverture de l’IRM liée…',
    map: 'Ouverture de la carte du champ visuel…',
    bodyMap: 'Ouverture de la carte du corps…',
    languageNetwork: 'Ouverture du réseau du langage…',
  },
  mriNote:
    'À l’ouverture de l’IRM liée, le réticule se trouve dans le repère, près de son centroïde. Les étiquettes IRM peuvent utiliser un autre atlas.',
  streamlines: (bundle: string, dataset: string) => `Trajectoires\u202f: ${bundle}, ${dataset}`,
  tractMisses: (bundle: string) =>
    `Trajectoires\u202f: aucune n’est tracée. ${bundle} ne relie ces repères ni sur MGH CDMD sub_013 ni sur le gabarit MNI.`,
  step: (index: number, total: number) => `Repère ${index + 1} sur ${total}`,
  stepShort: (index: number, total: number) => `${index + 1} sur ${total}`,
  inCircuits: 'Parcours guidés',
  area: (code: string) => `aire ${code}`,
  landmarkHeld: (share: string, landmark: string) => `Contient ${share} du repère (${landmark})`,
  withinLandmark: (share: string, landmark: string) =>
    `${share} de cette région se trouve dans le repère (${landmark})`,
  ofDeficit: 'Parcours guidés',
  startRoute: 'Démarrer le parcours',
  wholeRoute: 'Trajet complet',
  routeNote:
    'Chaque numéro marque l’emplacement de son repère dans ce cerveau, vu à travers le cortex\u202f: un ordre, pas le chemin des fibres. Choisissez un numéro, ici ou sur l’image, pour l’ouvrir.',
  routeMark: (index: number, name: string) => `Repère ${index + 1}\u202f: ${name}`,
  explodedRouteNote:
    'Les numéros indiquent l’ordre des repères. En vue éclatée, choisissez un repère dans la liste.',
  openMap: 'Explorer la carte du champ visuel',
  signs: 'Excitation et inhibition',
  trace: 'Suivre l’excitation et l’inhibition',
  landmarkSections: 'Repères du parcours en IRM',
  sign: { excitatory: 'Excitatrice', inhibitory: 'Inhibitrice' },
  projection: {
    excitatory: (from: string, to: string) => `${from} vers ${to}\u202f: excitatrice`,
    inhibitory: (from: string, to: string) => `${from} vers ${to}\u202f: inhibitrice`,
  },
  signsNote:
    'Signes tels que les énonce l’explication de chaque repère. Les cases ne sont pas des positions et les lignes ne sont pas des trajets de fibres.',
};
