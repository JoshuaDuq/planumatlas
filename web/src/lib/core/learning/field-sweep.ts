import type { ManifestAnatomy, Retinotopy, VisualFieldDot } from '../../types/index.ts';
import { encodeCsv } from '../csv.ts';
import {
  territoryOf,
  VISUAL_AREAS,
  type VisualFieldTerritories,
  type HemisphereTerritories,
  type FieldHemisphere,
  type VisualArea,
} from './visual-field.ts';

export const SWEEP_AREAS = [...VISUAL_AREAS, 'all'] as const;
export const SWEEP_SIDES = ['left', 'right'] as const;
export type SweepAxis = 'horizontal' | 'vertical' | 'dot';
export type SweepArea = VisualArea | 'all';
export type SweepPoint = {
  dot: VisualFieldDot;
  distance: number;
  total: ReturnType<typeof territoryOf>;
  beyond: ReturnType<typeof territoryOf>;
};

export const STEPS_PER_SIDE = 4;

export function sweepPositions(dot: VisualFieldDot, axis: SweepAxis, extent: number) {
  const length = Math.hypot(dot.x, dot.y);
  const [dx, dy] =
    axis === 'dot' && length > 0
      ? [dot.x / length, dot.y / length]
      : axis === 'vertical'
        ? [0, 1]
        : [1, 0];
  return Array.from({ length: STEPS_PER_SIDE * 2 + 1 }, (_, index) => {
    const distance = (extent * (index - STEPS_PER_SIDE)) / STEPS_PER_SIDE;
    return { distance, dot: { x: distance * dx || 0, y: distance * dy || 0, radius: dot.radius } };
  });
}

/** The fitted field's limit applies to individual predicted pRF centres.
 * A dot crossing that limit can contain centres on both sides. */
function outside(hemi: HemisphereTerritories, limit: number): HemisphereTerritories {
  return {
    ...hemi,
    mm2: hemi.mm2.map((area, i) => (hemi.x[i]! ** 2 + hemi.y[i]! ** 2 > limit ** 2 ? area : 0)),
  };
}

export function fieldSweep(
  territories: VisualFieldTerritories,
  dot: VisualFieldDot,
  axis: SweepAxis,
  extent: number,
  limit: number,
): SweepPoint[] {
  const outer = {
    left: outside(territories.left, limit),
    right: outside(territories.right, limit),
  };
  return sweepPositions(dot, axis, extent).map((point) => ({
    ...point,
    total: territoryOf(territories, point.dot),
    beyond: territoryOf(outer, point.dot),
  }));
}

export function areaAt(
  point: SweepPoint,
  area: SweepArea,
  side: FieldHemisphere,
  part: 'total' | 'beyond' = 'total',
) {
  const totals = point[part][side];
  return area === 'all' ? totals.V1 + totals.V2 + totals.V3 : totals[area];
}

/** Shared vertical scale for both hemispheres and every position of the selected area. */
export function sweepHeight(points: SweepPoint[], area: SweepArea) {
  return Math.max(...points.flatMap((p) => SWEEP_SIDES.map((side) => areaAt(p, area, side))));
}

export function sweepCsv(points: SweepPoint[], record: Retinotopy, anatomy: ManifestAnatomy) {
  return encodeCsv(
    points.flatMap((p) =>
      SWEEP_SIDES.flatMap((side) =>
        VISUAL_AREAS.map((area) => ({
          distance_along_axis_deg: p.distance,
          field_x_deg: p.dot.x,
          field_y_deg: p.dot.y,
          radius_deg: p.dot.radius,
          hemisphere: side,
          area,
          territory_mm2: p.total[side][area],
          extrapolated_subset_mm2: p.beyond[side][area],
          measured_extent_deg: record.measured_eccentricity_deg,
          template_extent_deg: record.maximum_eccentricity_deg,
          anatomy: anatomy.id,
          anatomy_source: anatomy.source_url ?? '',
          template: record.label,
          template_method: record.method_citation,
          reference_data: record.citation,
          template_licence: record.license,
        })),
      ),
    ),
  );
}
