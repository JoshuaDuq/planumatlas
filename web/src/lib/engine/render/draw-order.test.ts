import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  BackSide,
  Color,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import type { RenderItem, WebGLRenderer } from 'three';
import {
  TRANSLUCENT,
  drawDepthFirst,
  drawSidesApart,
  isTwin,
  opaqueOrder,
  transparentOrder,
} from './draw-order.ts';
import { patchShader } from './shader-patch.ts';
import type { Translucent } from './draw-order.ts';

let id = 0;
const item = (name: string, z: number, translucent?: Translucent, renderOrder = 0) =>
  ({
    id: id++,
    z,
    groupOrder: 0,
    renderOrder,
    object: { name, userData: { translucent } },
  }) as unknown as RenderItem;

const order = (...items: RenderItem[]) =>
  items.sort(transparentOrder).map((entry) => entry.object.name);

test('translucent surfaces keep three.js order, far to near, before any ghost', () => {
  assert.deepEqual(order(item('near', 1), item('far', 3), item('middle', 2)), [
    'far',
    'middle',
    'near',
  ]);
});

test('deep ghosts come after other translucent surfaces, nearest first; then the cortex depth, then the cortex far to near', () => {
  assert.deepEqual(
    order(
      item('cortex near', 1, TRANSLUCENT.cortex),
      item('cortex depth', 1, TRANSLUCENT.cortexDepth),
      item('deep far', 3, TRANSLUCENT.deepGhost),
      item('sphere', 2),
      item('cortex far', 3, TRANSLUCENT.cortex),
      item('deep near', 1, TRANSLUCENT.deepGhost),
      item('unfocused', 4, TRANSLUCENT.surface),
    ),
    ['unfocused', 'sphere', 'deep near', 'deep far', 'cortex depth', 'cortex far', 'cortex near'],
  );
});

test('a render order set on purpose still outranks the cortex', () => {
  assert.deepEqual(
    order(item('marking', 0, undefined, 1000), item('cortex', 1, TRANSLUCENT.cortex)),
    ['cortex', 'marking'],
  );
});

test('a translucent cortex draws its depth first, clipped as it is and never picked', () => {
  const planes = [new Plane(new Vector3(1, 0, 0), 0)];
  const mesh = new Mesh(
    new SphereGeometry(1),
    new MeshStandardMaterial({ clippingPlanes: planes }),
  );
  drawDepthFirst(mesh, true);
  const [twin] = mesh.children as Mesh<SphereGeometry, MeshStandardMaterial>[];
  assert.equal(twin!.geometry, mesh.geometry);
  assert.equal(twin!.userData['translucent'], TRANSLUCENT.cortexDepth);
  assert.deepEqual(
    [twin!.material.colorWrite, twin!.material.depthWrite, twin!.material.transparent],
    [false, true, true],
  );
  assert.equal(twin!.material.clippingPlanes, planes);
  const ray = new Raycaster(new Vector3(0, 0, 5), new Vector3(0, 0, -1));
  assert.deepEqual(
    ray.intersectObject(mesh).map((hit) => hit.object),
    [mesh],
  );

  // The cut follows; the same twin comes back once the cortex is opaque and see-through again.
  const cut = [new Plane(new Vector3(0, 1, 0), 0)];
  mesh.material.clippingPlanes = cut;
  drawDepthFirst(mesh, true);
  assert.equal(twin!.material.clippingPlanes, cut);
  drawDepthFirst(mesh, false);
  assert.equal(mesh.children.length, 0);
  drawDepthFirst(mesh, true);
  assert.deepEqual(mesh.children, [twin]);
});

test('a translucent cortex draws in one pass behind its depth, recompiling only when that changes', () => {
  const mesh = new Mesh(new SphereGeometry(1), new MeshStandardMaterial());
  const { material } = mesh;
  drawDepthFirst(mesh, true);
  assert.equal(material.forceSinglePass, true);
  const version = material.version;
  drawDepthFirst(mesh, true);
  assert.equal(material.version, version);
  drawDepthFirst(mesh, false);
  assert.equal(material.forceSinglePass, false);
  assert.ok(material.version > version);
});

/** The sides `mesh` and its twin are drawn from, in draw order, as three.js calls them. */
function drawnSides(mesh: Mesh<SphereGeometry, MeshStandardMaterial>) {
  const frame = [{} as WebGLRenderer, new Scene(), new PerspectiveCamera()] as const;
  const items = [mesh, ...(mesh.children as (typeof mesh)[])].map(
    (object) => ({ object, id: object.id, z: 1, groupOrder: 0, renderOrder: 0 }) as never,
  );
  return items.sort(transparentOrder).map(({ object }: { object: typeof mesh }) => {
    const { geometry, material } = object;
    object.onBeforeRender(...frame, geometry, material, null as never);
    const { side } = material;
    object.onAfterRender(...frame, geometry, material, null as never);
    return side;
  });
}

test('a deep ghost draws its back then its front, each as a material whose version holds', () => {
  const material = new MeshStandardMaterial({ side: DoubleSide, transparent: true });
  const mesh = new Mesh(new SphereGeometry(1), material);
  mesh.userData['translucent'] = TRANSLUCENT.deepGhost;
  drawSidesApart(mesh, true);
  const [front] = mesh.children as (typeof mesh)[];
  assert.ok(isTwin(front!));
  assert.equal(front!.geometry, mesh.geometry);
  assert.equal(front!.userData['translucent'], TRANSLUCENT.deepGhost);

  const { version } = material;
  assert.deepEqual(drawnSides(mesh), [BackSide, FrontSide]);
  drawSidesApart(mesh, true);
  assert.deepEqual(drawnSides(mesh), [BackSide, FrontSide]);
  // three.js computes a program's key again at each new version.
  assert.equal(material.version, version);
  // Between draws the material is two-sided, so a ray meets the back face a cut leaves.
  assert.equal(material.side, DoubleSide);
  const inside = new Raycaster(new Vector3(0, 0, 0), new Vector3(0, 0, -1));
  assert.deepEqual(
    inside.intersectObject(mesh).map((hit) => hit.object),
    [mesh],
  );

  drawSidesApart(mesh, false);
  assert.equal(mesh.children.length, 0);
  assert.deepEqual(drawnSides(mesh), [DoubleSide]);
  assert.ok(material.version > version);
  drawSidesApart(mesh, true);
  assert.deepEqual(mesh.children, [front]);
});

test("a deep ghost's front takes its material's colour, opacity, cut and patches", () => {
  const material = new MeshStandardMaterial({ side: DoubleSide, transparent: true });
  const mesh = new Mesh(new SphereGeometry(1), material);
  drawSidesApart(mesh, true);
  const front = mesh.children[0] as typeof mesh;
  const planes = [new Plane(new Vector3(1, 0, 0), 0)];
  material.color.set(0x123456);
  material.opacity = 0.15;
  material.clippingPlanes = planes;
  drawSidesApart(mesh, true);
  assert.ok(front.material.color.equals(new Color(0x123456)));
  assert.equal(front.material.opacity, 0.15);
  // The planes themselves: a cut moves them in place.
  assert.equal(front.material.clippingPlanes, planes);
  const { version } = front.material;
  drawSidesApart(mesh, true);
  assert.equal(front.material.version, version);

  patchShader(material, 'scan', () => {});
  drawSidesApart(mesh, true);
  assert.equal(front.material.customProgramCacheKey(), material.customProgramCacheKey());
  assert.equal(front.material.side, FrontSide);
  assert.equal(front.material.clippingPlanes, planes);
});

test("a deep ghost's front turns translucent and back with its material", () => {
  // Focus on a cortical region draws the deep ghosts opaque; the next one, on a deep structure, does not.
  const material = new MeshStandardMaterial({ side: DoubleSide, transparent: false });
  const mesh = new Mesh(new SphereGeometry(1), material);
  drawSidesApart(mesh, true);
  const front = mesh.children[0] as typeof mesh;
  for (const transparent of [true, false]) {
    const { version } = front.material;
    material.transparent = transparent;
    drawSidesApart(mesh, true);
    assert.equal(front.material.transparent, transparent);
    assert.ok(front.material.version > version);
  }
});

const opaque = (name: string, material: number, cortical?: true, renderOrder = 0) =>
  ({
    id: id++,
    z: 0,
    groupOrder: 0,
    renderOrder,
    material: { id: material },
    materialVariant: 0,
    object: { name, userData: { cortical } },
  }) as unknown as RenderItem;

test('opaque surfaces keep three.js order, except that a cortical atlas comes first in its order', () => {
  const items = [
    opaque('marking', 0, undefined, 1000),
    opaque('tract', 9),
    opaque('cortex', 5, true),
    opaque('nucleus', 1),
  ];
  assert.deepEqual(
    items.sort(opaqueOrder).map((entry) => entry.object.name),
    ['cortex', 'nucleus', 'tract', 'marking'],
  );
});
