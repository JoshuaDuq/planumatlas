import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readModel } from './test-support.ts';
import type { Manifest } from '../../types/index.ts';
import { labelSources } from './label-sources.ts';

const manifest = readModel<Manifest>('cdmd/manifest.json');
const left = manifest.regions.find((r) => r.id === 'destrieux:left:29')!;

test('a label cites its primary source, including teaching-set constituents', () => {
  assert.deepEqual(labelSources(manifest, left), [
    'https://doi.org/10.1016/j.neuroimage.2010.06.010',
  ]);
  const teaching = (source: string) =>
    manifest.regions.find((r) => r.atlas === 'learning' && r.source_atlas === source)!;
  assert.deepEqual(labelSources(manifest, teaching('nextbrain')), [
    'https://doi.org/10.1038/s41586-025-09708-2',
    'https://doi.org/10.1162/imag.a.1244',
  ]);
  assert.deepEqual(labelSources(manifest, teaching('aseg')), [
    'https://doi.org/10.1016/S0896-6273(02)00569-X',
  ]);
  assert.deepEqual(labelSources(manifest, teaching('cerebnet')), [
    'https://doi.org/10.1016/j.neuroimage.2022.119703',
  ]);
  assert.deepEqual(labelSources(manifest, { ...left, kind: 'non-region' }), []);
  assert.deepEqual(labelSources(manifest, { ...left, atlas: 'missing' }), []);
});
