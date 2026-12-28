import assert from 'node:assert/strict';
import { test } from 'node:test';
import { offsetInWords, sceneInWords, sectionInWords } from '../src/words.ts';

test('a distance is said from the first centre, where both sides agree', () => {
  // R, A, S millimetres, left then right.
  const from = [
    [-20, 0, 0],
    [20, 0, 0],
  ];
  const to = [
    [-30, 12, -6],
    [30, 11, -7],
  ];
  assert.equal(
    offsetInWords(from, to, true),
    'about 12 mm farther forward, 6 mm lower, 10 mm farther from the midline',
  );
  assert.equal(
    offsetInWords(to, from, true),
    'about 12 mm farther back, 6 mm higher, 10 mm nearer the midline',
  );
  assert.equal(offsetInWords(from, to, false), 'about 12 mm farther forward, 6 mm lower');
  // Forward on the left, back on the right.
  assert.equal(
    offsetInWords(
      from,
      [
        [-20, 5, 9],
        [20, -1, 9],
      ],
      true,
    ),
    'about 9 mm higher',
  );
  assert.equal(offsetInWords(from, [[-20, 3.9, 0], from[1]!], true), '');
});

test('the front of the brain is on the side of the picture where the camera puts it', () => {
  const of = (view: any, side: any) =>
    sceneInWords({ view, sides: [side], seeThrough: false } as any);
  assert.match(of('lateral', 'left'), /front of the brain at the left/);
  assert.match(of('lateral', 'right'), /front of the brain at the right/);
  assert.match(of('medial', 'left'), /front of the brain at the right/);
  assert.match(of('raised', 'right'), /from the right and above.*at the right/);
});

test('a sagittal section is said to run through its hemisphere, or near the midline', () => {
  const of = (at: number) => sectionInWords({ plane: 'sagittal', at } as any, true, [], []);
  assert.match(of(-25), /through the left hemisphere/);
  assert.match(of(25), /through the right hemisphere/);
  assert.match(of(-3), /near the midline/);
});

test('what the section misses is told apart from what it barely crosses', () => {
  const words = sectionInWords({ plane: 'axial', at: 0 } as any, true, ['Pons'], ['Fornix']);
  assert.match(words, /does not cross: Pons\. It barely crosses: Fornix\./);
});
