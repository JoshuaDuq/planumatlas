import { expect, test } from 'vitest';
import { tractCatalog } from '../diffusion/catalogs.ts';
import type { Circuit } from '../learning/catalog.ts';
import type { CoordinateSpaces } from '../../types/index.ts';
import { onStage } from './on-stage.ts';
import type { StageFacts } from './on-stage.ts';

const NOTHING: StageFacts = {
  circuit: null,
  bundles: [],
  sphere: null,
  coordinate: null,
  spaces: undefined,
};
const words = (lang: 'en' | 'fr', facts: Partial<StageFacts>) =>
  onStage(lang, { ...NOTHING, ...facts }).map(({ title, details }) => [title, ...details]);

const circuit = {
  name: { en: 'Visual pathway', fr: 'Voie visuelle' },
  steps: [{ name: { en: 'Retina', fr: 'Rétine' } }, { name: { en: 'LGN', fr: 'CGL' } }],
} as unknown as Circuit;

test('a whole route numbers its landmarks as its marks do; an open landmark is named alone', () => {
  expect(words('en', { circuit: { circuit, step: null } })).toEqual([
    ['Visual pathway', '1 Retina', '2 LGN'],
  ]);
  expect(words('fr', { circuit: { circuit, step: 1 } })).toEqual([['Voie visuelle', '2 CGL']]);
});

test('up to four bundles are named, more are three names and a count', () => {
  const { bundles } = tractCatalog('cdmd');
  const [four] = words('en', { bundles: bundles.slice(0, 4) });
  expect(four).toHaveLength(5);
  expect(four!.slice(0, 2)).toEqual(['Tracts', 'Arcuate fasciculus, left']);
  const [five] = words('en', { bundles: bundles.slice(0, 5) });
  expect(five).toEqual([...four!.slice(0, 4), '2 more']);
  expect(words('fr', { bundles: bundles.slice(0, 5) })[0]!.at(-1)).toBe('2 de plus');
});

test('a coordinate keeps its digits and names its template or that none was stated; a map names its peak', () => {
  const spaces = {
    spaces: [{ id: 'mni', label: 'MNI152NLin2009cAsym' }],
    unstated: { reads_as: 'mni' },
  } as unknown as CoordinateSpaces;
  const sphere = { centre: [1, 2, 3] as [number, number, number], radius: 5 };
  const entered = [-44.25, 22, 18] as [number, number, number];
  expect(words('en', { sphere, spaces, coordinate: { entered, space: 'mni' } })).toEqual([
    ['Published coordinate', '−44.25, 22, 18\u202fmm in MNI152NLin2009cAsym', '5\u202fmm radius'],
  ]);
  const [peak] = words('en', {
    sphere,
    spaces,
    coordinate: { entered, space: 'unstated', map: 'zstat1' },
  });
  expect(peak!.slice(0, 2)).toEqual([
    'Peak in zstat1',
    '−44.25, 22, 18\u202fmm in MNI, template not stated',
  ]);
});

test('a sphere without a coordinate is a simulated lesion, with its centre and radius', () => {
  const sphere = { centre: [-40, 12.5, 8] as [number, number, number], radius: 12 };
  expect(words('en', { sphere })).toEqual([
    ['Simulated lesion', 'Centre −40.0, +12.5, +8.0\u202fmm surface RAS', '12\u202fmm radius'],
  ]);
});
