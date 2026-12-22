import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { modelDirectory, publishedLoader } from '../model/test-support.ts';
import { sharedVertices } from './border-feather.ts';
import { smoothBorders } from './border-smooth.ts';

type Point = [number, number, number];

/** A `size`² grid of vertices a millimetre apart, cut into parcels as `partition_surface` cuts one. */
function partitioned(size: number, labelOf: (x: number, y: number) => number): Mesh[] {
  const parcels = new Map<number, { points: Point[]; index: number[]; at: Map<string, number> }>();
  const triangle = (label: number, corners: Point[]) => {
    let parcel = parcels.get(label);
    if (!parcel) parcels.set(label, (parcel = { points: [], index: [], at: new Map() }));
    for (const point of corners) {
      const key = point.map(Math.fround).join();
      if (!parcel.at.has(key)) {
        parcel.at.set(key, parcel.points.length);
        parcel.points.push(point);
      }
      parcel.index.push(parcel.at.get(key)!);
    }
  };
  const mean = (...points: Point[]) =>
    [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k]!, 0) / points.length) as Point;
  const add = (cells: [number, number][]) => {
    const corners = cells.map(([x, y]): Point => [x / 1000, y / 1000, 0]);
    const labels = cells.map(([x, y]) => labelOf(x, y));
    if (new Set(labels).size === 1) return triangle(labels[0]!, corners);
    const centre = mean(...corners);
    corners.forEach((corner, k) => {
      const after = mean(corner, corners[(k + 1) % 3]!);
      const before = mean(corner, corners[(k + 2) % 3]!);
      triangle(labels[k]!, [corner, after, centre]);
      triangle(labels[k]!, [corner, centre, before]);
    });
  };
  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      add([
        [x, y],
        [x + 1, y],
        [x, y + 1],
      ]);
      add([
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ]);
    }
  }
  return [...parcels.values()].map(({ points, index }) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
    return new Mesh(geometry.setIndex(index));
  });
}

const positions = (meshes: readonly Mesh[]) =>
  meshes.map((mesh) => mesh.geometry.getAttribute('position').array.slice());

/** The length of every border, in metres: the edges both of whose ends lie on one, each counted once. */
function borderLength(meshes: readonly Mesh[]): number {
  const { offsets, first, meeting } = sharedVertices(meshes);
  const seen = new Set<string>();
  let length = 0;
  meshes.forEach((mesh, slot) => {
    const index = mesh.geometry.index!.array;
    const { array } = mesh.geometry.getAttribute('position');
    for (let corner = 0; corner < index.length; corner++) {
      const [a, b] = [index[corner]!, index[corner - (corner % 3) + ((corner + 1) % 3)]!];
      const ends = [first[offsets[slot]! + a]!, first[offsets[slot]! + b]!];
      if (ends.some((root) => meeting[root * 3 + 1] === -1)) continue;
      const key = ends.sort((x, y) => x - y).join();
      if (seen.has(key)) continue;
      seen.add(key);
      length += Math.hypot(...[0, 1, 2].map((k) => array[a * 3 + k]! - array[b * 3 + k]!));
    }
  });
  return length;
}

test('a border zig-zagging along a straight edge is drawn straight, and both sides of it together', () => {
  // Parcels either side of a diagonal the grid's own edges cross in steps.
  const meshes = partitioned(24, (x, y) => (2 * y > x + 12 ? 1 : 2));
  const before = borderLength(meshes);
  smoothBorders(meshes);
  const straight = Math.hypot(23, 11.5) / 1000;
  const after = borderLength(meshes);
  assert.ok(before > 1.2 * straight, `the partition cuts a zig-zag: ${before} for ${straight}`);
  assert.ok(after - straight < (before - straight) / 3, `${after} from ${before} for ${straight}`);
});

test('where three parcels meet, all three keep the one point', () => {
  const meshes = partitioned(16, (x, y) => (y > 7 ? 1 : x > 7 ? 2 : 3));
  const met = () => {
    const { first, meeting } = sharedVertices(meshes);
    return first.filter((root, vertex) => root === vertex && meeting[root * 3 + 2] !== -1).length;
  };
  assert.equal(met(), 1);
  smoothBorders(meshes);
  assert.equal(met(), 1);
});

test('parcels of whole triangles, as a scan’s are, stay as they are', () => {
  const [left, right] = [0, 1].map((side) => {
    const xs = side ? [2, 3, 4] : [0, 1, 2];
    const geometry = new BufferGeometry();
    const points = xs.flatMap((x) => [0, 1, 2, 3].flatMap((y) => [x / 1000, y / 1000, 0]));
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    const index = [0, 1].flatMap((x) =>
      [0, 1, 2].flatMap((y) => {
        const a = x * 4 + y;
        return [a, a + 4, a + 1, a + 1, a + 4, a + 5];
      }),
    );
    return new Mesh(geometry.setIndex(index));
  });
  const before = positions([left!, right!]);
  smoothBorders([left!, right!]);
  assert.deepEqual(positions([left!, right!]), before);
});

test('on the published destrieux cortex the borders lose their zig-zag and every parcel keeps its area', async () => {
  const { scene } = await publishedLoader(modelDirectory('cdmd')).loadAsync('cortex-destrieux.glb');
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  const area = ({ geometry }: Mesh) => {
    const index = geometry.index!.array;
    const { array } = geometry.getAttribute('position');
    let sum = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
      const [ux, uy, uz] = [0, 1, 2].map((k) => array[b + k]! - array[a + k]!) as Point;
      const [vx, vy, vz] = [0, 1, 2].map((k) => array[c + k]! - array[a + k]!) as Point;
      sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    return sum;
  };
  const areas = meshes.map(area);
  const length = borderLength(meshes);
  smoothBorders(meshes);
  assert.ok(borderLength(meshes) < 0.8 * length, `${borderLength(meshes)} of ${length}`);
  meshes.forEach((mesh, slot) => {
    const change = area(mesh) / areas[slot]! - 1;
    assert.ok(Math.abs(change) < 0.01, `${mesh.userData['region_id']}: ${change}`);
  });
  // Every point stayed on the flat triangle it cut: the surface as a whole is the published one.
  const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total(meshes.map(area)) / total(areas) - 1) < 1e-5);
});
