import { stageLocalFiles } from '../../assets/local-anatomy.ts';
import { builtBy, openScan } from '../add-folder.ts';
import type { NextbrainInput } from './build.ts';
import type { NextbrainFolder } from './folder.ts';
import { withNextbrain, withoutNextbrain, type NextbrainLevel } from './level.ts';

/**
 * Reads a NextBrain folder as a level of the open scan (build.ts, in a worker) and stages the scan's
 * files with it for the app's next opening, in place of any level added before. A build of the same
 * scan staged meanwhile (its lobules, its registered atlases) takes it too. False where nothing was
 * staged: `signal` aborted, or another scan took the open one's place meanwhile.
 */
export async function placeNextbrain(
  folder: NextbrainFolder,
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<boolean> {
  const scan = openScan('nextbrainScan');
  const [left, right, lut, outlines] = await Promise.all([
    folder.left.arrayBuffer(),
    folder.right.arrayBuffer(),
    folder.lut.text(),
    folder.outlines.arrayBuffer(),
  ]);
  // The worker gets copies: the scan's own files stay served.
  const [volumes, labels] = [scan.volumes.slice(0), scan.labels.slice(0)];
  if (signal.aborted) return false;
  const input: NextbrainInput = { left, right, lut, outlines, volumes, labels };
  const built = await builtBy<{ level: NextbrainLevel }>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    input,
    [left, right, outlines, volumes, labels],
    onProgress,
    signal,
  );
  const now = built && scan.now();
  if (!now) return false;
  stageLocalFiles(withNextbrain(withoutNextbrain(now), built.level));
  return true;
}
