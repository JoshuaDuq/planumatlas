import type { Vector3 } from 'three';

interface Camera {
  position: Vector3;
  target: Vector3;
  up: Vector3;
}

/**
 * Nearer than this to the axis of its up, in metres, a camera's position no longer holds its heading
 * in a link, which keeps tenths of a millimetre.
 */
const NEAR_AXIS_M = 0.02;

/** The camera as a link carries it: near that axis its up is the picture's vertical, which holds the heading. */
export function linkedCamera({ position, target, up }: Camera): Camera {
  const offset = position.clone().sub(target);
  const vertical = up.clone().projectOnPlane(offset);
  const fromAxis = (offset.length() * vertical.length()) / up.length();
  const held = fromAxis >= NEAR_AXIS_M || !vertical.lengthSq();
  return { position, target, up: held ? up : vertical.normalize() };
}
