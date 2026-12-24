import { expect, test } from 'vitest';
import {
  AmbientLight,
  BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { VISUAL_RESPONSE_THRESHOLD, predictedResponse } from '../../core/learning/visual-field.ts';
import type { Region } from '../../types/index.ts';
import { VISUAL_CODES, VISUAL_FIELD, createAnatomicalMaterial } from './materials.ts';
import { appearance } from './test-support.ts';

// Real WebGL: what a derivative reads beside a branch shows only in a drawn frame.
const SIZE = 128;
/** Every vertex of V1–V3 has its field here, 20 degrees right of fixation. */
const FIELD = { x: 20, y: 0, sigma: 2 };

/** A sheet whose middle is V1 and whose rim is outside V1–V3, turned so its triangles cross the pixels. */
function sheet() {
  const geometry = new PlaneGeometry(1, 1, 24, 24);
  const at = geometry.getAttribute('position');
  const constant = (value: number) =>
    new BufferAttribute(new Float32Array(at.count).fill(value), 1);
  for (const name of ['_sulc', '_openness', '_t1']) geometry.setAttribute(name, constant(0.5));
  const field = new BufferAttribute(new Float32Array(at.count * 3), 3);
  const codes = new BufferAttribute(new Float32Array(at.count * 2), 2);
  for (let vertex = 0; vertex < at.count; vertex += 1) {
    if (Math.hypot(at.getX(vertex), at.getY(vertex)) > 0.3) continue;
    field.setXYZ(vertex, FIELD.x, FIELD.y, FIELD.sigma);
    codes.setX(vertex, 1);
  }
  geometry.setAttribute(VISUAL_FIELD, field);
  geometry.setAttribute(VISUAL_CODES, codes);
  return geometry.rotateZ(0.3);
}

function draw(probe: Vector3, measured: number): Float32Array {
  const geometry = sheet();
  const material = createAnatomicalMaterial(
    new Mesh(geometry, new MeshStandardMaterial()),
    { id: 'r', kind: 'cortex' } as Region,
    {
      ...appearance,
      field_ranges: {
        ...appearance.field_ranges,
        _FIELD_X: [0, 1],
        _FIELD_Y: [0, 1],
        _PRF_SIGMA: [0, 1],
      },
    },
    {
      visualMix: { value: 1 },
      visualProbe: { value: probe },
      visualMeasured: { value: measured },
      visualAreasMix: { value: 0 },
      visualAreaClass: { value: new Float32Array(2) },
    },
  );
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  const scene = new Scene().add(new Mesh(geometry, material), new AmbientLight(0xffffff, 3));
  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 2);
  camera.position.z = 1;
  const target = new WebGLRenderTarget(SIZE, SIZE);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, bytes);
  target.dispose();
  material.dispose();
  renderer.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  return Float32Array.from(bytes);
}

/** Pixels redder than they are blue: the response's red–yellow scale, on a map otherwise grey. */
const coloured = (pixels: Float32Array) =>
  pixels.filter((value, at) => at % 4 === 0 && value - pixels[at + 2]! > 8).length;
const differing = (a: Float32Array, b: Float32Array) =>
  a.filter((value, at) => at % 4 === 0 && Math.abs(value - b[at]!) > 2).length;

test('a dot that drives V1–V3 less than the map colours leaves it grey, its border included', () => {
  const dot = (distance: number) => new Vector3(FIELD.x + distance, 0, 2);
  const response = predictedResponse(4.5, 2, FIELD.sigma);
  expect(response).toBeGreaterThan(0.1);
  expect(response).toBeLessThan(VISUAL_RESPONSE_THRESHOLD);
  expect(coloured(draw(dot(4.5), 8))).toBe(0);
  expect(coloured(draw(dot(0), 8))).toBeGreaterThan(1000);
});

test('no line of measured eccentricity is drawn where every vertex is well past it', () => {
  const none = new Vector3(0, 0, -1);
  expect(differing(draw(none, 8), draw(none, 1))).toBe(0);
});
