// The named visual areas' border classes: areas that meet never share one, so the shader draws every
// border between them; a map that four classes cannot separate is refused.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  BufferAttribute,
  BufferGeometry,
  Float16BufferAttribute,
  Float32BufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  Vector3,
} from 'three';
import { VISUAL_CODES, VISUAL_FIELD } from '../render/materials.ts';
import type { Region } from '../../types/index.ts';
import type { AtlasManifest } from './manifest.ts';
import { areaBorderClasses, packVisualField, visualFieldAt } from './visual-field.ts';
import type { AtlasMesh } from './layers.ts';

/** A mesh of the given triangles, each corner its own vertex carrying the named area's code. */
function surface(triangles: readonly (readonly [number, number, number])[]): AtlasMesh {
  const geometry = new BufferGeometry();
  const corners = triangles.flat();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      corners.flatMap(() => [0, 0, 0]),
      3,
    ),
  );
  geometry.setAttribute(
    VISUAL_CODES,
    new Float32BufferAttribute(
      corners.flatMap((code) => [0, code]),
      2,
    ),
  );
  geometry.setIndex(corners.map((_, index) => index));
  const mesh = new Mesh(geometry, new MeshPhysicalMaterial()) as AtlasMesh;
  mesh.userData = { region_id: 'a-left' };
  return mesh;
}

test('quantised zero on right V3 cannot move a click into the right visual field', () => {
  // CDMD destrieux:right:52, corners 97, 146, 147. Only 147 maps to V3 (sidecar x = 0).
  const mesh = surface([[7, 7, 7]]);
  mesh.userData['region_id'] = 'destrieux:right:52';
  const region = { id: 'destrieux:right:52', hemisphere: 'right' } as Region;
  mesh.geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
  );
  mesh.geometry.getAttribute(VISUAL_CODES).setX(2, 3);
  const fields = new Uint16Array([32455, 32901, 0, 32455, 32901, 0, 32455, 34424, 3918]);
  mesh.geometry.setAttribute(VISUAL_FIELD, new BufferAttribute(fields, 3, true));
  const manifest = {
    appearance: { field_ranges: { _FIELD_X: [Math.fround(-87.6044), Math.fround(89.292465)] } },
    retinotopy: { areas: [{ code: 3, name: 'V3' }] },
  } as unknown as AtlasManifest;
  const hit = {
    object: mesh,
    point: new Vector3(0.125, 0.75, 0),
    face: { a: 0, b: 1, c: 2, normal: new Vector3(0, 0, 1), materialIndex: 0 },
  };
  const read = () => visualFieldAt(hit, manifest, new Map([[region.id, region]]))!;
  assert.equal(read().x, 0);
  fields[6] = 32454;
  assert.ok(read().x < 0);
});

test('areas that meet get different classes, no area is class 0, and an area meeting none still gets one', () => {
  // 1, 2, 3 and 4 meet each other; 5 meets 1 alone; 6 meets nothing; 0 is cortex outside every area.
  const mesh = surface([
    [1, 2, 3],
    [1, 2, 4],
    [2, 3, 4],
    [1, 5, 0],
  ]);
  const classes = areaBorderClasses([mesh], 7);
  assert.equal(classes[0], 0);
  const met = [
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 3],
    [2, 4],
    [3, 4],
    [1, 5],
  ];
  for (const [a, b] of met) assert.notEqual(classes[a!], classes[b!], `${a} and ${b} meet`);
  for (const code of [1, 2, 3, 4, 5, 6]) assert.ok(classes[code]! >= 1 && classes[code]! <= 4);
});

test('a map four classes cannot separate is refused', () => {
  // Five areas each meeting every other.
  const mesh = surface([
    [1, 2, 3],
    [1, 4, 5],
    [2, 4, 5],
    [3, 4, 5],
    [2, 3, 4],
    [1, 2, 5],
    [1, 3, 4],
  ]);
  assert.throws(() => areaBorderClasses([mesh], 6), /meets areas of all four border classes/);
});

test('packing keeps every published retinotopy value exactly, in its type and in the order the shader reads it', () => {
  const geometry = new BufferGeometry();
  const fields = {
    _field_x: [0, 1, 65535],
    _field_y: [7, 30000, 2],
    _prf_sigma: [65535, 0, 12345],
  };
  for (const [name, values] of Object.entries(fields)) {
    geometry.setAttribute(name, new BufferAttribute(Uint16Array.from(values), 1, true));
  }
  geometry.setAttribute('_visual_area', new BufferAttribute(Uint8Array.from([0, 1, 3]), 1));
  geometry.setAttribute('_wang_area', new BufferAttribute(Uint8Array.from([25, 0, 9]), 1));
  packVisualField(geometry, 'a-left');
  const field = geometry.getAttribute(VISUAL_FIELD) as BufferAttribute;
  assert.ok(field.array instanceof Uint16Array && field.normalized);
  assert.deepEqual([...field.array], [0, 7, 65535, 1, 30000, 0, 65535, 2, 12345]);
  const codes = geometry.getAttribute(VISUAL_CODES) as BufferAttribute;
  assert.ok(codes.array instanceof Uint8Array && !codes.normalized);
  assert.deepEqual([...codes.array], [0, 25, 1, 0, 3, 9]);
  for (const name of [...Object.keys(fields), '_visual_area', '_wang_area']) {
    assert.equal(geometry.getAttribute(name), undefined);
  }
});

test('every way a field can be published packs to the values three reads from it and writes back', () => {
  /** The packed arrays of one-wide `sources`, published as the three fields. */
  const packed = (sources: (BufferAttribute | InterleavedBufferAttribute)[]) => {
    const geometry = new BufferGeometry();
    ['_field_x', '_field_y', '_prf_sigma'].forEach((name, at) =>
      geometry.setAttribute(name, sources[at]!),
    );
    for (const name of ['_visual_area', '_wang_area']) {
      geometry.setAttribute(name, new BufferAttribute(new Uint8Array(sources[0]!.count), 1));
    }
    packVisualField(geometry, 'a-left');
    return geometry.getAttribute(VISUAL_FIELD) as BufferAttribute;
  };
  /** The same, an accessor at a time: what three itself makes of each value. */
  const byAccessor = (sources: (BufferAttribute | InterleavedBufferAttribute)[]) => {
    const { array, normalized, count } = sources[0]!;
    const Typed = array.constructor as new (length: number) => typeof array;
    const attribute = new BufferAttribute(new Typed(count * 3), 3, normalized);
    sources.forEach((source, component) => {
      for (let vertex = 0; vertex < count; vertex += 1) {
        attribute.setComponent(vertex, component, source.getX(vertex));
      }
    });
    return attribute;
  };
  /** An array holding every value of its type. */
  const every = <T extends Uint8Array | Uint16Array | Int16Array>(
    Typed: new (length: number) => T,
  ) => {
    const values = new Typed(
      2 ** (8 * (Typed as unknown as Uint8ArrayConstructor).BYTES_PER_ELEMENT),
    );
    values.forEach((_, at) => (values[at] = at));
    return values;
  };
  const interleaved = (values: Uint16Array) =>
    new InterleavedBufferAttribute(new InterleavedBuffer(values, 2), 1, 1, true);
  const cases: Record<string, () => (BufferAttribute | InterleavedBufferAttribute)[]> = {
    // Every value of the published type, and of the other unsigned one.
    'normalised Uint16': () =>
      [0, 1, 2].map(() => new BufferAttribute(every(Uint16Array), 1, true)),
    'normalised Uint8': () => [0, 1, 2].map(() => new BufferAttribute(every(Uint8Array), 1, true)),
    'plain Uint16': () => [0, 1, 2].map(() => new BufferAttribute(every(Uint16Array), 1)),
    // Three's signed decoding stops at -1, so its lowest value does not come back: not copied.
    'normalised Int16': () => [0, 1, 2].map(() => new BufferAttribute(every(Int16Array), 1, true)),
    'plain Float32': () =>
      [0, 1, 2].map(
        (at) => new BufferAttribute(Float32Array.of(-0, 0.1 + at, 1e-40, Infinity, -3.5e38), 1),
      ),
    'half floats': () =>
      [0, 1, 2].map((at) => new Float16BufferAttribute(Float32Array.of(0, 0.5, -2, 1024 + at), 1)),
    interleaved: () =>
      [0, 1, 2].map((at) => interleaved(Uint16Array.of(0, 9, 65535, 9, 1 + at, 9, 32768, 9))),
  };
  for (const [name, sources] of Object.entries(cases)) {
    const [mine, theirs] = [packed(sources()), byAccessor(sources())];
    assert.equal(mine.array.constructor, theirs.array.constructor, name);
    assert.equal(mine.normalized, theirs.normalized, name);
    assert.equal(mine.itemSize, 3, name);
    assert.ok(
      Buffer.from(mine.array.buffer).equals(Buffer.from(theirs.array.buffer)),
      `${name}: packed values`,
    );
  }
});
