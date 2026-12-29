import { expect, test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { labelOf } from './labels.ts';
import { anatomies, readModel } from './test-support.ts';

// Each set holds words of place that exclude one another, as [English, French]. A French name may
// leave such a word out or add one, but not carry another of the set in its place.
const SETS: [RegExp, RegExp][][] = [
  [
    [/superior/i, /supérieur/i],
    [/inferior/i, /inférieur/i],
    [/\bmiddle\b/i, /\bmoyen/i],
  ],
  [
    [/anter[io]/i, /antér/i],
    [/poster[io]/i, /postér/i],
  ],
  [
    [/latera|latero/i, /latér/i],
    [/medial|medio|mesial/i, /médi(?!an)/i],
  ],
  [
    [/dorsal|dorso/i, /dors[ao]/i],
    [/ventral|ventro/i, /ventr[ao](?!nt)/i],
  ],
  [
    [/rostral/i, /rostral/i],
    [/caudal/i, /caudal/i],
  ],
  [
    [/external/i, /externe/i],
    [/internal/i, /interne/i],
  ],
  [
    [/frontal/i, /frontal/i],
    [/temporal/i, /temporal/i],
    [/parietal/i, /pariétal/i],
    [/occipital/i, /occipital/i],
  ],
  [
    [/polare/i, /polare/i],
    [/temporale/i, /temporale/i],
  ],
  [
    [/\bgyr/i, /\bgyr/i],
    [/\bsulc|\bfissure/i, /\bsillon|\bscissure/i],
  ],
];

const contradicts = (en: string, fr: string) =>
  SETS.some((words) => {
    const inEnglish = words.map(([word]) => word.test(en));
    const inFrench = words.map(([, word]) => word.test(fr));
    return (
      inEnglish.some((has, i) => has && !inFrench[i]) &&
      inFrench.some((has, i) => has && !inEnglish[i])
    );
  });

test.each(anatomies.anatomies)('$id: no French name says the opposite place', ({ id }) => {
  const names = readModel<Manifest>(`${id}/manifest.json`).regions.map((region) => [
    region.id,
    labelOf(region, 'en')!.name,
    labelOf(region, 'fr')!.name,
  ]);
  expect(names).not.toEqual([]);
  expect(names.filter(([, en, fr]) => contradicts(en!, fr!))).toEqual([]);
});
