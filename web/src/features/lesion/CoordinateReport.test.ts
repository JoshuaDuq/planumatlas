import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import type { CoordinateSpaces } from '../../lib/types/index.ts';
import CoordinateReport from './CoordinateReport.svelte';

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
  expect(render(CoordinateReport, { props: { ...props, lang: 'fr' } }).body).toContain(
    '−42,5001\u202f; 22\u202f; 6\u202fmm',
  );
});
