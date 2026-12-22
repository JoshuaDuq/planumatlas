import type { CoordinateSpaces } from '../../types/index.ts';
import { byAxis } from './axes.ts';
import type { Coordinate } from './parse.ts';
import { nativeSpace } from './spaces.ts';

/** Well under a rendered pixel, well over a double's roundoff: a typed position comes back as typed. */
const DECIMALS = 9;

/**
 * The millimetres a reader is given for a point of the drawn brain, whose geometry, state and links are
 * in surface RAS. The MNI template is drawn scaled and shifted, so there they are its own millimetres,
 * through its published affine. On a person's brain they are the surface RAS millimetres themselves.
 */
export interface Readout {
  /** The millimetres are the MNI template's. */
  readonly mni: boolean;
  /** Surface RAS millimetres in one of the reader's. */
  readonly scale: number;
  point(ras: Readonly<Coordinate>): Coordinate;
  /** A plane's offset along its unit normal. */
  offset(ras: number, normal: Readonly<Coordinate>): number;
  /** `offset`, back to surface RAS. */
  toRas(offset: number, normal: Readonly<Coordinate>): number;
  /** An offset range; the template's ends on whole millimetres, inside the drawn range. */
  range(ras: readonly [number, number], normal: Readonly<Coordinate>): readonly [number, number];
}

const SURFACE_RAS: Readout = {
  mni: false,
  scale: 1,
  point: (ras) => [...ras],
  offset: (ras) => ras,
  toRas: (offset) => offset,
  range: (ras) => ras,
};

export function readoutOf(metadata: CoordinateSpaces | undefined): Readout {
  const native = nativeSpace(metadata);
  if (!native) return SURFACE_RAS;
  const { scale, template_to_surface_ras_mm: affine } = native;
  const shift = byAxis((axis) => affine[axis]![3]!);
  const along = (normal: Readonly<Coordinate>) =>
    normal[0] * shift[0] + normal[1] * shift[1] + normal[2] * shift[2];
  const shown = (value: number) => Number(value.toFixed(DECIMALS));
  const offset: Readout['offset'] = (ras, normal) => shown((ras - along(normal)) / scale);
  return {
    mni: true,
    scale,
    point: (ras) => byAxis((axis) => shown((ras[axis] - shift[axis]) / scale)),
    offset,
    toRas: (value, normal) => scale * value + along(normal),
    range: ([low, high], normal) => [
      Math.ceil(offset(low, normal)),
      Math.floor(offset(high, normal)),
    ],
  };
}
