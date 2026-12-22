import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { TRACT_CATALOGS } from '../../lib/core/diffusion/catalogs.ts';
import { tractEnds } from '../../lib/core/diffusion/ends.ts';
import { tractRows } from '../../lib/core/tracts.ts';
import type { Language, Manifest, TractBundle } from '../../lib/types/index.ts';
import TractProfile from './TractProfile.svelte';

function profile(key: string, lang: Language, bundles: TractBundle[] = []) {
  const catalog = TRACT_CATALOGS.find((entry) => entry.id === 'cdmd-sub-013')!;
  const row = tractRows(catalog.bundles).find((entry) => entry.key === key)!;
  const { label } = createCatalog(readModel<Manifest>('cdmd/manifest.json'), lang);
  return render(TractProfile, {
    props: { row, ends: tractEnds(catalog)!, lang, label, tracts: { snapshot: () => bundles } },
  })
    .body.replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ');
}

test('a filtered mean reports the number of streamlines that contributed to it', () => {
  // At 151 mm, only seven of the left CST's 731 streamlines remain.
  const text = profile('cst', 'en', [
    {
      id: 'cst-left',
      catalogId: 'cst-left',
      file: 'cst.left.trk.gz',
      name: 'Corticospinal tract',
      label: { en: 'Corticospinal tract', fr: 'Faisceau corticospinal' },
      visible: true,
      total: 731,
      shown: 7,
      mean: 156.08765,
      min: 151.80494,
      max: 160.49737,
    },
  ]);
  expect(text).toContain('Left: 7 of 731 streamlines in this tracking run · mean 156.1 mm');
  expect(text).toContain('Right: 963 streamlines in this tracking run');
});

test('the right cingulum ends in the right hemisphere alone', () => {
  const right = tractEnds(TRACT_CATALOGS[0]!)!.bundles['cg-right']!;
  expect(right.ends).toBe(2 * 1476);
  expect(right.regions.map(([region]) => region.split(':')[1])).toEqual(Array(7).fill('right'));
  const text = profile('cg', 'en');
  expect(text).toContain('Precuneus · right 15%');
  expect(text).toContain('Almost only the dorsal cingulum');
});

test('a tract says which other tract holds the same streamlines, on each side', () => {
  expect(profile('ilf', 'en')).toContain(
    'Streamlines also in the middle longitudinal fasciculus: 1 154 left, 195 right.',
  );
  expect(profile('slf', 'fr')).toContain(
    'Trajectoires aussi présentes dans le faisceau arqué : 677 à gauche, 364 à droite.',
  );
  expect(profile('uf', 'en')).not.toContain('Streamlines also in');
});

test('streamlines are shared by two tracts at a time, on both sides', () => {
  // The profile names one other tract and a count for each side.
  const { bundles } = tractEnds(TRACT_CATALOGS[0]!)!;
  const pairs = Object.entries(bundles).flatMap(([id, { shared }]) =>
    shared.map(([other]) => `${id} ${other}`),
  );
  expect(pairs.sort()).toEqual(
    ['left', 'right']
      .flatMap((side) =>
        [
          ['af', 'slf'],
          ['slf', 'af'],
          ['ilf', 'mdlf'],
          ['mdlf', 'ilf'],
        ].map(([own, other]) => `${own}-${side} ${other}-${side}`),
      )
      .sort(),
  );
});

test('the corticospinal profile says which part of the motor strip it reaches', () => {
  expect(profile('cst', 'en')).toContain('almost none in the face area');
});

test('a callosal segment distinguishes the two precentral gyri in French', () => {
  const text = profile('callosum', 'fr');
  expect(text).toContain('Gyrus précentral · gauche 36 %');
  expect(text).toContain('Gyrus précentral · droite 32 %');
});
