import type { Paint, Region, Rgb } from '../../types/index.ts';
import { FINDING_COLORS } from '../clinical/catalog.ts';

/** A finding whose most-reached cited region is less than this share inside the lesion is folded away. */
export const SLIGHT_SHARE = 0.01;

type Side = 'left' | 'right';

interface Finding {
  id: string;
  laterality: 'left' | 'right' | 'bilateral' | 'either';
  both_sides_injured?: true;
  mappings: readonly { region: string }[];
}

export interface Reach {
  region: string;
  /** mm³ of the region inside the lesion, and the region's whole size. */
  inside: number;
  whole: number;
  share: number;
}

export interface RankedFinding<F extends Finding = Finding> {
  association: F;
  /** The cited regions the lesion reaches, largest share first. */
  reached: Reach[];
  /** How many regions the finding cites in all. */
  cited: number;
  /** The largest share of a cited region inside the lesion. */
  share: number;
  /** A bilateral finding the lesion reaches on this side only, midline aside; null otherwise. */
  oneSide: Side | null;
  /** The lesion is on one side, and every patient behind the finding was injured on both. */
  needsBothSides: boolean;
}

const sideOf = (region: string): string => region.split(':')[1]!;
const isSide = (side: string): side is Side => side === 'left' || side === 'right';

/** Each region built from several labels (CA1 from its layers, a teaching structure), with those labels. */
export const structureLabels = (
  regions: Iterable<Pick<Region, 'id' | 'constituent_regions'>>,
): Map<string, readonly string[]> =>
  new Map(
    [...regions].flatMap(({ id, constituent_regions: labels }) =>
      labels ? [[id, labels] as const] : [],
    ),
  );

/**
 * What the lesion reaches, with each structure measured over all its labels. A label on no voxel of
 * the cut has no size.
 */
export function withStructures(
  regions: ReadonlyMap<string, { inside: number; whole: number }>,
  sizes: ReadonlyMap<string, number>,
  structures: ReadonlyMap<string, readonly string[]>,
): Map<string, { inside: number; whole: number }> {
  const measured = new Map(regions);
  for (const [structure, labels] of structures) {
    const inside = labels.reduce((sum, label) => sum + (regions.get(label)?.inside ?? 0), 0);
    const whole = labels.reduce((sum, label) => sum + (sizes.get(label) ?? 0), 0);
    if (inside > 0) measured.set(structure, { inside, whole });
  }
  return measured;
}

/**
 * The hemispheres the lesion's labelled regions lie in. A side whose largest region inside is under 1%
 * of the lesion's largest is only grazed, and left out. The arterial atlas does not count: it crosses
 * the midline by a voxel or two.
 */
export function reachedSides(
  regions: ReadonlyMap<string, { inside: number }>,
): Set<'left' | 'right'> {
  const largest = { left: 0, right: 0 };
  for (const [id, { inside }] of regions) {
    const side = sideOf(id);
    if (!id.startsWith('arterial:') && isSide(side))
      largest[side] = Math.max(largest[side], inside);
  }
  const floor = SLIGHT_SHARE * Math.max(largest.left, largest.right);
  return new Set(
    (['left', 'right'] as const).filter((side) => largest[side] > 0 && largest[side] >= floor),
  );
}

/** The findings no lesion can reach: they cite no region, or none the label volumes hold. */
export function unreachable<F extends Pick<Finding, 'mappings'>>(
  associations: readonly F[],
  sizes: ReadonlyMap<string, number>,
  structures: ReadonlyMap<string, readonly string[]>,
): F[] {
  const measured = (region: string) =>
    [region, ...(structures.get(region) ?? [])].some((id) => sizes.get(id));
  return associations.filter(({ mappings }) => !mappings.some(({ region }) => measured(region)));
}

/**
 * The findings that cite a region the lesion reaches, ranked by how much of a cited region lies
 * inside it, those that a lesion on one side does not match last. Overlap with a cited region is all this says: it predicts no deficit.
 */
export function rankFindings<F extends Finding>(
  associations: readonly F[],
  regions: ReadonlyMap<string, { inside: number; whole: number }>,
): { shown: RankedFinding<F>[]; slight: RankedFinding<F>[] } {
  const ranked: RankedFinding<F>[] = [];
  const lesioned = reachedSides(regions);
  for (const association of associations) {
    const reached = association.mappings
      .flatMap(({ region }) => {
        const measured = regions.get(region);
        return measured ? [{ region, ...measured, share: measured.inside / measured.whole }] : [];
      })
      .sort((a, b) => b.share - a.share);
    if (!reached.length) continue;
    // A midline region (the callosum) is on neither side.
    const sidesOf = (ids: readonly { region: string }[]) =>
      new Set(ids.map(({ region }) => sideOf(region)).filter(isSide));
    const sides = new Set([...sidesOf(reached)].filter((side) => lesioned.has(side)));
    const oneSide =
      association.laterality === 'bilateral' &&
      sidesOf(association.mappings).size === 2 &&
      sides.size === 1
        ? [...sides][0]!
        : null;
    ranked.push({
      association,
      reached,
      cited: association.mappings.length,
      share: reached[0]!.share,
      oneSide,
      needsBothSides:
        association.both_sides_injured === true && (lesioned.size === 1 || oneSide !== null),
    });
  }
  ranked.sort((a, b) => Number(a.needsBothSides) - Number(b.needsBothSides) || b.share - a.share);
  return {
    shown: ranked.filter((row) => row.share >= SLIGHT_SHARE),
    slight: ranked.filter((row) => row.share < SLIGHT_SHARE),
  };
}

/**
 * The shown findings on the brain, as the Deficits view paints one deficit: the leading findings take
 * the finding colours in rank order, and each region the colour of the first one that cites it. The
 * findings past the palette are listed uncoloured. `key` names the placement, so a new one repaints.
 */
export function findingsPaint<F extends Finding>(
  shown: readonly RankedFinding<F>[],
  key: string,
): { findings: { finding: RankedFinding<F>; color: Rgb | null }[]; paint: Paint } {
  const colors = new Map<string, Rgb>();
  const findings = shown.map((finding, index) => {
    const color = FINDING_COLORS[index] ?? null;
    if (color) {
      for (const { region } of finding.association.mappings)
        if (!colors.has(region)) colors.set(region, color);
    }
    return { finding, color };
  });
  return { findings, paint: { id: `lesion:${key}`, colors } };
}
