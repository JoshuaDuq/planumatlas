import type { Circuit } from '../../lib/core/learning/catalog.ts';
import type { EngineSections, MprPlane, PlaneFrame, Vec3 } from '../../lib/engine/api.ts';
import type { Manifest } from '../../lib/types/index.ts';
import { crosshairOnPlane } from '../sections/mpr-draw.ts';
import { AXES, PLANES, pointOnPlane } from '../sections/mpr-geometry.ts';
import { frameAt } from '../sections/mpr-series.ts';

export type View = 'tour' | MprPlane;
export const views: View[] = ['tour', ...PLANES];
export type Mark = readonly [number, number];
export type StudyEngine = Pick<EngineSections, 'load' | 'display' | 'mprFrame' | 't1Preview'>;
export interface StudyTools {
  manifest: Manifest;
  sections: StudyEngine;
}
const atlasReferences: Readonly<Record<string, readonly string[]>> = {
  nextbrain: ['10.1038/s41586-025-09708-2', '10.1162/imag.a.1244'],
  aseg: ['10.1016/S0896-6273(02)00569-X'],
  cerebnet: ['10.1016/j.neuroimage.2022.119703'],
  'hcp-mmp': ['10.1038/nature18933'],
  destrieux: ['10.1016/j.neuroimage.2010.06.010'],
};

/** Only the original tour numbers. The independently placed spinal template
 * has no matching T1 in this anatomy, even if its coordinate is in bounds. */
export function landmarks(circuit: Circuit, manifest: Manifest, field: number) {
  if (
    !['cdmd', 'mni152'].includes(manifest.anatomy.id) ||
    !manifest.volumes ||
    !Number.isFinite(field) ||
    field <= 0
  )
    throw new Error('No bundled MRI.');
  const regions = new Map(manifest.regions.map((r) => [r.id, r]));
  const urls = new Set([
    manifest.anatomy.individual
      ? manifest.anatomy.source_url!
      : 'https://doi.org/10.1016/S1053-8119(09)70884-5',
    'https://doi.org/10.1006/nimg.1998.0395',
  ]);
  let hcp = false;
  const items = circuit.steps.flatMap((step, index) => {
    const r = regions.get(step.region);
    if (r?.atlas === 'pam50') return [];
    const point = r?.anchor_ras_mm,
      source = r?.atlas === 'learning' ? r.source_atlas : r?.atlas;
    const refs =
      source && Object.hasOwn(atlasReferences, source) ? atlasReferences[source] : undefined;
    if (
      !r ||
      !refs ||
      !point ||
      point.length !== 3 ||
      point.some((x) => !Number.isFinite(x) || Math.abs(x) > field / 2 - 4) ||
      !PLANES.includes(step.plane) ||
      r.source_name !== step.source_name
    )
      throw new Error('Unsupported tour landmark.');
    for (const doi of refs) urls.add('https://doi.org/' + doi);
    if (source === 'hcp-mmp') hcp = true;
    return [{ step, index, region: r, point }];
  });
  if (!items.length) throw new Error('No MRI landmarks.');
  return { items, omitted: circuit.steps.length - items.length, urls: [...urls], hcp, field };
}
export type Series = ReturnType<typeof landmarks>;
export type Stop = Series['items'][number];

/** Choose the same frame as Linked MRI. At full field, only its depth
 * changes. The close view also moves the in-plane centre to the marker. */
export function plate(
  item: Stop,
  view: View,
  close: boolean,
  field: number,
  frameFor: StudyEngine['mprFrame'],
) {
  const plane = view === 'tour' ? item.step.plane : view;
  const basis = frameFor(plane);
  const axis = AXES[plane];
  const frame: PlaneFrame = close
    ? { ...basis, center: item.point }
    : frameAt(basis, axis, item.point[axis]);
  const width = close ? field / 2 : field;
  const marker = crosshairOnPlane(frame, item.point, width);
  return { ...item, plane, frame, width, marker };
}
export type Plate = ReturnType<typeof plate>;

/** Pointer coordinates and arrow steps share the same frame, in CSS fractions. */
export function markAt(x: number, y: number): Mark {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('No section position.');
  const bound = (n: number) => Math.min(1, Math.max(0, n));
  return [bound(x), bound(y)];
}
export function moveMark(
  mark: Mark | undefined,
  key: string,
  shift: boolean,
  width: number,
): Mark | null {
  const [x, y] = mark ?? [0.5, 0.5];
  const step = (shift ? 5 : 1) / width;
  switch (key) {
    case 'ArrowLeft':
      return markAt(x - step, y);
    case 'ArrowRight':
      return markAt(x + step, y);
    case 'ArrowUp':
      return markAt(x, y - step);
    case 'ArrowDown':
      return markAt(x, y + step);
    default:
      return null;
  }
}
export function reading(panel: Plate, mark: Mark | undefined) {
  if (!mark) return null;
  const point: Vec3 = pointOnPlane(panel.frame, mark[0], mark[1], panel.width);
  const distance = Math.hypot(...point.map((value, i) => value - panel.point[i]!));
  return { point, distance: distance < 1e-9 ? 0 : distance };
}

/** Keep skipped items unscored and report the number measured explicitly. */
export function results(panels: readonly Plate[], choices: Readonly<Record<string, Mark>>) {
  const distances = panels.flatMap((panel) => {
    const score = reading(panel, choices[panel.step.id]);
    return score ? [score.distance] : [];
  });
  return {
    placed: distances.length,
    mean: distances.length ? distances.reduce((s, v) => s + v, 0) / distances.length : null,
  };
}
