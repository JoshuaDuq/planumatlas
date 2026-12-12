import { expect, test } from 'vitest';
import { desikanParcel, scanOverlap } from './scan-overlap.ts';

test('unassigned cortex and corpus callosum are not Desikan-Killiany parcels', () => {
  const label = { kind: 'cortex', hemisphere: 'left' } as const;
  expect(desikanParcel({ ...label, source_label_id: 0, name: 'unknown' })).toBe(0);
  expect(desikanParcel({ ...label, source_label_id: 4, name: 'corpuscallosum' })).toBe(0);
  expect(desikanParcel({ ...label, source_label_id: 1, name: 'bankssts' })).toBe('left:1:bankssts');
});

// A 3³ LIA grid. Label 1 is present at the listed flat indices.
const volume = (...indices: number[]) => {
  const labels = new Uint16Array(27);
  for (const index of indices) labels[index] = 1;
  return labels;
};
const code = (value: number) => value;
const compare = (a: number[], b: number[], shift: number[]) =>
  scanOverlap(volume(...a), volume(...b), code, code, shift, 3)[1];

test('a shift in scanner RAS maps to −i, +k, −j on the conformed grid', () => {
  expect(compare([13], [12], [1, 0, 0])?.dice).toBe(1);
  expect(compare([13], [22], [0, 1, 0])?.dice).toBe(1);
  expect(compare([13], [10], [0, 0, 1])?.dice).toBe(1);
  expect(compare([13], [17], [-0.5, 0, -0.5])?.dice).toBe(0.25);
  expect(compare([13], [18], [0.5, 0.5, 0.5])?.dice).toBe(0.125);
});

test('a fractional intersection cannot wrap around a row or a plane', () => {
  expect(compare([12], [11], [0.5, 0, 0])?.dice).toBe(0);
  expect(compare([10], [7], [0, 0, 0.5])?.dice).toBe(0);
});

test('Dice counts every labelled voxel, including those outside the other grid', () => {
  expect(compare([0, 1], [0], [1, 0, 0])).toEqual({ mindsnap: 2, freesurfer: 1, dice: 2 / 3 });
  expect(compare([], [0], [0, 0, 0])).toEqual({ mindsnap: 0, freesurfer: 1, dice: 0 });
  expect(compare([0], [], [0, 0, 0])).toEqual({ mindsnap: 1, freesurfer: 0, dice: 0 });
  expect(compare([], [], [0, 0, 0])).toBeUndefined();
});
