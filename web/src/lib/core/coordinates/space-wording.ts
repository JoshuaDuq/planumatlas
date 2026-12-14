import type { CoordinateSpaces, Language, WarpRefusal } from '../../types/index.ts';
import { decimal, grouped, withUnit } from '../format.ts';
import { scanCopy, t } from '../i18n/index.ts';
import { UNSTATED, inScannerSpace, scannerSpace } from './spaces.ts';

/** A share as a percentage to at most two decimals: 0.9995 is 99.95 %, 0.98 is 98 %. */
export const share = (fraction: number, lang: Language): string =>
  withUnit(decimal(fraction * 100, 2, lang, { trim: true }), '%', lang);

/**
 * The spaces Coordinate and Overlay offer: each published template, then a template not stated. The
 * reader's scan offers its own space first, then the template its FreeSurfer folder registered to.
 */
export function spaceOptions(spaces: CoordinateSpaces, lang: Language) {
  const own = scannerSpace(spaces);
  const templates = spaces.spaces
    .filter(({ native }) => !own || !native)
    .map(({ id, label, description }) => ({ value: id, label, title: description }));
  if (own) {
    return [{ value: UNSTATED, label: scanCopy(lang).space, title: own.description }, ...templates];
  }
  return [...templates, { value: UNSTATED, label: t(lang, 'coordinate').unstated }];
}

/** Why a FreeSurfer folder's warp to MNI was not read, as one sentence. */
export function warpRefusal(lang: Language, refusal: WarpRefusal): string {
  const copy = scanCopy(lang).warp;
  const reason =
    refusal.reason === 'header'
      ? copy.header(refusal.field)
      : refusal.reason === 'crop'
        ? copy.crop(grouped(refusal.voxels))
        : refusal.reason === 'folded'
          ? copy.folded(grouped(refusal.cells))
          : refusal.reason === 'hemispheres'
            ? copy.hemispheres(share(refusal.agreement, lang), share(refusal.mark, lang))
            : copy[refusal.reason];
  return copy.refused(reason);
}

/** A sentence after a scan's own note: why its folder's warp to MNI was refused, if it was. */
const refusedNote = (lang: Language, spaces: CoordinateSpaces) =>
  spaces.warp_refused ? ` ${warpRefusal(lang, spaces.warp_refused)}` : '';

/** Overlay's wording for a map in `space`; on the reader's scan, its own space is scanner millimetres. */
export function overlayWording(lang: Language, spaces: CoordinateSpaces, space: string) {
  const copy = t(lang, 'overlay');
  if (!scannerSpace(spaces)) return copy;
  const scan = scanCopy(lang);
  const intro =
    (spaces.spaces.length > 1 ? scan.template.overlayIntro : scan.overlay.intro) +
    refusedNote(lang, spaces);
  if (!inScannerSpace(spaces, space)) {
    return { ...copy, space: scan.spaceChoice, intro, caveat: scan.template.overlayCaveat };
  }
  const { outside, caption: _caption, ...own } = scan.overlay;
  return { ...copy, ...own, space: scan.spaceChoice, intro, reasons: { ...copy.reasons, outside } };
}

/** Coordinate's wording for a coordinate in `space`; on the reader's scan, its own space is scanner millimetres. */
export function coordinateWording(lang: Language, spaces: CoordinateSpaces, space: string) {
  const copy = t(lang, 'coordinate');
  if (!scannerSpace(spaces)) return copy;
  const scan = scanCopy(lang);
  if (!inScannerSpace(spaces, space)) {
    const { note, outside, caveat } = scan.template;
    return { ...copy, space: scan.spaceChoice, note, outside, caveat };
  }
  return {
    ...copy,
    ...scan.coordinate,
    space: scan.spaceChoice,
    note: scan.coordinate.note + refusedNote(lang, spaces),
  };
}
