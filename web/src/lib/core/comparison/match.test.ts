import assert from 'node:assert/strict';
import { test } from 'vitest';
import { bestParcels, matchFigure } from './match.ts';

test('slivers remain distinct from zero and perfect agreement in both languages', () => {
  assert.equal(matchFigure(0.00001, 'dice', 'en'), '<0.001');
  assert.equal(matchFigure(0.99999, 'percent', 'fr'), '>99,9');
  assert.equal(matchFigure(1, 'dice', 'fr'), '1,000');
  assert.equal(matchFigure(0, 'percent', 'en'), '0.0');
  assert.equal(matchFigure(0.5476, 'percent', 'en'), '54.8');
});

function parcel(regionId: string, areaMm2: number, wholeMm2: number) {
  return {
    regionId,
    areaMm2,
    wholeMm2,
    inside: areaMm2 / wholeMm2,
    fraction: areaMm2 / 100,
    meshId: regionId,
  };
}

test('the largest intersection, most contained parcel and best single Dice can all differ', () => {
  const choices = [parcel('large', 45, 600), parcel('tiny', 3, 3), parcel('middle', 32, 48)];
  assert.deepEqual(bestParcels(100, choices), { single: ['middle'], set: ['tiny', 'middle'] });
  assert.deepEqual(
    choices.map((p) => p.regionId),
    ['large', 'tiny', 'middle'],
  );
});

test('equal scores keep the smaller set, even when a tie is an exact threshold', () => {
  // 2 × 50 / 200 = 2 × 60 / 240.
  assert.deepEqual(bestParcels(100, [parcel('b', 10, 40), parcel('a', 50, 100)]), {
    set: ['a'],
    single: ['a'],
  });
  assert.deepEqual(bestParcels(100, []), { set: [], single: [] });
});

test('prefix optimum agrees with all subsets for small partitions, including ties and gaps', () => {
  for (const a of [1, 5, 45, 150]) {
    for (const b of [3, 8, 27, 200]) {
      const parcels = [
        parcel('a', 1, a),
        parcel('b', 3, b),
        parcel('c', 25, 60),
        parcel('d', 12, 12),
        parcel('e', 40, 400),
      ];
      let best = 0;
      let single = 0;
      let fewest = Infinity;
      function score(ids: string[]) {
        const rows = parcels.filter((p) => ids.includes(p.regionId));
        return (
          (2 * rows.reduce((sum, p) => sum + p.areaMm2, 0)) /
          (100 + rows.reduce((sum, p) => sum + p.wholeMm2, 0))
        );
      }
      for (let mask = 1; mask < 2 ** parcels.length; mask++) {
        const ids = parcels.filter((_, i) => mask & (1 << i)).map((p) => p.regionId);
        const value = score(ids);
        if (ids.length === 1) single = Math.max(single, value);
        if (value > best || (value === best && ids.length < fewest)) {
          best = value;
          fewest = ids.length;
        }
      }
      const result = bestParcels(100, parcels);
      assert.equal(score(result.set), best);
      assert.equal(result.set.length, fewest);
      assert.equal(score(result.single), single);
    }
  }
});
