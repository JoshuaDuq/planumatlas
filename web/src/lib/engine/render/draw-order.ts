import { BackSide, DoubleSide, FrontSide, Mesh, MeshBasicMaterial } from 'three';
import type { BufferGeometry, Color, Material, Object3D, RenderItem } from 'three';
import { programCopy } from './shader-patch.ts';

type SurfaceMaterial = Material & { color: Color };

/**
 * Focus draws everything but the selection as a ghost (brain-atlas.ts). Translucent layers that all
 * blend pile into a fog, so a deep ghost is drawn after every other translucent surface, nearest
 * first and writing depth: each pixel takes one of them. The cortex's ghost comes last, blending over
 * them without writing depth, so what lies beneath it still shows.
 */
export const GHOST = { none: 0, deep: 1, cortex: 2 } as const;

/**
 * Where a translucent surface falls among the rest. A translucent cortex, ghost or not, is drawn
 * last, after its depth: its triangles are not sorted, so without that a far fold blended over a
 * near one wherever it came later in the mesh, a speckle that grew with the opacity.
 */
export const TRANSLUCENT = { surface: 0, deepGhost: 1, cortexDepth: 2, cortex: 3 } as const;
export type Translucent = (typeof TRANSLUCENT)[keyof typeof TRANSLUCENT];

const rankOf = (item: RenderItem): Translucent =>
  (item.object.userData['translucent'] as Translucent) ?? TRANSLUCENT.surface;

/** three.js's own translucent order (reversePainterSortStable), with the ranks above. */
export function transparentOrder(a: RenderItem, b: RenderItem): number {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const rank = rankOf(a);
  if (rank !== rankOf(b)) return rank - rankOf(b);
  if (a.z !== b.z) return rank === TRANSLUCENT.deepGhost ? a.z - b.z : b.z - a.z;
  return a.id - b.id;
}

/** A child that draws its parent's shape again, for `drawDepthFirst` or `drawSidesApart`. */
export const isTwin = (object: Object3D): boolean => object.userData['twin'] === true;

function twinOf<M extends Material>(
  { geometry }: Mesh<BufferGeometry>,
  material: M,
  translucent: Translucent,
): Mesh<BufferGeometry, M> {
  const twin = new Mesh(geometry, material);
  twin.userData = { twin: true, translucent };
  // Picking names regions; a twin has none.
  twin.raycast = () => {};
  return twin;
}

/** A cortex's depth alone, offset back a step (`drawDepthFirst`). */
export const depthMaterial = (): MeshBasicMaterial =>
  new MeshBasicMaterial({
    colorWrite: false,
    side: DoubleSide,
    transparent: true,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

const depthTwins = new WeakMap<Mesh, Mesh<BufferGeometry, MeshBasicMaterial>>();

/**
 * While `mesh` is a translucent cortex, a child draws its depth alone just before it, so it blends
 * only its nearest fold over what lies beneath. Offset back a step: the two programs need not
 * compute the same depth to the last bit. With one fold per pixel, three's back-then-front
 * passes order nothing, so the cortex is drawn in one.
 */
export function drawDepthFirst(mesh: Mesh<BufferGeometry, Material>, on: boolean): void {
  const { material } = mesh;
  if (material.forceSinglePass !== on) {
    material.forceSinglePass = on;
    material.needsUpdate = true;
  }
  let twin = depthTwins.get(mesh);
  if (!on) {
    twin?.removeFromParent();
    return;
  }
  if (!twin) {
    depthTwins.set(mesh, (twin = twinOf(mesh, depthMaterial(), TRANSLUCENT.cortexDepth)));
  }
  const { clippingPlanes } = material;
  if (twin.material.clippingPlanes !== clippingPlanes) {
    twin.material.clippingPlanes = clippingPlanes;
    twin.material.needsUpdate = true;
  }
  if (twin.parent !== mesh) mesh.add(twin);
}

const frontTwins = new WeakMap<Mesh, Mesh<BufferGeometry, SurfaceMaterial>>();

/**
 * While `mesh` is a deep ghost, it draws its back faces and a child its front ones just after.
 * three.js orders a translucent two-sided material the same way, but by changing the material's side
 * twice a frame, and works out its program's key again each time. Call it again once the material
 * has changed: the front's is a copy.
 */
export function drawSidesApart(mesh: Mesh<BufferGeometry, SurfaceMaterial>, on: boolean): void {
  const { material } = mesh;
  let front = frontTwins.get(mesh);
  if (!on) {
    if (!front?.parent) return;
    front.removeFromParent();
    material.needsUpdate = true;
    return;
  }
  // A patch added since, as the scan's is once it loads, makes another program.
  if (front?.material.onBeforeCompile !== material.onBeforeCompile) {
    const copy = programCopy(material);
    copy.side = FrontSide;
    if (front) front.material = copy;
    else {
      // As far from the camera as its parent and numbered after it, so `transparentOrder` puts it next.
      const twin = twinOf(mesh, copy, TRANSLUCENT.deepGhost);
      // One-sided for the draw alone: a ray still meets both sides.
      mesh.onBeforeRender = () => {
        if (twin.parent) material.side = BackSide;
      };
      mesh.onAfterRender = () => {
        material.side = DoubleSide;
      };
      frontTwins.set(mesh, (front = twin));
    }
  }
  const { material: side } = front!;
  side.color.copy(material.color);
  side.opacity = material.opacity;
  // Opaque around a selection on the opaque cortex, translucent otherwise (visibility.ts).
  if (side.transparent !== material.transparent) {
    side.transparent = material.transparent;
    side.needsUpdate = true;
  }
  if (side.clippingPlanes !== material.clippingPlanes) {
    side.clippingPlanes = material.clippingPlanes;
    side.needsUpdate = true;
  }
  if (front!.parent === mesh) return;
  mesh.add(front!);
  material.needsUpdate = true;
}

const cortical = (item: RenderItem): number => (item.object.userData['cortical'] ? 0 : 1);
// three.js numbers every material as it is created; its types leave the number out.
const materialId = (item: RenderItem): number => (item.material as unknown as { id: number }).id;

/**
 * three.js's own opaque order (painterSortStable), with a cortical atlas drawn before the rest of its
 * order. Where a structure crosses the cortex, samples tie in depth and the later draw takes them;
 * three.js breaks that tie by material id, which follows whichever layer finished loading first. The
 * structure now takes them, as its cut face does over the ribbon's.
 */
export function opaqueOrder(a: RenderItem, b: RenderItem): number {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  if (cortical(a) !== cortical(b)) return cortical(a) - cortical(b);
  if (materialId(a) !== materialId(b)) return materialId(a) - materialId(b);
  if (a.materialVariant !== b.materialVariant) return a.materialVariant - b.materialVariant;
  if (a.z !== b.z) return a.z - b.z;
  return a.id - b.id;
}
