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
 * How far the whole scan has run, 0 to 0.99 (it is whole once open): the stages before this one,
 * then its own fraction or, where it has none, its `seconds` so far against its rough time, held
 * under 90%.
 */
export function scanShare(
  stages: readonly ScanStage[],
  { stage, fraction }: ScanProgress,
  seconds: number,
): number {
  const at = stages.indexOf(stage);
  if (at < 0) throw new Error(`${stage} is not a stage of this scan`);
  const weigh = (list: readonly ScanStage[]) => list.reduce((sum, s) => sum + SECONDS[s], 0);
  const own = fraction ?? Math.min(seconds / SECONDS[stage], 0.9);
  return Math.min((weigh(stages.slice(0, at)) + own * SECONDS[stage]) / weigh(stages), 0.99);
}
