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
  expect(text).toContain('Right: 964 streamlines in this tracking run');
});

test('the right cingulum has endpoints near both precunei', () => {
  // Of 3,488 ends, 500 are near right Destrieux 30 and 179 near left Destrieux 30.
  const text = profile('cg', 'en');
  expect(text).toContain('Precuneus · right 14%');
  expect(text).toContain('Precuneus · left 5%');
});

test('a callosal segment distinguishes the two precentral gyri in French', () => {
  const text = profile('callosum', 'fr');
  expect(text).toContain('Gyrus précentral · gauche 36 %');
  expect(text).toContain('Gyrus précentral · droite 32 %');
});
