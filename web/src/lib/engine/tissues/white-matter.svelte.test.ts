// In real WebGL: the colour a chosen gyrus's white matter takes on a cut.
import { expect, test } from 'vitest';
import {
  Color,
  Data3DTexture,
  DirectionalLight,
  FloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  UnsignedByteType,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { appearance } from '../render/test-support.ts';
import { Volume } from '../slices/volume.ts';
import { createSolidMaterial } from './solid-material.ts';
import { createWhiteMatter } from './white-matter.ts';

const SHADER_COMPILE_TIMEOUT_MS = 30_000;
const PRECENTRAL = 'wmparc:left:3024';
const INSULA = 'wmparc:left:3035';
const ACCENT = '#28615d';

type Rgb = [number, number, number];

const luma = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The linear colour of a white-matter cap that lies wholly in the precentral parcel. */
function draw(selected: string | null): Rgb {
  const record = {
    shape: [2, 2, 2] as [number, number, number],
    order: 'F',
    voxel_to_surface_ras_mm: [
      [1, 0, 0, -0.5],
      [0, 1, 0, -0.5],
      [0, 0, 1, -0.5],
      [0, 0, 0, 1],
    ],
    applies_to: ['destrieux'],
    labels: [{ region_id: null }, { region_id: PRECENTRAL }, { region_id: INSULA }],
  };
  const matter = createWhiteMatter(
    record,
    new Volume(record as never, new Uint8Array(8).fill(1)) as never,
  );
  matter.update({ atlas: 'destrieux', isolatedRegion: null });
  matter.markWith(ACCENT);
  matter.setHighlight({ selected });

  const scan = new Data3DTexture(new Uint8Array(8).fill(128), 2, 2, 2);
  scan.format = RedFormat;
  scan.type = UnsignedByteType;
  scan.minFilter = LinearFilter;
  scan.magFilter = LinearFilter;
  scan.unpackAlignment = 1;
  scan.needsUpdate = true;
  const material = createSolidMaterial(
    { texture: scan, worldToVoxel: new Matrix4(), volume: { shape: [2, 2, 2] } },
    appearance,
    matter,
  );
  material.color.set(appearance.tissue.white);
  material.userData['tissueVariation'].value = 0;

  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  const scene = new Scene();
  scene.add(new Mesh(new PlaneGeometry(0.0005, 0.0005), material));
  const sun = new DirectionalLight(0xffffff, Math.PI);
  sun.position.set(0, 0, 1);
  scene.add(sun);
  const camera = new OrthographicCamera(-0.00025, 0.00025, 0.00025, -0.00025, 0.001, 1);
  camera.position.z = 0.01;
  const target = new WebGLRenderTarget(4, 4, { type: FloatType });
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  const pixel = new Float32Array(4);
  renderer.readRenderTargetPixels(target, 1, 1, 1, 1, pixel);
  target.dispose();
  material.dispose();
  scan.dispose();
  matter.dispose();
  renderer.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  return [pixel[0]!, pixel[1]!, pixel[2]!];
}

test(
  'the chosen parcel takes the accent hue at the brightness of the tissue, and no other parcel does',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const plain = draw(null);
    const chosen = draw(PRECENTRAL);
    // White matter is warm (red over blue); the accent is not.
    expect(plain[0]).toBeGreaterThan(plain[2]);
    const accent = new Color(ACCENT);
    expect(accent.b).toBeGreaterThan(accent.r);
    expect(chosen[2]).toBeGreaterThan(1.5 * chosen[0]);
    expect(luma(chosen) / luma(plain)).toBeCloseTo(1, 1);
    draw(INSULA).forEach((channel, index) => expect(channel).toBeCloseTo(plain[index]!, 3));
  },
);
