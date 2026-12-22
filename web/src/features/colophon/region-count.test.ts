import assert from 'node:assert/strict';
import { test } from 'vitest';
import { regionCountText } from './region-count.ts';

const ready = {
  tracts: null,
  status: 'ready' as const,
  progress: null,
  choosing: false,
};

test('nothing is counted at rest', () => {
  assert.equal(regionCountText('en', ready), '');
});

test('tracts mode names its bundles, whatever is loading', () => {
  assert.equal(
    regionCountText('en', { ...ready, tracts: '72 bundles', status: 'switching' }),
    '72 bundles',
  );
});

test('a download the data bar does not show is counted here; one it shows is not', () => {
  const switching = {
    ...ready,
    status: 'switching' as const,
    progress: { loaded: 1, total: 4 },
  };
  assert.match(regionCountText('en', switching), /25/);
  assert.equal(regionCountText('en', { ...switching, choosing: true }), '');
});
