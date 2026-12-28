import type { Shown } from './server.ts';
import type { Section } from './section.ts';

/** What the model is told of the picture, so that its words and the picture agree. */
export function sceneInWords({ view, sides, seeThrough }: Shown) {
  const [side] = sides;
  const front = (side === 'left') === (view !== 'medial') ? 'left' : 'right';
  const from = {
    lateral: `from the ${side} side, the front of the brain at the ${front} of the picture`,
    medial: `on the inner face of the ${side} hemisphere, the front of the brain at the ${front} of the picture`,
    raised: `from the ${side} and above, the front of the brain at the ${front} of the picture`,
    oblique: `from the front, the ${side} and slightly above`,
    low: `from the front, the ${side} and slightly below`,
    inferior: 'from below, the front of the brain at the bottom of the picture',
    superior: 'from above, the front of the brain at the top of the picture',
  }[view];
  return `The 3D view opens ${from}.${seeThrough ? ' The cortex is see-through.' : ''} The reader can turn it.`;
}

export function sectionInWords({ plane }: Section, absent: string[]) {
  const layout =
    plane === 'sagittal'
      ? 'the front of the head at the left'
      : `the scanned person's right side at the left${plane === 'axial' ? ' and the front of the head at the top' : ''}`;
  const without = absent.length ? ` It does not cross: ${absent.join('; ')}.` : '';
  return `Beside it is one ${plane} section of the MRI with the same colours, ${layout}. A teal line on the brain marks it.${without}`;
}

/** Under this, the order in this person can be the reverse of that in the MNI template. */
const LEAST_MM = 4;

/** Where one centre lies from another, both in level R, A, S millimetres. */
export function offsetInWords(from: number[], to: number[], paired: boolean) {
  const steps = [
    { mm: to[1]! - from[1]!, words: ['farther forward', 'farther back'] },
    { mm: to[2]! - from[2]!, words: ['higher', 'lower'] },
    {
      mm: paired ? Math.abs(to[0]!) - Math.abs(from[0]!) : 0,
      words: ['farther from the midline', 'nearer the midline'],
    },
  ];
  return steps
    .filter(({ mm }) => Math.abs(mm) >= LEAST_MM)
    .map(({ mm, words }) => `${Math.round(Math.abs(mm))} mm ${words[mm > 0 ? 0 : 1]}`)
    .join(', ');
}
