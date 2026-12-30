// One progress figure across the scan's stages, for the masthead and the Subject list.
import type { ScanProgress, ScanStage } from './scan.ts';

/** Each stage's rough seconds on a recent laptop, which weigh it in the figure. */
const SECONDS: Record<ScanStage, number> = {
  reading: 1,
  segmenting: 10,
  outlining: 12,
  fitting: 8,
  registering: 260,
  building: 4,
  lobules: 8,
  measuring: 3,
};

/**
 * The stages a scan runs: a lesion's outline where the reader asked for one, TopoFit's fit where
 * WebGPU is and a licence is loaded, then the registration where its tools are, and the cerebellar
 * lobules where WebGPU is. The lobules run once the scan opens: beside the registration, or after the
 * building.
 */
export function scanStages(
  webGpu: boolean,
  licensed: boolean,
  registers: boolean,
  outlines = false,
): ScanStage[] {
  const fits = webGpu && licensed;
  return [
    'reading',
    'segmenting',
    ...(outlines ? (['outlining'] as const) : []),
    ...(fits ? (['fitting'] as const) : []),
    ...(fits && registers ? (['registering', 'lobules'] as const) : []),
    'building',
    ...(webGpu && !(fits && registers) ? (['lobules'] as const) : []),
  ];
}

/**
 * A FreeSurfer subject's folder is read and built, then measured once open: nothing is segmented,
 * fitted or registered.
 */
export const SUBJECT_STAGES: readonly ScanStage[] = ['reading', 'building', 'measuring'];

/**
 * How much of a step that reports nothing until it ends is counted, `ratio` being the time it has run
 * over the time expected of it: evenly to 80% over the expected time, then ever more slowly toward
 * 97%. A step on a slower device than the rough times were set on still moves, and none reads whole
 * before it ends.
 */
function paced(ratio: number): number {
  return ratio <= 1 ? 0.8 * ratio : 0.8 + 0.17 * (1 - Math.exp(-1.5 * (ratio - 1)));
}

/**
 * How far the whole scan has run, 0 to 0.99 (it is whole once open): the stages before this one, then
 * its own fraction. A step that reports nothing until it ends (a stage without a fraction, or one
 * with an `until`) counts up with the `seconds` since it began (`paced`) against the time expected
 * of it: `expect` where the worker timed a like step on this device, else its share of the stage's
 * rough time.
 */
export function scanShare(
  stages: readonly ScanStage[],
  { stage, fraction, until, expect }: ScanProgress,
  seconds: number,
): number {
  const at = stages.indexOf(stage);
  if (at < 0) throw new Error(`${stage} is not a stage of this scan`);
  const weigh = (list: readonly ScanStage[]) => list.reduce((sum, s) => sum + SECONDS[s], 0);
  const from = fraction ?? 0;
  const step = fraction === null ? 1 : until === undefined ? 0 : until - from;
  const own = step > 0 ? from + step * paced(seconds / (expect || SECONDS[stage] * step)) : from;
  return Math.min((weigh(stages.slice(0, at)) + own * SECONDS[stage]) / weigh(stages), 0.99);
}
