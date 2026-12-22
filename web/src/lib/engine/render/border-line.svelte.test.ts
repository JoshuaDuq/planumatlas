import { expect, test } from 'vitest';
import {
  BufferAttribute,
  Color,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderTarget,
  WebGLRenderer,
  DataUtils,
} from 'three';
import { addBorderFeather, createFeatherPalette } from './border-material.ts';

// Real WebGL: whether the hairline is drawn, and how wide, is settled in the shader.
const SHADER_COMPILE_TIMEOUT_MS = 60_000;
const SIZE = 64;
const OWN = [0.8, 0.6, 0.4] as const;

/**
 * A parcel 8 mm wide filling the frame, whose left edge is its border with the parcel in slot 1: the
 * red of its middle row from that edge inwards, over its own red.
 */
function row(neighbour: readonly number[], shown = true): number[] {
  const geometry = new PlaneGeometry(0.008, 0.008, 8, 1);
  const count = geometry.getAttribute('position').count;
  const values = new Float32Array(count * 4);
  for (let vertex = 0; vertex < count; vertex++) {
    const inward = geometry.getAttribute('position').getX(vertex) + 0.004;
    values.set([1, Math.max(0, 1 - inward / 0.0015) / 2, 0, 0], vertex * 4);
  }
  geometry.setAttribute('_feather', new BufferAttribute(values, 4));
  const palette = createFeatherPalette(2);
  (palette.image.data as Float32Array).set([...OWN, 1, ...neighbour, shown ? 1 : 0]);
  palette.needsUpdate = true;
  const material = new MeshBasicMaterial({ color: new Color(...OWN), toneMapped: false });
  addBorderFeather(material, palette, true);

  const renderer = new WebGLRenderer();
  const target = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType });
  const camera = new OrthographicCamera(-0.004, 0.004, 0.004, -0.004, 0.01, 1);
  camera.position.z = 0.1;
  renderer.setRenderTarget(target);
  renderer.render(new Scene().add(new Mesh(geometry, material)), camera);
  const pixels = new Uint16Array(SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, SIZE / 2, SIZE, 1, pixels);
  for (const each of [geometry, material, palette, target, renderer]) each.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  return Array.from({ length: SIZE }, (_, x) => DataUtils.fromHalfFloat(pixels[x * 4]!) / OWN[0]);
}

test(
  'RENDER-37 a hairline marks the border of two parcels in different colours, and only there',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const drawn = row([0.1, 0.2, 0.9]);
    // One pixel inside the border is darkened; two pixels in, the parcel is its published colour.
    expect(drawn[0]).toBeLessThan(0.75);
    for (const red of drawn.slice(2)) expect(red).toBeCloseTo(1, 2);
    // Never the neighbour's colour: the darkening scales the parcel's own.
    expect(drawn[0]).toBeGreaterThan(0.5);

    for (const red of row([...OWN])) expect(red).toBeCloseTo(1, 2);
    for (const red of row([0.1, 0.2, 0.9], false)) expect(red).toBeCloseTo(1, 2);
  },
);
