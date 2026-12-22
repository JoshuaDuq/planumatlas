import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Face, Material } from 'three';
import { describe, expect, test } from 'vitest';
import { anatomies, readModel } from '../../core/catalog/test-support.ts';
import type { Manifest } from '../../types/index.ts';
import { measureAt } from './vertex-measure.ts';

const RANGES = { _SULC: [-10, 20] as const };
const manifest = readModel<Manifest>(`${anatomies.default}/manifest.json`);

/** A hit a quarter of the way from vertex 0 to 1 and half way to 2. */
function hit(shown: 'thickness' | 'sulc' | null, codes = [51, 102, 153]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('_sulc', new BufferAttribute(new Uint8Array([0, 51, 255]), 1, true));
  const material = new MeshBasicMaterial();
  Object.assign(material.userData, {
    thicknessMix: { value: shown === 'thickness' ? 1 : 0 },
    sulcMix: { value: shown === 'sulc' ? 1 : 0 },
    thickness: { thicknessCodes: { value: { image: { data: new Uint8Array(codes) } } } },
  });
  return {
    face: { a: 0, b: 1, c: 2 } as Face,
    barycoord: new Vector3(0.25, 0.25, 0.5),
    object: new Mesh<BufferGeometry, Material>(geometry, material),
  } as unknown as Parameters<typeof measureAt>[0];
}

describe('the measure under the pointer', () => {
  test('is the thickness between the triangle’s vertices, in mm', () => {
    // Bytes 51, 102 and 153 are 1, 2 and 3 mm.
    const measure = measureAt(hit('thickness'), manifest, RANGES)!;
    expect(measure.kind).toBe('thickness');
    expect(measure.mm).toBeCloseTo(0.25 + 0.5 + 1.5, 6);
  });

  test('is the sulcal depth over the published span', () => {
    // 0, 0.2 and 1 of the way from -10 to 20 mm.
    const measure = measureAt(hit('sulc'), manifest, RANGES)!;
    expect(measure.kind).toBe('sulc');
    expect(measure.mm).toBeCloseTo(-10 + 30 * (0.25 * 0.2 + 0.5), 5);
  });

  test('is none beside an unmeasured vertex, or while the cortex shows no measure', () => {
    expect(measureAt(hit('thickness', [0, 102, 153]), manifest, RANGES)).toBeNull();
    expect(measureAt(hit(null), manifest, RANGES)).toBeNull();
  });
});
