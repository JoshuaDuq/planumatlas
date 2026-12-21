import { expect, test } from 'vitest';
import {
  Color,
  DirectionalLight,
  DoubleSide,
  FloatType,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import type { Region } from '../../types/index.ts';
import { createAnatomicalMaterial, setFoldTone } from './materials.ts';
import type { AnatomicalUserData, Appearance, CircuitMapShared } from './materials.ts';
import { appearance } from './test-support.ts';

const SHADER_COMPILE_TIMEOUT_MS = 30_000;
const TONE = [0.8, 1.02, 1.05] as const;
const toned: Appearance = {
  ...appearance,
  folds: { ...appearance.folds, tissue_tone: TONE, specular_strength: 1 },
};

interface Patch {
  openness: number;
  tissue: boolean;
  colour: string;
  look?: Appearance;
  kind?: 'cortex' | 'structure';
  map?: boolean;
}

/** The colour a flat patch of cortex shows, lit from beside the viewer, its whole surface as open as given. */
function shown({
  openness,
  tissue,
  colour,
  look = toned,
  kind = 'cortex',
  map = false,
}: Patch): Color {
  const geometry = new PlaneGeometry(0.02, 0.02);
  const field = (value: number) => new Float32BufferAttribute(new Float32Array(4).fill(value), 1);
  geometry.setAttribute('_openness', field(openness));
  if (kind === 'cortex') {
    geometry.setAttribute('_t1', field(0.5));
    // As deep as a fold is measured where it is shut, a crown where it is open.
    geometry.setAttribute('_sulc', field(1 - openness));
  }
  const circuitMap: CircuitMapShared | null = map
    ? {
        circuitMapMix: { value: 1 },
        circuitMapPart: { value: 0 },
        circuitMapPalette: { value: null },
        circuitMapBase: { value: new Vector3(0.4, 0.4, 0.4) },
      }
    : null;
  const material = createAnatomicalMaterial(
    new Mesh(geometry, new MeshStandardMaterial({ color: colour, side: DoubleSide })),
    { id: 'r', kind } as Region,
    look,
    null,
    undefined,
    { network: null, territory: null, thickness: null, network17: null, circuitMap },
  );
  const userData = material.userData as AnatomicalUserData;
  if (userData.tissueVariation) userData.tissueVariation.value = 0;
  setFoldTone(userData, look, tissue);
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  const scene = new Scene();
  const light = new DirectionalLight(0xffffff, Math.PI);
  light.position.set(0.05, 0.05, 1);
  scene.add(new Mesh(geometry, material), light);
  const camera = new OrthographicCamera(-0.005, 0.005, 0.005, -0.005, 0.001, 1);
  camera.position.z = 0.1;
  const target = new WebGLRenderTarget(4, 4, { type: FloatType });
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  const pixels = new Float32Array(4 * 4 * 4);
  renderer.readRenderTargetPixels(target, 0, 0, 4, 4, pixels);
  target.dispose();
  material.dispose();
  renderer.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  return new Color(pixels[0], pixels[1], pixels[2]);
}

const redness = ({ r, b }: Color) => r / b;

test(
  'a fold keeps the lights’ highlight out by the published strength, and none is lost on a crown',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    // Black tissue shows the highlight alone.
    const highlight = (openness: number, look?: Appearance) =>
      shown({ openness, tissue: false, colour: '#000000', ...(look && { look }) }).g;
    const crown = highlight(1);
    expect(crown).toBeGreaterThan(1e-3);
    expect(highlight(0)).toBeLessThan(crown * 0.01);
    // A scan saved before the strength was published is drawn as it was.
    const { specular_strength: _strength, ...folds } = toned.folds;
    expect(highlight(0, { ...toned, folds })).toBeCloseTo(crown, 5);
  },
);

test(
  'a fold is warmer than a crown under tissue colour, and keeps a published colour’s hue',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    for (const kind of ['cortex', 'structure'] as const) {
      const patch = { colour: '#9a9a9a', kind };
      const crown = redness(shown({ ...patch, openness: 1, tissue: true }));
      expect(crown).toBeCloseTo(1, 3);
      expect(redness(shown({ ...patch, openness: 0, tissue: true })), kind).toBeGreaterThan(1.05);
      expect(redness(shown({ ...patch, openness: 0, tissue: false })), kind).toBeCloseTo(1, 3);
    }
  },
);

test(
  'a map drawn over tissue colour keeps its grey in a fold',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const fold = shown({ openness: 0, tissue: true, colour: '#d0ada0', map: true });
    expect(fold.g).toBeGreaterThan(0.05);
    expect(redness(fold)).toBeCloseTo(1, 3);
  },
);
