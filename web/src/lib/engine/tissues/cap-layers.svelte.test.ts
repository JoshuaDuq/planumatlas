// In real WebGL: the programs Firefox on a Mac draws a cut with, against the one every other browser has.
import { afterEach, expect, test, vi } from 'vitest';
import {
  BoxGeometry,
  DirectionalLight,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { CAP_LAYER, WHOLE_CAP } from '../render/cap-layers.ts';
import { appearance } from '../render/test-support.ts';
import { centeredFrame, rasToWorld } from '../slices/coordinates.ts';
import { Volume } from '../slices/volume.ts';
import { createUserMapUniforms, setUserMapDisplay, setUserMapVolume } from '../user-map/overlay.ts';
import { TissueSections } from './gpu-sections.ts';
import type { CutModel } from './gpu-sections.ts';
import { BANDS, addSolidSources } from './solid-assets.ts';
import { createWhiteMatter } from './white-matter.ts';

const SHADER_COMPILE_TIMEOUT_MS = 120_000;
const SIZE = 32;
const FIREFOX_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:152.0) Gecko/20100101 Firefox/152.0';
const [LEFT, RIGHT] = ['destrieux:left:1', 'destrieux:left:2'] as const;
const GYRUS = 'wmparc:left:3024';

interface Cut {
  boundary: 'pial' | 'white';
  state?: Record<string, unknown>;
  maps?: number;
  /** The layers its program holds in Firefox on a Mac. */
  layers: number;
}

afterEach(() => vi.restoreAllMocks());

/** A 2 mm cube of four 1 mm columns, cut through its middle: labels 1 and 2 left and right, and an uneven scan. */
function draw({ boundary, state = {}, maps = 0 }: Cut, userAgent?: string) {
  if (userAgent) vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  const grid = {
    shape: [2, 2, 2] as [number, number, number],
    order: 'F',
    voxel_to_surface_ras_mm: [
      [1, 0, 0, -0.5],
      [0, 1, 0, -0.5],
      [0, 0, 1, -0.5],
      [0, 0, 0, 1],
    ],
  };
  const label = (region_id: string | null, color: number[]) => ({
    source_label_id: 0,
    region_id,
    kind: region_id ? 'cortex' : 'tissue',
    hemisphere: region_id ? 'left' : 'midline',
    color,
  });
  const metadata = {
    ...grid,
    labels: [label(null, [0, 0, 0]), label(LEFT, [23, 220, 60]), label(RIGHT, [200, 40, 90])],
  };
  const userMap = createUserMapUniforms();
  for (let slot = 0; slot < maps; slot++) {
    setUserMapDisplay(userMap, slot, {
      threshold: 0.5,
      max: 1,
      opacity: 0.5,
      colours: slot ? 'green-magenta' : 'red-yellow',
    });
    const values = Float32Array.from({ length: 16 }, (_, i) =>
      i % 2 ? 1 : (i >> (slot + 1)) % 2 ? 0.9 : 0,
    );
    setUserMapVolume(
      userMap,
      slot,
      { shape: [2, 2, 2], origin: [-0.5, -0.5, -0.5], spacing: 1 },
      values,
    );
  }
  const model = {
    manifest: { appearance },
    userMap,
    regions: new Map([LEFT, RIGHT, GYRUS].map((id) => [id, { id, hemisphere: 'left' }])),
    state: {
      atlas: 'destrieux',
      hemisphere: 'both',
      cortexVisible: true,
      cortexOpacity: 1,
      surfaceColor: 'atlas',
      isolatedRegion: null,
      ...state,
    },
  };
  const sections = new TissueSections(
    model as unknown as CutModel,
    new URL('https://example.invalid/'),
  );
  const scan = Uint8Array.from([60, 200, 90, 160, 120, 40, 220, 80]);
  sections.anatomy = sections.createAnatomy(new Volume(grid as never, scan));
  const codes = Uint16Array.from({ length: 8 }, (_, i) => (i % 2) + 1);
  const layer = sections.createLayer(metadata as never, new Volume(metadata as never, codes));
  // With parcel solids the white envelope shows its gyri; without, the pial one samples the labels.
  layer.wedged = boundary === 'white';
  sections.layers.set('destrieux', layer);
  const whiteMatter = createWhiteMatter(
    { applies_to: ['destrieux'], labels: [{ region_id: null }, { region_id: GYRUS }] },
    new Volume(
      grid as never,
      Uint8Array.from({ length: 8 }, (_, i) => i % 2),
    ) as never,
  );
  const source = new Mesh(
    new BoxGeometry(0.002, 0.002, 0.002),
    new MeshBasicMaterial({ side: DoubleSide }),
  );
  source.userData = { hemisphere: 'left', boundary };
  addSolidSources(
    sections.solids,
    [source] as never,
    sections.anatomy,
    appearance,
    BANDS.envelope,
    whiteMatter,
  );
  Object.assign(sections, { whiteMatter });
  sections.update(centeredFrame('coronal', [0, 0, 0]), 'destrieux');

  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  renderer.localClippingEnabled = true;
  const errors = vi.spyOn(console, 'error');
  const scene = new Scene();
  const sun = new DirectionalLight(0xffffff, Math.PI);
  sun.position.copy(rasToWorld([1, 5, 2]));
  scene.add(sections.group, sun);
  const camera = new OrthographicCamera(-0.0012, 0.0012, 0.0012, -0.0012, 0.0001, 1);
  camera.position.copy(rasToWorld([0, 10, 0]));
  camera.lookAt(0, 0, 0);
  const target = new WebGLRenderTarget(SIZE, SIZE, { stencilBuffer: true });
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
  expect(errors).not.toHaveBeenCalled();
  const layers = sections.solids.solids[0]!.cap.material.defines?.['CAP_LAYERS'] as
    number | undefined;
  target.dispose();
  sections.dispose();
  renderer.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  vi.restoreAllMocks();
  return { pixels, layers };
}

const { labels, hiddenGyri, scan, light, userMap0, userMap1 } = CAP_LAYER;
const hidden = (id: string) => ({ hiddenRegions: new Set([id]) });
const CUTS: Record<string, Cut> = {
  'white matter': { boundary: 'white', layers: WHOLE_CAP },
  'white matter under the scan': {
    boundary: 'white',
    state: { surfaceColor: 'mri' },
    layers: WHOLE_CAP,
  },
  'white matter under two maps': { boundary: 'white', maps: 2, layers: WHOLE_CAP },
  'a hidden gyrus': { boundary: 'white', state: hidden(GYRUS), layers: hiddenGyri | light },
  labels: { boundary: 'pial', layers: labels | light },
  'a hidden label': { boundary: 'pial', state: hidden(LEFT), layers: labels | light },
  'labels under the scan': {
    boundary: 'pial',
    state: { surfaceColor: 'mri', ...hidden(LEFT) },
    layers: labels | scan,
  },
  'labels under a map': { boundary: 'pial', maps: 1, layers: labels | light | userMap0 },
  'labels under the scan and two maps': {
    boundary: 'pial',
    state: { surfaceColor: 'mri' },
    maps: 2,
    layers: labels | scan | userMap0 | userMap1,
  },
};

test(
  'SHADER-38 each cut in Firefox on a Mac draws the pixels the one program draws, layer by layer',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const pictures = new Set<string>();
    for (const [name, cut] of Object.entries(CUTS)) {
      const whole = draw(cut);
      const split = draw(cut, FIREFOX_MAC);
      expect(whole.layers, name).toBeUndefined();
      expect(split.layers, name).toBe(cut.layers);
      expect(split.pixels, name).toEqual(whole.pixels);
      pictures.add(whole.pixels.join());
    }
    // Every cut shows its own layers: no two are the same picture.
    expect(pictures.size).toBe(Object.keys(CUTS).length);
  },
);
