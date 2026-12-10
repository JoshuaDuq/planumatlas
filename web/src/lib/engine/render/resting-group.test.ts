import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Group, Mesh, Scene } from 'three';
import { RestingGroup } from './resting-group.ts';

function staged() {
  const scene = new Scene();
  const plain = new Group();
  const resting = new RestingGroup();
  const twins = [plain, resting].map((group) => {
    group.position.set(1, 2, 3);
    const mesh = new Mesh();
    mesh.position.set(4, 5, 6);
    mesh.scale.set(2, 2, 2);
    group.add(mesh);
    scene.add(group);
    return mesh;
  }) as [Mesh, Mesh];
  return { scene, plain, resting, twins };
}

test('shown, a resting group and what it holds are walked as any group is', () => {
  const { scene, plain, resting, twins } = staged();
  scene.updateMatrixWorld();
  assert.deepEqual(resting.matrixWorld.toArray(), plain.matrixWorld.toArray());
  assert.deepEqual(twins[1].matrixWorld.toArray(), twins[0].matrixWorld.toArray());
  assert.equal(twins[1].matrixWorld.elements[12], 5);
  assert.ok(resting.isGroup);
  assert.equal(resting.type, 'Group');
});

test('hidden, it is left out of the walk, forced or not, and caught up when it is shown', () => {
  const { scene, plain, resting, twins } = staged();
  scene.updateMatrixWorld();
  const before = twins[1].matrixWorld.toArray();
  plain.visible = false;
  resting.visible = false;
  for (const mesh of twins) mesh.position.set(7, 8, 9);
  scene.position.set(10, 0, 0);
  scene.updateMatrixWorld();
  resting.updateMatrixWorld(true);
  assert.deepEqual(twins[1].matrixWorld.toArray(), before);
  assert.equal(twins[0].matrixWorld.elements[12], 18);

  resting.visible = true;
  scene.updateMatrixWorld();
  assert.deepEqual(resting.matrixWorld.toArray(), plain.matrixWorld.toArray());
  assert.deepEqual(twins[1].matrixWorld.toArray(), twins[0].matrixWorld.toArray());
});

test('hidden, it is still reached by the walk that asks for one object', () => {
  const { scene, resting, twins } = staged();
  resting.visible = false;
  scene.position.set(10, 0, 0);
  twins[1].updateWorldMatrix(true, false);
  assert.equal(twins[1].matrixWorld.elements[12], 15);
});
