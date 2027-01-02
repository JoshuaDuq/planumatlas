// The practice panel's wording, fetched with the panel; its button is in `navigator`.
import type { PracticeSet } from '../../practice/questions.ts';

export const en = {
  title: 'Practice',
  leave: 'Leave practice',
  choose: 'Find structures on the brain and name the coloured ones.',
  unavailable:
    'Practice is not available while a map, a simulated lesion or a stroke case is drawn on the brain.',
  sets: {
    deep: { name: 'Deep structures', about: 'Basal ganglia, thalamus, limbic system, ventricles' },
    cortex: { name: 'Cortical gyri', about: 'Desikan-Killiany atlas' },
    highlights: { name: 'Your highlights', about: 'The regions you highlighted' },
  } satisfies Record<PracticeSet, { name: string; about: string }>,
  /** Teaching units whose published name says what their label leaves out or takes in. */
  short: { hypothalamus: 'Hypothalamus', amygdala: 'Amygdala' } as Record<string, string>,
  position: (number: number, of: number) => `${number} of ${of}`,
  left: (count: number) => `${count} left`,
  find: { mouse: 'Click on the brain:', touch: 'Tap on the brain:' },
  name: 'Which structure is coloured?',
  /** `clicked` is null on white matter. */
  near: (clicked: string | null) =>
    clicked ? `Close. That is: ${clicked}. Try right beside it.` : 'Close. Try right beside it.',
  reveal: 'Show answer',
  right: 'Correct',
  wrong: 'Not quite.',
  veryClose: 'Very close.',
  inBlue: 'The answer is in blue.',
  answerIs: (name: string) => `Answer: ${name}.`,
  yours: 'Your answer',
  outside: 'Little or none in this section',
  next: 'Next',
  finish: 'Finish',
  finished: 'Round complete',
  missed: 'To review',
  known: 'Found or named',
  again: 'Practise these again',
  newRound: 'New round',
  another: 'Choose a set',
};

export const fr: typeof en = {
  title: 'Exercices',
  leave: 'Quitter les exercices',
  choose: 'Situez des structures sur le cerveau et nommez celles qui sont colorées.',
  unavailable:
    'Les exercices ne sont pas disponibles tant qu’une carte, une lésion simulée ou un cas d’AVC est affiché sur le cerveau.',
  sets: {
    deep: {
      name: 'Structures profondes',
      about: 'Ganglions de la base, thalamus, système limbique, ventricules',
    },
    cortex: { name: 'Gyrus corticaux', about: 'Atlas de Desikan-Killiany' },
    highlights: { name: 'Vos surlignages', about: 'Les régions que vous avez surlignées' },
  },
  short: { hypothalamus: 'Hypothalamus', amygdala: 'Amygdale' },
  position: (number, of) => `${number} sur ${of}`,
  left: (count) => (count > 1 ? `${count} restantes` : `${count} restante`),
  find: { mouse: 'Cliquez sur le cerveau\u202f:', touch: 'Touchez le cerveau\u202f:' },
  name: 'Quelle structure est colorée\u202f?',
  near: (clicked) =>
    clicked
      ? `Presque. Ici, c’est\u202f: ${clicked}. Essayez juste à côté.`
      : 'Presque. Essayez juste à côté.',
  reveal: 'Voir la réponse',
  right: 'Exact',
  wrong: 'Pas tout à fait.',
  veryClose: 'Tout près.',
  inBlue: 'La réponse est en bleu.',
  answerIs: (name) => `Réponse\u202f: ${name}.`,
  yours: 'Votre réponse',
  outside: 'Peu ou pas visible sur cette coupe',
  next: 'Suivante',
  finish: 'Terminer',
  finished: 'Série terminée',
  missed: 'À revoir',
  known: 'Situées ou nommées',
  again: 'Reprendre ces structures',
  newRound: 'Nouvelle série',
  another: 'Choisir une série',
};
