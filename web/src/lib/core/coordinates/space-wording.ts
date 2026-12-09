import type { CoordinateSpaces, Language } from '../../types/index.ts';
import { scanCopy, t } from '../i18n/index.ts';
import { UNSTATED, scannerSpace } from './spaces.ts';

/**
 * The spaces Coordinate and Overlay offer: each published template, then a template not stated. The
 * reader's scan has its own space alone, so one option and nothing to choose.
 */
export function spaceOptions(spaces: CoordinateSpaces, lang: Language) {
  const own = scannerSpace(spaces);
  if (own) return [{ value: UNSTATED, label: scanCopy(lang).space, title: own.description }];
  return [
    ...spaces.spaces.map(({ id, label, description }) => ({
      value: id,
      label,
      title: description,
    })),
    { value: UNSTATED, label: t(lang, 'coordinate').unstated },
  ];
}

/** Overlay's wording; on the reader's scan, a map is in the scan's own space, not a template. */
export function overlayWording(lang: Language, spaces: CoordinateSpaces) {
  const copy = t(lang, 'overlay');
  if (!scannerSpace(spaces)) return copy;
  const { outside, caption: _caption, ...own } = scanCopy(lang).overlay;
  return { ...copy, ...own, reasons: { ...copy.reasons, outside } };
}

/** Coordinate's wording; on the reader's scan, a coordinate is in scanner millimetres. */
export function coordinateWording(lang: Language, spaces: CoordinateSpaces) {
  const copy = t(lang, 'coordinate');
  return scannerSpace(spaces) ? { ...copy, ...scanCopy(lang).coordinate } : copy;
}
