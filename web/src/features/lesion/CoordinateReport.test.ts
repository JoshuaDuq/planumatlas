import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import type { CoordinateSpaces } from '../../lib/types/index.ts';
import CoordinateReport from './CoordinateReport.svelte';

test('the landing and both thalamic shares identify their sides at a midline MNI point', () => {
  const space = 'mni152nlin2009casym';
  const lesion = {
    sphere: { centre: [-0.45, 1.35, -11.25], radius: 5 },
    coordinate: { entered: [0, -16, 6], space },
    selectedTract: null,
    bundles: [],
    counted: { status: 'idle' },
    measured: {
      status: 'ready',
      measurement: {
        centre: { tissue: 'deep', region: 'aseg:right:49' },
        volume: 526,
        regions: new Map([
          ['aseg:left:10', { inside: 246, whole: 7460 }],
          ['aseg:right:49', { inside: 246, whole: 7117 }],
        ]),
        tissueOf: new Map([
          ['aseg:left:10', 'deep'],
          ['aseg:right:49', 'deep'],
        ]),
      },
    },
  } as unknown as LesionStore;
  const text = render(CoordinateReport, {
    props: {
      lesion,
      lang: 'en',
      anatomy: 'cdmd',
      spaces: { spaces: [{ id: space, label: 'MNI152NLin2009cAsym' }] } as CoordinateSpaces,
      atlases: [{ id: 'destrieux', name: 'Destrieux' }],
      networks: null,
      territories: null,
      julich: null,
      label: () => 'Thalamus',
      bundleName: String,
      networksOf: () => [],
    },
  }).body.replace(/<[^>]*>/g, '');
  expect(text).toContain('−0.45, +1.35, −11.25\u202fmm');
  expect(text).toContain('At that point: Deep grey · Thalamus · right');
  expect(text).toContain('Thalamus · left 246\u202fmm³');
  expect(text).toContain('Thalamus · right 246\u202fmm³');
});

// The nearest Julich-Brain voxel at x = −42.5001 is −43, but at −42.5 it is −42.
test('the reported MNI entry keeps the digits that determine the voxel', () => {
  const space = 'mni152nlin2009casym';
  const lesion = {
    sphere: { centre: [-38.7, 35.55, -11.25], radius: 5 },
    coordinate: { entered: [-42.5001, 22, 6], space },
  } as LesionStore;
  const props = {
    lesion,
    anatomy: 'cdmd',
    spaces: { spaces: [{ id: space, label: 'MNI152NLin2009cAsym' }] } as CoordinateSpaces,
    atlases: [{ id: 'destrieux', name: 'Destrieux' }],
    networks: null,
    territories: null,
    julich: null,
    label: String,
    bundleName: String,
    networksOf: () => [],
  };
  expect(render(CoordinateReport, { props: { ...props, lang: 'en' } }).body).toContain(
    '−42.5001, 22, 6\u202fmm',
  );
  const french = render(CoordinateReport, { props: { ...props, lang: 'fr' } }).body;
  expect(french).toContain('−42,5001\u202f; 22\u202f; 6\u202fmm');
  expect(french).toContain('−38,7\u202f; +35,55\u202f; −11,25\u202fmm');
});
