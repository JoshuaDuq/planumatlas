import { describe, expect, test, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { freshMatrices } from './model/ray-batch.ts';
import { chooseSight, createSight } from './sight.ts';

describe('chooseSight', () => {
  const unasked = () => {
    throw new Error('asked for');
  };

  test('tries no other view once the heading shows more than two thirds: none can show 1.5 times that', () => {
    expect(chooseSight(['left'], 0.67, unasked, { view: 'right', share: unasked })).toEqual({
      view: null,
      medial: false,
    });
  });

  test('at two thirds, the whole medial face is still 1.5 times as much', () => {
    expect(chooseSight(['left'], 2 / 3, () => 0, { view: 'right', share: () => 1 })).toEqual({
      view: 'right',
      medial: true,
    });
  });
});

test('judging a view brings the model’s matrices up to date once for all its rays', () => {
  const group = new Group();
  const walks = vi.spyOn(group, 'updateMatrixWorld');
  const intersect = vi.fn(() => {
    freshMatrices(group);
    return null;
  });
  const sightFrom = createSight({ intersect });
  const eye = new Vector3(0, 0, 5);
  expect(sightFrom(eye, new Map([['a', [new Mesh(new BoxGeometry())]]])).get('a')).toBe(1);
  expect(intersect.mock.calls.length).toBeGreaterThan(1);
  expect(walks).toHaveBeenCalledTimes(1);
});
