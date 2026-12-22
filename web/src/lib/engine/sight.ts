import { Raycaster, Vector3 } from 'three';
import type { Mesh } from 'three';
import type { FramingModel } from './framing.ts';

/** Surface points tried per mesh of a coloured cortical region when judging whether a framing shows it. */
const SIGHT_SAMPLES = 24;
/** A point is seen when nothing lies this far in front of it, in metres: a shared border is no cover. */
const SIGHT_TOLERANCE_M = 0.0005;
/** The share of a region's sampled points in sight before a framing turns to show it: a sliver is no reason to turn. */
const SIGHT_SHOWN = 0.1;

/** How many of the regions in `shares` are clearly in sight. */
export const clearlyShown = (shares: ReadonlyMap<string, number>) =>
  [...shares.values()].filter((share) => share >= SIGHT_SHOWN).length;

/** What a camera at a point sees of the drawn cortex. */
export function createSight(model: Pick<FramingModel, 'intersect'>) {
  const sight = new Raycaster();
  sight.firstHitOnly = true;

  /** Whether a surface point of region `id` is in sight from `eye`: the first surface the ray meets is its own, or none in front. */
  function inSight(eye: Vector3, point: Vector3, id: string): boolean {
    const toward = point.clone().sub(eye);
    const distance = toward.length();
    sight.set(eye, toward.divideScalar(distance));
    sight.far = distance + SIGHT_TOLERANCE_M;
    const hit = model.intersect(sight);
    return (
      !hit ||
      hit.object.userData['region_id'] === id ||
      hit.distance >= distance - SIGHT_TOLERANCE_M
    );
  }

  /** The share of each cortical region's sampled surface points that `eye` can see. */
  return function sightFrom(
    eye: Vector3,
    cortical: ReadonlyMap<string, readonly Mesh[]>,
  ): Map<string, number> {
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
          if (inSight(eye, point, id)) seen += 1;
        }
      }
      shares.set(id, seen / sampled);
    }
    return shares;
  };
}
