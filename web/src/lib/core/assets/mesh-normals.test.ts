import { expect, test } from 'vitest';
import { meshNormals, normalCorrections, normalsFrom } from './mesh-normals.ts';

// Two faces folded along the edge from the origin to y = 1: one faces +z, the other +x.
const POSITION = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]);
const FOLD = [0, 1, 2, 0, 2, 3];

test('BUILD-17 a vertex normal is its faces’ mean, weighted by their angles there', () => {
  // The faces meet the origin at 90° and 45°, and y = 1 at 45° and 90°; their areas are equal.
  expect([...meshNormals(POSITION, new Uint16Array(FOLD))]).toEqual([
    14654, 0, 29308, 0, 0, 32767, 29308, 0, 14654, 32767, 0, 0,
  ]);
});

test('BUILD-17 a face without area leaves the normals of its vertices as they are', () => {
  const index = new Uint16Array([...FOLD, 0, 0, 1, 2, 2, 2]);
  expect(meshNormals(POSITION, index)).toEqual(meshNormals(POSITION, new Uint16Array(FOLD)));
});

test('BUILD-17 a vertex of no face has a zero normal', () => {
  const normals = meshNormals(new Float32Array([...POSITION, 5, 5, 5]), new Uint32Array(FOLD));
  expect([...normals.subarray(12)]).toEqual([0, 0, 0]);
});

test('BUILD-17 the corrections give back any normals, however far from the mesh’s own', () => {
  const index = new Uint16Array(FOLD);
  const normals = new Int16Array([-32768, 32767, -1, 0, 1, -32768, 7, 8, 9, -32767, 5, 32767]);
  const corrections = normalCorrections(normals, POSITION, index);
  expect(normalsFrom(corrections, POSITION, index)).toEqual(normals);
});

test('BUILD-17 the mesh’s own normals need no correction', () => {
  const index = new Uint16Array(FOLD);
  const corrections = normalCorrections(meshNormals(POSITION, index), POSITION, index);
  expect([...corrections]).toEqual(Array(12).fill(0));
});
