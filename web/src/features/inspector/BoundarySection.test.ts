import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import type { BoundaryCertainty } from '../../lib/core/catalog/boundary-certainty.ts';
import type { Language, Region } from '../../lib/types/index.ts';
import BoundarySection from './BoundarySection.svelte';

const certainty = readRepoJson<BoundaryCertainty>('public/models/cdmd/boundary-certainty.json');

function section(id: string, lang: Language) {
  return render(BoundarySection, {
    props: {
      region: { id } as Region,
      lang,
      certainty,
      label: (name: string) => ({ name, group: '', code: null, aliases: [] }),
      onselect() {},
    },
  })
    .body.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

test('a soft boundary never reads as less than one third', () => {
  // Right centromedian nucleus, lateral division. 69/209 is firm, 17/51 is soft.
  const en = section('nextbrain:right:10396', 'en');
  expect(en).toMatch(/10454\s*, firm 33%/);
  expect(en).toMatch(/10425\s*, soft 33⅓%/);
  expect(section('nextbrain:right:10396', 'fr')).toMatch(/10425\s*, floue 33⅓ %/);
  // The right lateral pulvinar's 81/242 lies just above the cutoff.
  expect(section('nextbrain:right:10517', 'fr')).toMatch(/10458\s*, floue 33,5 %/);
});
