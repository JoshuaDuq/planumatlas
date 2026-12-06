// One progress figure across the scan's stages, for the masthead and the Subject list.
import type { ScanProgress, ScanStage } from './scan.ts';

/** Each stage's rough seconds on a recent laptop, which weigh it in the figure. */
const SECONDS: Record<ScanStage, number> = {
  reading: 1,
  segmenting: 10,
  fitting: 8,
  registering: 100,
  building: 4,
};

/** The stages a scan runs: TopoFit's fit where WebGPU is, then the registration where its tools are. */
export function scanStages(fits: boolean, registers: boolean): ScanStage[] {
  return [
    'reading',
    'segmenting',
    ...(fits ? (['fitting'] as const) : []),
    ...(fits && registers ? (['registering'] as const) : []),
    'building',
  ];
}

/**
 * How far the whole scan has run, 0 to 0.99 (it is whole once open): the stages before this one, then
 * its own fraction. A step that reports nothing until it ends (a stage without a fraction, or one
 * with an `until`) counts up with the `seconds` since it began against its rough time, held under
 * 90% of the step.
 */
export function scanShare(
  stages: readonly ScanStage[],
  { stage, fraction, until }: ScanProgress,
  seconds: number,
): number {
  const at = stages.indexOf(stage);
  if (at < 0) throw new Error(`${stage} is not a stage of this scan`);
  const weigh = (list: readonly ScanStage[]) => list.reduce((sum, s) => sum + SECONDS[s], 0);
  const from = fraction ?? 0;
  const step = fraction === null ? 1 : until === undefined ? 0 : until - from;
  const own = step > 0 ? from + step * Math.min(seconds / (SECONDS[stage] * step), 0.9) : from;
  return Math.min((weigh(stages.slice(0, at)) + own * SECONDS[stage]) / weigh(stages), 0.99);
}
