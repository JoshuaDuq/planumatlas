import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { TRACT_CATALOGS } from '../../lib/core/diffusion/catalogs.ts';
import { tractEnds } from '../../lib/core/diffusion/ends.ts';
import { tractRows } from '../../lib/core/tracts.ts';
import type { Language, Manifest } from '../../lib/types/index.ts';
import TractProfile from './TractProfile.svelte';

function profile(key: string, lang: Language) {
  const catalog = TRACT_CATALOGS.find((entry) => entry.id === 'cdmd-sub-013')!;
  const row = tractRows(catalog.bundles).find((entry) => entry.key === key)!;
  const { label } = createCatalog(readModel<Manifest>('cdmd/manifest.json'), lang);
  return render(TractProfile, {
    props: { row, ends: tractEnds(catalog)!, lang, label, tracts: { snapshot: () => [] } },
  })
    .body.replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ');
}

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
