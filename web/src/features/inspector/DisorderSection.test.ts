import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import type { DisorderEffects } from '../../lib/core/catalog/disorder-effects.ts';
import type { Language, Manifest, Region } from '../../lib/types/index.ts';
import DisorderSection from './DisorderSection.svelte';

const disorders = readRepoJson<DisorderEffects>('public/models/cdmd/disorder-effects.json');

function section(
  id: string,
  lang: Language,
  painted = 'bipolar',
  units: Record<string, string> = {},
  manifest?: Manifest,
) {
  return render(DisorderSection, {
    props: {
      region: { id } as Region,
      lang,
      disorders,
      manifest,
      units,
      painted,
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

test('a row says when its estimate pools both sides and when the paper does not call it significant', () => {
  const thalamus = section('aseg:left:10', 'en');
  expect(thalamus).toContain(
    'smaller · bipolar I disorder · both sides together · not significant in the paper',
  );
  expect(thalamus).toMatch(/Parkinson’s disease\s+larger\s/);
  expect(section('aseg:right:49', 'en')).toMatch(
    /Parkinson’s disease\s+larger · not significant in the paper/,
  );
  expect(section('aseg:left:18', 'fr')).toContain('plus petit · tous âges · les deux côtés réunis');
});

test('the autism volumes are withheld with their reason, and its paint names no volume cohort there', () => {
  const thalamus = section('aseg:left:10', 'en', 'autism');
  expect(thalamus).toContain('Autism spectrum disorder: volumes withheld.');
  expect(thalamus).not.toContain('Median counts per region');
  const cortex = section('desikan:left:14', 'en', 'autism');
  expect(cortex).not.toContain('volumes withheld');
  // The source file exchanges the two counts.
  expect(cortex).toContain('were 976 patients and 1\u202f058 controls');
});

test('a painted disorder gives what its paper found beyond the table', () => {
  expect(section('desikan:left:14', 'en', 'adhd')).toContain(
    'cortical thickness differs in children only',
  );
  expect(section('desikan:left:14', 'en', 'parkinson')).toContain(
    'Bonferroni correction keeps 38 of the 68 regions. A 5% false discovery rate adds 15.',
  );
});

// FreeSurfer's aseg has one pallidum label, so ENIGMA's pallidal differences cover both segments.
test('a pallidal segment names the whole structure whose differences it shows', () => {
  const manifest = readRepoJson<Manifest>('public/models/cdmd/manifest.json');
  const units = { 'learning:left:pallidum-internal': 'aseg:left:13' };
  expect(section('learning:left:pallidum-internal', 'en', 'bipolar', units, manifest)).toContain(
    'takes the differences reported for the whole FreeSurfer structure “Globus pallidus”',
  );
  expect(section('learning:left:pallidum-internal', 'fr', 'bipolar', units, manifest)).toContain(
    'pour toute la structure FreeSurfer «\u00a0Globus pallidus\u00a0»',
  );
  expect(section('aseg:left:13', 'en', 'bipolar', units, manifest)).not.toContain(
    'teaching-set unit',
  );
});
