import type { Language, LoadProgress, LoadStatus } from '../../lib/types/index.ts';
import { loadingText } from '../../lib/core/panels/header.ts';

/**
 * The status bar's count (ui/chrome/header.js:538-541). Tracts mode names its bundles; elsewhere it
 * is empty but for a download the masthead's data bar is not already showing (`choosing`: a field of
 * the data bar holds a pending choice).
 */
export function regionCountText(
  lang: Language,
  {
    tracts,
    status,
    progress,
    choosing,
  }: {
    tracts: string | null;
    status: LoadStatus;
    progress: LoadProgress | null;
    choosing: boolean;
  },
): string {
  if (tracts !== null) return tracts;
  if (status === 'switching' && !choosing) return loadingText(lang, progress);
  return '';
}
