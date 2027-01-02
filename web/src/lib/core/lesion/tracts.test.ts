import assert from 'node:assert/strict';
import { test } from 'vitest';
import { lesionBundles } from './tracts.ts';

const bundles = [
  'af-left',
  'af-right',
  'slf-left',
  'slf-right',
  'slf1-left',
  'slf1-right',
  'cc-1',
  'callosum-1',
  'callosum-7',
  'mcp',
].map((id) => ({ id }));

test('takes the bundles of the sides the sphere reaches, the whole SLF beside its parts, and those whose id names no side but the whole callosum', () => {
  assert.deepEqual(lesionBundles(bundles, { centre: [-45, -25, 30], radius: 15 }), [
    'af-left',
    'slf-left',
    'slf1-left',
    'callosum-1',
    'callosum-7',
    'mcp',
  ]);
  assert.deepEqual(lesionBundles(bundles, { centre: [40, 0, 0], radius: 10 }), [
    'af-right',
    'slf-right',
    'slf1-right',
    'callosum-1',
    'callosum-7',
    'mcp',
  ]);
});

test('a bundle counts as far as it passes the midline, and no further', () => {
  const crossing = [
    { id: 'cst-left', past_midline_mm: 9.8 },
    { id: 'cst-right', past_midline_mm: 13 },
    { id: 'af-right' },
  ];
  const counted = (x: number) => lesionBundles(crossing, { centre: [x, -14, -40], radius: 3 });
  assert.deepEqual(counted(-4), ['cst-left', 'cst-right']);
  assert.deepEqual(counted(-15.9), ['cst-left', 'cst-right']);
  assert.deepEqual(counted(-16.1), ['cst-left']);
  assert.deepEqual(counted(12.7), ['cst-left', 'cst-right', 'af-right']);
  assert.deepEqual(counted(12.9), ['cst-right', 'af-right']);
});

test('a scan’s own tracts are counted on both sides', () => {
  const own = [
    { id: 'af-left', past_midline_mm: Infinity },
    { id: 'af-right', past_midline_mm: Infinity },
  ];
  assert.deepEqual(lesionBundles(own, { centre: [-45, -25, 30], radius: 3 }), [
    'af-left',
    'af-right',
  ]);
});

test('a sphere across the midline reaches both sides', () => {
  assert.deepEqual(lesionBundles(bundles, { centre: [-3, 0, 0], radius: 5 }), [
    'af-left',
    'af-right',
    'slf-left',
    'slf-right',
    'slf1-left',
    'slf1-right',
    'callosum-1',
    'callosum-7',
    'mcp',
  ]);
});
