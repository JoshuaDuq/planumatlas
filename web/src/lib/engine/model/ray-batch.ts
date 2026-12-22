import type { Box3, Mesh, Object3D } from 'three';

/** What the rays of the batch under way share; null outside one. */
let batch: { fresh: Set<Object3D>; boxes: Map<Mesh, Box3> } | null = null;

/**
 * Casts several rays at a scene that stands still, so matrices and world boxes are worked out once
 * for all of them. `cast` is synchronous and moves nothing.
 */
export function castTogether<T>(cast: () => T): T {
  if (batch) return cast();
  batch = { fresh: new Set(), boxes: new Map() };
  try {
    return cast();
  } finally {
    batch = null;
  }
}

/** Brings the world matrices under `group` up to date: once in a batch, on every call outside one. */
export function freshMatrices(group: Object3D): void {
  if (batch?.fresh.has(group)) return;
  group.updateMatrixWorld(true);
  batch?.fresh.add(group);
}

/** A mesh's box in world space: written to `into`, or in a batch, the box kept for its other rays. */
export function worldBox(mesh: Mesh, into: Box3): Box3 {
  const kept = batch?.boxes.get(mesh);
  if (kept) return kept;
  const { geometry } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  into.copy(geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
  batch?.boxes.set(mesh, into.clone());
  return into;
}
