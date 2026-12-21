import { describe, expect, test } from 'vitest';
import type { Circuit } from '../../lib/core/learning/catalog.ts';
import {
  landmarkTotal,
  overlappedLandmarks,
  relatedCircuits,
  relatedLandmarks,
} from './circuits-view.ts';

/** A circuit with these landmark regions; the panel reads nothing else of it here. */
const circuit = (id: string, ...regions: string[]) =>
  ({ id, steps: regions.map((region) => ({ region })) }) as unknown as Circuit;

const circuits = [
  circuit('vision', 'chiasm', 'thalamus', 'cortex'),
  circuit('memory', 'hippocampus', 'thalamus'),
  circuit('hearing', 'cochlear-nucleus'),
];

describe('landmarkTotal', () => {
  test('is the sum of every circuit’s steps, not the number of circuits', () => {
    expect(landmarkTotal(circuits)).toBe(6);
    expect(landmarkTotal([])).toBe(0);
  });
});

describe('relatedLandmarks', () => {
  test('finds every step of every circuit on one of the regions, in catalogue order', () => {
    const found = relatedLandmarks(circuits, new Set(['thalamus']));
    expect(found.map(({ circuit: { id }, index }) => [id, index])).toEqual([
      ['vision', 1],
      ['memory', 1],
    ]);
  });

  test('a region and what holds it or is part of it each match their own step', () => {
    const found = relatedLandmarks(circuits, new Set(['hippocampus', 'chiasm', 'unrelated']));
    expect(found.map(({ circuit: { id }, index }) => [id, index])).toEqual([
      ['vision', 0],
      ['memory', 0],
    ]);
  });

  test('a region in no circuit has none', () => {
    expect(relatedLandmarks(circuits, new Set(['cerebellum']))).toEqual([]);
    expect(relatedLandmarks(circuits, new Set())).toEqual([]);
  });
});

describe('overlappedLandmarks', () => {
  const overlaps = {
    landmarks: {
      gyrus: [
        ['thalamus', 0.4, 0.1],
        ['cortex', 0.1, 0.7],
      ],
    },
  } as const;

  test('finds every step whose landmark the region overlaps, with both shares', () => {
    expect(
      overlappedLandmarks(circuits, overlaps, 'gyrus', new Set(['gyrus'])).map(
        ({ circuit: { id }, index, held, within }) => [id, index, held, within],
      ),
    ).toEqual([
      ['vision', 1, 0.4, 0.1],
      ['vision', 2, 0.1, 0.7],
      ['memory', 1, 0.4, 0.1],
    ]);
    expect(overlappedLandmarks(circuits, overlaps, 'sulcus', new Set())).toEqual([]);
  });

  test('leaves out a landmark already linked directly', () => {
    expect(
      overlappedLandmarks(circuits, overlaps, 'gyrus', new Set(['thalamus'])).map(
        ({ circuit: { id }, index }) => [id, index],
      ),
    ).toEqual([['vision', 2]]);
  });
});

test('relatedCircuits gives each circuit once, its direct landmarks first', () => {
  const [vision, memory] = circuits as [Circuit, Circuit];
  const near = { circuit: vision, index: 0, held: 0.4, within: 0.1 };
  const far = { circuit: memory, index: 1, held: 0.4, within: 0.1 };
  expect(relatedCircuits([{ circuit: vision, index: 2 }], [near, far])).toEqual([
    {
      circuit: vision,
      landmarks: [
        { index: 2, overlap: null },
        { index: 0, overlap: near },
      ],
    },
    { circuit: memory, landmarks: [{ index: 1, overlap: far }] },
  ]);
});
