import { Raycaster, Vector3 } from 'three';
import type { Mesh } from 'three';
import type { Region, RegionSight, ViewName } from '../types/index.ts';
import type { FramedSight } from './api.ts';
import type { FramingModel } from './framing.ts';
import type { AtlasMesh } from './model/brain-atlas.ts';
import { castTogether } from './model/ray-batch.ts';

/** Surface points tried per mesh of a coloured cortical region when judging whether a framing shows it. */
const SIGHT_SAMPLES = 24;
/** A point is seen when nothing lies this far in front of it, in metres: a shared border is no cover. */
const SIGHT_TOLERANCE_M = 0.0005;
/** The share of a region's sampled points in sight before a framing turns to show it: a sliver is no reason to turn. */
export const SIGHT_SHOWN = 0.1;
/** The heading the reader has is kept while it shows at least this share of what the best view shows. */
const TURN_SHARE = 0.5;
/** Hiding the other hemisphere must show this many times more of a region than any view of the whole brain. */
const MEDIAL_GAIN = 1.5;

/** The drawn meshes of the regions among `ids`, of kind `only` when given, by region. */
export function drawnMeshes(
  model: Pick<FramingModel, 'visibleMeshes' | 'regions'>,
  ids: ReadonlySet<string>,
  only?: Region['kind'],
): Map<string, Mesh[]> {
  const drawn = new Map<string, Mesh[]>();
  for (const mesh of model.visibleMeshes) {
    const id = mesh.userData['region_id'] as string;
    if (!ids.has(id) || (only && model.regions.get(id)?.kind !== only)) continue;
    drawn.set(id, [...(drawn.get(id) ?? []), mesh]);
  }
  return drawn;
}

/**
 * The view that shows a region best (`EngineCamera.clearestView`), from the share of it each shows:
 * `here` for the heading the reader has, `alone` for the view of its medial face once the other
 * hemisphere is hidden. Null when no view shows it.
 */
export function chooseSight(
  views: readonly ViewName[],
  here: number,
  shareFrom: (view: ViewName) => number,
  alone: { view: ViewName; share: () => number } | null,
): RegionSight | null {
  // No view can show enough more than this to be worth turning to.
  if (here * MEDIAL_GAIN > 1) return { view: null, medial: false };
  let best: RegionSight & { share: number } = { view: null, medial: false, share: here };
  for (const view of views) {
    const share = shareFrom(view);
    if (share > best.share) best = { view, medial: false, share };
  }
  // A turn is worth making only where it shows much more than the heading the reader has.
  if (here >= Math.max(SIGHT_SHOWN, best.share * TURN_SHARE)) {
    best = { view: null, medial: false, share: here };
  }
  if (alone) {
    const share = alone.share();
    if (share >= best.share * MEDIAL_GAIN) best = { view: alone.view, medial: true, share };
  }
  return best.share < SIGHT_SHOWN ? null : { view: best.view, medial: best.medial };
}

/** What a framing shows of the regions in `shares`, from the share of each it shows. */
export const framedSight = (shares: ReadonlyMap<string, number>): FramedSight => ({
  unseen: [...shares].filter(([, share]) => share < SIGHT_SHOWN).map(([id]) => id),
  least: Math.min(1, ...shares.values()),
});

/**
 * Whether `other` shows enough more than `now` to turn the camera or hide anatomy for: more of the
 * regions, or all of them and more than twice as much of the least visible.
 */
export const showsMuchMore = (other: FramedSight, now: FramedSight) =>
  other.unseen.length < now.unseen.length ||
  (!other.unseen.length && now.least < other.least * TURN_SHARE);

/** Whether any framing could show much more than `now`. */
export const improvable = (now: FramedSight) => showsMuchMore({ unseen: [], least: 1 }, now);

/**
 * `present`, unless another framing shows much more: then the first to clearly show most of the regions,
 * or, where another shows them all and twice as much of the least visible, the best at that.
 */
export function clearestOf<F extends { sight: FramedSight }>(
  present: F,
  others: readonly (() => F)[],
): F {
  let first = present;
  let best = present;
  for (const framed of others) {
    if (!improvable(first.sight)) break;
    const next = framed();
    if (next.sight.unseen.length < first.sight.unseen.length) first = best = next;
    else if (next.sight.least > best.sight.least) best = next;
  }
  return showsMuchMore(best.sight, first.sight) ? best : first;
}

/** What a camera at a point sees of the drawn cortex. */
export function createSight(model: Pick<FramingModel, 'intersect'>) {
  const sight = new Raycaster();
  sight.firstHitOnly = true;

  /** Whether a surface point of region `id` is in sight from `eye`: the first surface the ray meets is its own, or none in front. */
  function inSight(
    eye: Vector3,
    point: Vector3,
    id: string,
    among?: readonly AtlasMesh[],
  ): boolean {
    const toward = point.clone().sub(eye);
    const distance = toward.length();
    sight.set(eye, toward.divideScalar(distance));
    sight.far = distance + SIGHT_TOLERANCE_M;
    const hit = model.intersect(sight, among);
    return (
      !hit ||
      hit.object.userData['region_id'] === id ||
      hit.distance >= distance - SIGHT_TOLERANCE_M
    );
  }

  /** The share of each cortical region's sampled surface points that `eye` can see, with only `among` drawn. */
  return function sightFrom(
    eye: Vector3,
    cortical: ReadonlyMap<string, readonly Mesh[]>,
    among?: readonly AtlasMesh[],
  ): Map<string, number> {
    return castTogether(() => {
      const point = new Vector3();
      const shares = new Map<string, number>();
      for (const [id, meshes] of cortical) {
        let sampled = 0;
        let seen = 0;
        for (const mesh of meshes) {
          const position = mesh.geometry.attributes['position']!;
          const stride = Math.max(1, Math.floor(position.count / SIGHT_SAMPLES));
          mesh.updateWorldMatrix(true, false);
          for (let i = 0; i < position.count; i += stride) {
            point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
            sampled += 1;
            if (inSight(eye, point, id, among)) seen += 1;
          }
        }
        shares.set(id, seen / sampled);
      }
      return shares;
    });
  };
}
