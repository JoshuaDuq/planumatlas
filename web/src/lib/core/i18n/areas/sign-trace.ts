export const en = {
  rules:
    'Start with a hypothetical change. In this diagram, an excitatory projection (+) keeps its direction and an inhibitory projection (−) reverses it.',
  limits:
    'Follow each branch separately. Signs alone cannot predict the combined response, firing rates, movement or symptoms.',
  from: 'Start',
  to: 'Destination',
  input: 'Starting change',
  change: { up: 'Increase', down: 'Decrease' },
  next: 'Next arrow',
  back: 'Previous arrow',
  start: 'Start over',
  all: 'Show all',
  progress: (step: number, total: number) => `Arrow ${step} of ${total}`,
  first: 'Initial change',
  hidden: 'Not revealed',
  direct: 'Direct branch',
  indirect: 'Indirect branch',
  route: 'Selected route',
  open: 'Choose a landmark name to open it on the brain.',
  reveal: 'Follow the arrows to the destination.',
  opposite: (name: string) => `The two branches give opposite directions at ${name}.`,
  result: (name: string, up: boolean) =>
    `Along this route, the sign at ${name} points ${up ? 'up' : 'down'}.`,
  keep: 'Keeps direction',
  flip: 'Reverses direction',
  animal: { monkey: 'monkey', mouse: 'mouse' },
  evidence: 'Where these signs come from',
  reason:
    'Each link cites an experiment on that projection. The labels locate landmarks on the human atlas. The recordings come from animal studies.',
  caution:
    'The diagram keeps the early excitatory component from the subthalamic nucleus to GPi. In monkeys, a later inhibitory response followed it.',
  branch:
    'Tracing in squirrel monkeys found individual putamen axons branching into both pallidal segments. The two paths here are a teaching simplification.',
  inspect: (name: string) => `Open ${name} on the brain`,
};
export const fr: typeof en = {
  rules:
    'Choisissez un changement hypothétique. Dans ce schéma, une projection excitatrice (+) conserve le sens du changement et une projection inhibitrice (−) l’inverse.',
  limits:
    'Suivez chaque voie séparément. Les signes seuls ne permettent de prédire ni la réponse combinée, ni les fréquences de décharge, ni les mouvements ou les symptômes.',
  from: 'Départ',
  to: 'Destination',
  input: 'Changement initial',
  change: { up: 'Hausse', down: 'Baisse' },
  next: 'Flèche suivante',
  back: 'Flèche précédente',
  start: 'Recommencer',
  all: 'Tout montrer',
  progress: (step, total) => `Flèche ${step} sur ${total}`,
  first: 'Changement initial',
  hidden: 'À découvrir',
  direct: 'Voie directe',
  indirect: 'Voie indirecte',
  route: 'Trajet choisi',
  open: 'Choisissez le nom d’un repère pour l’ouvrir sur le cerveau.',
  reveal: 'Suivez les flèches jusqu’à la destination.',
  opposite: (name) =>
    `Les deux voies donnent des changements opposés au niveau de «\u00a0${name}\u00a0».`,
  result: (name, up) =>
    `Sur ce trajet, le signe au niveau de «\u00a0${name}\u00a0» indique une ${up ? 'hausse' : 'baisse'}.`,
  keep: 'Conserve le sens',
  flip: 'Inverse le sens',
  animal: { monkey: 'singe', mouse: 'souris' },
  evidence: 'Origine des signes',
  reason:
    'Chaque lien cite une expérience sur cette projection. Les noms situent les repères dans l’atlas humain. Les enregistrements proviennent d’études animales.',
  caution:
    'Le schéma retient la composante excitatrice précoce du noyau sous-thalamique vers le GPi. Chez le singe, une inhibition lui a succédé.',
  branch:
    'Chez le singe-écureuil, le traçage a montré des axones du putamen qui se ramifient dans les deux segments du pallidum. Séparer les deux trajets simplifie le raisonnement.',
  inspect: (name) => `Ouvrir «\u00a0${name}\u00a0» sur le cerveau`,
};
