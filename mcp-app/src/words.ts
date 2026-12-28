import type { Shown } from './server.ts';
import { type Section, sideAt } from './section.ts';

/** What the model is told of the picture, so that its words and the picture agree. */
export function sceneInWords({ view, sides, seeThrough, inBrainstem }: Shown) {
  const [side] = sides;
  const front = (side === 'left') === (view !== 'medial') ? 'left' : 'right';
  const from = {
    lateral: `from the ${side} side, the front of the brain at the ${front} of the picture`,
    medial: `on the inner face of the ${side} hemisphere, the front of the brain at the ${front} of the picture`,
    raised: `from the ${side} and above, the front of the brain at the ${front} of the picture`,
    oblique: `from the front, the ${side} and slightly above`,
    low: `from the front, the ${side} and slightly below`,
    inferior: 'from below, the front of the brain at the bottom of the picture',
  }[view];
  return `The 3D view opens ${from}.${seeThrough ? ' The cortex is see-through.' : ''}${inBrainstem ? ' The brainstem is a grey outline around what lies in it.' : ''} The reader can turn it.`;
}

export function sectionInWords(
  { plane, at }: Section,
  marked: boolean,
  absent: string[],
  barely: string[],
) {
  const side = sideAt(at);
  const layout =
    plane === 'sagittal'
      ? `${side ? `through the ${side} hemisphere` : 'near the midline'}, the front of the head at the left`
      : `the scanned person's right side at the left${plane === 'axial' ? ' and the front of the head at the top' : ''}`;
  return [
    `With it comes one ${plane} section of the MRI in the same colours, ${layout}.${marked ? ' A teal line on the brain marks it.' : ''}`,
    ...(absent.length ? [`The section does not cross: ${absent.join('; ')}.`] : []),
    ...(barely.length ? [`It barely crosses: ${barely.join('; ')}.`] : []),
  ].join(' ');
}

/** Under this, the order in this person can be the reverse of that in the MNI template. */
export const LEAST_MM = 4;

/**
 * Where one centre lies from another, in level R, A, S millimetres. Each is given on every side
 * drawn: the first side's distances are said, where the other side's point the same way.
 */
export function offsetInWords(from: number[][], to: number[][], paired: boolean) {
  const steps = from.map((one, side) => {
    const other = to[side]!;
    return [
      other[1]! - one[1]!,
      other[2]! - one[2]!,
      paired ? Math.abs(other[0]!) - Math.abs(one[0]!) : 0,
    ];
  });
  const words = [
    ['farther forward', 'farther back'],
    ['higher', 'lower'],
    ['farther from the midline', 'nearer the midline'],
  ];
  const said = steps[0]!.flatMap((mm, axis) =>
    Math.abs(mm) >= LEAST_MM && steps.every((each) => each[axis]! * mm > 0)
      ? [`${Math.round(Math.abs(mm))} mm ${words[axis]![mm > 0 ? 0 : 1]}`]
      : [],
  );
  return said.length ? `about ${said.join(', ')}` : '';
}
