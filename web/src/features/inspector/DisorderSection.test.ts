import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import type { DisorderEffects } from '../../lib/core/catalog/disorder-effects.ts';
import type { Language, Region } from '../../lib/types/index.ts';
import DisorderSection from './DisorderSection.svelte';

const disorders = readRepoJson<DisorderEffects>('public/models/cdmd/disorder-effects.json');

function section(id: string, lang: Language) {
  return render(DisorderSection, {
    props: {
      region: { id } as Region,
      lang,
      disorders,
      units: {},
      painted: 'bipolar',
      onpaint: null,
      onrestore() {},
    },
  }).body.replace(/<[^>]*>/g, '');
}

test('the displayed sample counts are identified as regional medians', () => {
  // Table 1 gives 1,826 patients and 2,572 controls for this region, unlike the medians below.
  expect(section('desikan:left:14', 'en')).toContain(
    'Median counts per region were 1\u202f834 patients and 2\u202f574 controls',
  );
  expect(section('desikan:left:14', 'fr')).toContain(
    'Les effectifs médians par région étaient de 1\u202f834 patients et 2\u202f574 témoins',
  );
});

// ENIGMA adult bipolar disorder, Hibar et al. (PMID 28461699), Table 1.
test('a printed effect stays on the same side of the colour split as its swatch', () => {
  expect(disorders.d_scale.split).toBe(0.2);
  expect(section('desikan:left:14', 'en')).toContain('−0.199');
  expect(section('desikan:left:35', 'fr')).toContain('−0,198');
  expect(section('desikan:right:13', 'en')).toContain('−0.197');
});
