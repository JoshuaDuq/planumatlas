import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { MeshBVH, computeBoundsTree } from 'three-mesh-bvh';
import { expect, test } from 'vitest';
import { rasToWorld } from '../slices/coordinates.ts';
import { regionPoints } from './region-points.ts';
import { copySolid, solidFrom } from './table-solids.ts';

// Sizes in millimetres; the scene's world unit is the metre.
function solid(geometry: BufferGeometry, center: [number, number, number]): Mesh {
  geometry.scale(0.001, 0.001, 0.001);
  geometry.boundsTree = computeBoundsTree.call(geometry);
  const mesh = new Mesh(geometry);
  mesh.position.copy(rasToWorld(center));
  return mesh;
}

test('a solid copied off the page holds the same points, where the anatomy has it however it is drawn', () => {
  const sphere = solid(new SphereGeometry(6, 32, 24), [-30.4, 12.7, 41.2]);
  const box = solid(new BoxGeometry(5.5, 3.5, 7.5), [-24.2, 13.1, 39.9]);
  // Drawn moved out by the explode and inside a scaled parent: the copy keeps the anatomy's place.
  const parent = new Group();
  parent.scale.setScalar(2);
  parent.add(box);
  box.position.multiplyScalar(0.5);
  box.scale.setScalar(0.5);
  const drawn = new MeshBasicMaterial();
  drawn.userData['explodeShift'] = { value: new Vector3(0.012, -0.004, 0.02) };
  sphere.material = drawn;
  const solids = [sphere, box];
  const points = regionPoints(solids);
  expect(points.length / 3).toBeGreaterThan(900);
  expect(regionPoints(solids.map((each) => solidFrom(copySolid(each), MeshBVH)))).toEqual(points);
});
