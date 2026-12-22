import * as popover from '../i18n/areas/overlayPopover.ts';
import { scanCopy, t } from '../i18n/index.ts';
import type { CoordinateSpaces, Language } from '../../types/index.ts';
import { refusedNote } from './space-wording.ts';
import { inScannerSpace, scannerSpace } from './spaces.ts';

/**
 * The Overlay popover's wording for a map in `space`; on the reader's scan, its own space is scanner
 * millimetres. A module of its own, so it loads with the popover (BUILD-15).
 */
export function overlayWording(lang: Language, spaces: CoordinateSpaces, space: string) {
  const copy = { ...t(lang, 'overlay'), ...(lang === 'fr' ? popover.fr : popover.en) };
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
