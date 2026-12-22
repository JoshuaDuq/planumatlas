import { expect, test } from 'vitest';
import cdmd from '../../../../../public/models/cdmd/manifest.json' with { type: 'json' };
import mni152 from '../../../../../public/models/mni152/manifest.json' with { type: 'json' };
import type { CoordinateSpaces } from '../../types/index.ts';
import { readoutOf } from './readout.ts';
import { nativeSpace, placeNative } from './spaces.ts';

const template = mni152.coordinate_spaces as unknown as CoordinateSpaces;
const readout = readoutOf(template);
const oblique = [0.5, Math.sqrt(0.5), 0.5] as const;

test('a point of the template reads as the MNI millimetres a coordinate typed there is placed from', () => {
  const native = nativeSpace(template)!;
  // The published affine is one scale and a shift, which an offset along a normal relies on.
  expect(native.template_to_surface_ras_mm.slice(0, 3).map((row) => row.slice(0, 3))).toEqual([
    [native.scale, 0, 0],
    [0, native.scale, 0],
    [0, 0, native.scale],
  ]);
  for (const point of [
    [-42, 22, 6],
    [38.5, -61.25, -20],
    [0, 0, 0],
  ] as const) {
    expect(readout.point(placeNative(native, point)!)).toEqual(point);
  }
  expect(readout.mni).toBe(true);
});

test('a position typed on the template comes back as typed, on every plane', () => {
  for (const normal of [[1, 0, 0], [0, 1, 0], [0, 0, 1], oblique] as const) {
    for (let tenth = -900; tenth <= 900; tenth++) {
      const typed = tenth / 10;
      const back = readout.offset(readout.toRas(typed, normal), normal);
      if (back !== typed) throw new Error(`${typed} came back as ${back} along ${normal}`);
    }
  }
});

test('a range ends on whole MNI millimetres inside the drawn one', () => {
  for (const normal of [[1, 0, 0], [0, 1, 0], [0, 0, 1], oblique] as const) {
    const [low, high] = readout.range([-128, 128], normal);
    expect(Number.isInteger(low) && Number.isInteger(high)).toBe(true);
    expect(readout.toRas(low, normal)).toBeGreaterThanOrEqual(-128);
    expect(readout.toRas(high, normal)).toBeLessThanOrEqual(128);
    expect(readout.toRas(low - 1, normal)).toBeLessThan(-128);
    expect(readout.toRas(high + 1, normal)).toBeGreaterThan(128);
  }
});

test('a person’s brain and a scan read in surface RAS, unchanged', () => {
  for (const spaces of [cdmd.coordinate_spaces as unknown as CoordinateSpaces, undefined]) {
    const own = readoutOf(spaces);
    expect(own.mni).toBe(false);
    expect(own.point([1.25, -2, 3])).toEqual([1.25, -2, 3]);
    expect(own.offset(own.toRas(-12.34, oblique), oblique)).toBe(-12.34);
    expect(own.range([-128, 128], oblique)).toEqual([-128, 128]);
  }
});
