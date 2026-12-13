import { expect, test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { readModel } from '../catalog/test-support.ts';
import { parseVisualFieldTerritories } from './visual-field.ts';
import { areaAt, fieldSweep, sweepCsv, sweepHeight, sweepPositions } from './field-sweep.ts';

const dot = { x: 4, y: 3, radius: 1.5 };
const { anatomy, retinotopy } = readModel<Manifest>('cdmd/manifest.json');
const record = retinotopy!;
const fixture = parseVisualFieldTerritories({
  areas: { V1: 1, V2: 2, V3: 3 },
  hemispheres: {
    left: {
      x: [7, 8, 8.5, 9, 9.01, 8],
      y: [0, 0, 0, 0, 0, 1],
      area: [1, 1, 1, 2, 2, 3],
      mm2: [1, 2, 4, 8, 16, 32],
    },
    right: { x: [-8, -4, -4], y: [0, 0, 1], area: [1, 1, 3], mm2: [19, 7, 70] },
  },
});
const points = fieldSweep(fixture, { ...dot, radius: 1 }, 'horizontal', 8, 8);

test('the signed horizontal sweep has a sample at fixation and keeps the chosen radius', () => {
  expect(
    sweepPositions(dot, 'horizontal', 2).map((p) => [p.distance, p.dot.x, p.dot.y, p.dot.radius]),
  ).toEqual([-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].map((d) => [d, d, 0, 1.5]));
});
test('positive is up or towards the current dot, with a defined fallback at fixation', () => {
  expect(sweepPositions(dot, 'vertical', 90)[0]?.dot).toEqual({ x: 0, y: -90, radius: 1.5 });
  expect(sweepPositions({ ...dot, x: -4 }, 'dot', 5)[8]?.dot).toEqual({ x: -4, y: 3, radius: 1.5 });
  expect(sweepPositions({ ...dot, x: 0, y: 0 }, 'dot', 8)[8]?.dot).toEqual({
    x: 8,
    y: 0,
    radius: 1.5,
  });
});
test('a dot includes its rim, but only centres strictly outside the measured radius are extrapolated', () => {
  const edge = points[8]!;
  expect(edge.total.left).toEqual({ V1: 7, V2: 8, V3: 32 });
  expect(edge.beyond.left).toEqual({ V1: 4, V2: 8, V3: 32 });
  expect(areaAt(edge, 'all', 'left', 'beyond')).toBe(44);
  expect(areaAt(edge, 'V1', 'left')).toBe(7);
  expect(areaAt(edge, 'all', 'right')).toBe(0);
  expect(fieldSweep(fixture, edge.dot, 'horizontal', 8, 9)[8]?.beyond.left).toEqual({
    V1: 0,
    V2: 0,
    V3: 0,
  });
});
test('one scale spans both hemispheres, using the largest simultaneous sum for all areas', () => {
  expect(sweepHeight(points, 'all')).toBe(77);
  expect(sweepHeight(points, 'V1')).toBe(19);
  expect(sweepHeight(points, 'V2')).toBe(8);
  expect(sweepHeight(points.slice(4, 5), 'all')).toBe(0);
});
test('the oblique sweep reproduces both independent Fig. 1 checks from the published sidecar', () => {
  const brain = parseVisualFieldTerritories(readModel('cdmd/' + record.file));
  const two = fieldSweep(brain, dot, 'dot', 5, record.measured_eccentricity_deg);
  expect(Object.values(two[0]!.total.right).map(Math.round)).toEqual([85, 37, 65]);
  expect(Object.values(two[8]!.total.left).map(Math.round)).toEqual([38, 32, 34]);
  expect(
    two.every(
      (p) => areaAt(p, 'all', 'right', 'beyond') === 0 && areaAt(p, 'all', 'left', 'beyond') === 0,
    ),
  ).toBe(true);
});
test('export includes every side and area including zeros, coordinates, units and primary sources', () => {
  const rows = sweepCsv(points, record, anatomy).trimEnd().split('\r\n');
  expect(rows).toHaveLength(55);
  expect(rows[0]).toContain('territory_mm2,extrapolated_subset_mm2,measured_extent_deg');
  expect(rows[1]).toContain('-8,-8,0,1,left,V1,0,0,8,90,cdmd');
  expect(rows[4]).toContain('-8,-8,0,1,right,V1,19,0,8,90,cdmd');
  expect(rows[49]).toContain('8,8,0,1,left,V1,7,4,8,90,cdmd');
  for (const url of [anatomy.source_url!, record.citation, record.method_citation, record.license])
    expect(rows[54]).toContain(url);
});
