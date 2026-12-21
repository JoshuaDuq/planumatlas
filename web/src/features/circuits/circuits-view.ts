// What the Circuits panel says, as plain data (viewer/ui/panels/circuits.js:150-165, 229-257). The
// components only draw it. `stepProgress` and `stepperTargets` are C5's (lib/core/panels/circuits.ts).
import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
import type { Circuit } from '../../lib/core/learning/catalog.ts';

/** The list's foot line counts landmarks as the rows count them: the sum of every circuit's steps. */
export function landmarkTotal(circuits: readonly Pick<Circuit, 'steps'>[]): number {
  return circuits.reduce((total, circuit) => total + circuit.steps.length, 0);
}

/** One landmark of a circuit, by its place in that circuit. */
export interface RelatedLandmark {
  circuit: Circuit;
  index: number;
}

/**
 * Outside a lesson, a region that is, holds or lies in a landmark links to that step of each
 * circuit. `regions` is the region with what holds or contains it (`involved`).
 */
export function relatedLandmarks(
  circuits: readonly Circuit[],
  regions: ReadonlySet<string>,
): RelatedLandmark[] {
  return circuits.flatMap((circuit) =>
    circuit.steps.flatMap((step, index) => (regions.has(step.region) ? [{ circuit, index }] : [])),
  );
}

/** A landmark of another atlas that a region overlaps: the share of the landmark it holds, and its own share in it. */
export interface OverlappedLandmark extends RelatedLandmark {
  held: number;
  within: number;
}

/** The steps whose landmark `region` overlaps, but for those `linked` already leads to directly. */
export function overlappedLandmarks(
  circuits: readonly Circuit[],
  overlaps: Pick<RegionOverlaps, 'landmarks'>,
  region: string,
  linked: ReadonlySet<string>,
): OverlappedLandmark[] {
  const reached = new Map(
    (overlaps.landmarks[region] ?? []).map(([landmark, held, within]) => [
      landmark,
      { held, within },
    ]),
  );
  return circuits.flatMap((circuit) =>
    circuit.steps.flatMap((step, index) => {
      const overlap = linked.has(step.region) ? undefined : reached.get(step.region);
      return overlap ? [{ circuit, index, ...overlap }] : [];
    }),
  );
}

/** A circuit's row or rows under a region: its directly linked landmarks, then those overlapped. */
export interface RelatedCircuit {
  circuit: Circuit;
  landmarks: { index: number; overlap: OverlappedLandmark | null }[];
}

/** One entry per circuit, so its title never repeats down the list. */
export function relatedCircuits(
  direct: readonly RelatedLandmark[],
  overlapped: readonly OverlappedLandmark[],
): RelatedCircuit[] {
  const groups = new Map<string, RelatedCircuit>();
  const add = ({ circuit, index }: RelatedLandmark, overlap: OverlappedLandmark | null) => {
    if (!groups.has(circuit.id)) groups.set(circuit.id, { circuit, landmarks: [] });
    groups.get(circuit.id)!.landmarks.push({ index, overlap });
  };
  for (const landmark of direct) add(landmark, null);
  for (const landmark of overlapped) add(landmark, landmark);
  return [...groups.values()];
}
