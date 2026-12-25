// The F-TRACT section's wording, fetched with it. What it shares with Stimulation responses is in `stimulation`.
const implantations = (count: number) => (count === 1 ? 'implantation' : 'implantations');
const areas = (count: number) => (count === 1 ? 'area' : 'areas');
// French takes the singular below 2.
const aires = (count: number) => (count < 2 ? 'aire' : 'aires');
const delays = (count: number) => (count === 1 ? 'delay' : 'delays');
const délais = (count: number) => (count < 2 ? 'délai' : 'délais');

export const en = {
  loading: 'Loading the responses…',
  failed: 'The stimulation responses could not be downloaded.',
  ftractCounts: (tested: string, count: number) =>
    `${tested} pairs · ${count} ${implantations(count)}`,
  within: 'Within this area',
  more: (count: number) => `${count} more ${areas(count)}`,
  ftractRest: (tooFew: number, untested: number) =>
    `Too few pairs or implantations for a rate: ${tooFew} ${areas(tooFew)}. Never tested: ${untested} ${areas(untested)}.`,
  ftractNote: (people: number, minPairs: number, minImplantations: number) =>
    `Share of stimulation–recording pairs in which the response averaged over a run of single pulses exceeded an absolute z-score of 5 within 50\u202fms, aggregated by F-TRACT over ${people} people with epilepsy; a rate needs ${minPairs} pairs from ${minImplantations} implantations. Not measured in this brain; each hemisphere shows its own values.`,
  ftractBasis: (name: string) =>
    `Matched by name to F-TRACT’s Julich-Brain 3.0 area ${name}. F-TRACT placed contacts with Julich-Brain’s volumetric map in MNI152 space, not on this surface.`,
  ftractDataset: 'F-TRACT dataset (EBRAINS)',
  ftractMethod: 'Method (Trebaul et al. 2018)',
  ftractPeak: (delay: string) => `peak ${delay}`,
  delayHeading: 'Peak delay by distance',
  delayPlot: (count: number) =>
    `Peak delay against the distance between centroids, ${count} ${areas(count)}`,
  distanceAxis: 'Distance between centroids, mm',
  delayAxis: 'Peak delay, ms',
  delayNote: (minResponses: number) =>
    `Peak delay: time from stimulation to the first peak of |z| above 5, the median over the pairs that responded, given where at least ${minResponses} did. Distance: between the two areas’ centroids in this brain, not between the contacts. A response may pass through more than one synapse, so a delay is not a conduction time along one fibre. MAD: median absolute deviation.`,
  delayUnplotted: (count: number) =>
    `Not plotted, with no distance in this brain: ${count} ${delays(count)} within this area or with an area it does not carry.`,
  noDelays: (minResponses: number) =>
    `No peak delay on this side: F-TRACT gives one only where at least ${minResponses} pairs responded.`,
  delayTable: 'Delays and distances',
  delayTableCaption:
    'Each area’s peak delay, its median absolute deviation and the distance between centroids',
  delayColumns: { area: 'Area', distance: 'Distance, mm', peak: 'Peak, ms', mad: 'MAD, ms' },
};

export const fr: typeof en = {
  loading: 'Chargement des réponses…',
  failed: 'Les réponses à la stimulation n’ont pas pu être téléchargées.',
  ftractCounts: (tested: string, count: number) =>
    `${tested} paires · ${count} ${implantations(count)}`,
  within: 'Dans cette aire',
  more: (count: number) => `${count} ${aires(count)} de plus`,
  ftractRest: (tooFew: number, untested: number) =>
    `Trop peu de paires ou d’implantations pour un taux : ${tooFew} ${aires(tooFew)}. Jamais testées : ${untested} ${aires(untested)}.`,
  ftractNote: (people: number, minPairs: number, minImplantations: number) =>
    `Part des paires stimulation–enregistrement où la réponse moyennée sur une série d’impulsions uniques a dépassé un score z de 5 en valeur absolue en moins de 50\u202fms, agrégée par F-TRACT sur ${people} personnes épileptiques ; un taux exige ${minPairs} paires issues de ${minImplantations} implantations. Non mesuré dans ce cerveau ; chaque hémisphère montre ses propres valeurs.`,
  ftractBasis: (name: string) =>
    `Associée par son nom à l’aire ${name} de Julich-Brain 3.0 dans F-TRACT. F-TRACT a situé les contacts avec la carte volumique de Julich-Brain dans l’espace MNI152, pas sur cette surface.`,
  ftractDataset: 'Jeu de données F-TRACT (EBRAINS)',
  ftractMethod: 'Méthode (Trebaul et al. 2018)',
  ftractPeak: (delay: string) => `pic à ${delay}`,
  delayHeading: 'Délai du pic selon la distance',
  delayPlot: (count: number) =>
    `Délai du pic selon la distance entre centroïdes, ${count} ${aires(count)}`,
  distanceAxis: 'Distance entre centroïdes, mm',
  delayAxis: 'Délai du pic, ms',
  delayNote: (minResponses: number) =>
    `Délai du pic : temps entre la stimulation et le premier pic de |z| au-dessus de 5, médiane des paires qui ont répondu, donnée là où au moins ${minResponses} l’ont fait. Distance : entre les centroïdes des deux aires dans ce cerveau, pas entre les contacts. Une réponse peut passer par plus d’une synapse ; un délai n’est donc pas un temps de conduction le long d’une seule fibre. MAD : écart absolu médian.`,
  delayUnplotted: (count: number) =>
    `Non tracés, faute de distance dans ce cerveau : ${count} ${délais(count)} dans cette aire ou avec une aire qu’il ne porte pas.`,
  noDelays: (minResponses: number) =>
    `Aucun délai de pic de ce côté : F-TRACT n’en donne que là où au moins ${minResponses} paires ont répondu.`,
  delayTable: 'Délais et distances',
  delayTableCaption:
    'Le délai du pic de chaque aire, son écart absolu médian et la distance entre centroïdes',
  delayColumns: { area: 'Aire', distance: 'Distance, mm', peak: 'Pic, ms', mad: 'MAD, ms' },
};
