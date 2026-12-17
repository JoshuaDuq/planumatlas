import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import type { Camera, Material, Mesh, Object3D, WebGLRenderer } from 'three';
import { createAnatomicalLighting, disposeEnvironment, prepareEnvironment } from './lighting.ts';
import type { LightingSettings } from './lighting.ts';

const SETTINGS: LightingSettings = { hemisphere: 0.28, key: 1.8, fill: 0.5, rim: 0.7 };

/** One request the map's maker put to the renderer: what was asked, of which subject, into which target. */
interface Request {
  asked: 'compile' | 'render';
  subject: Object3D;
  /** The materials the subject would be drawn with, at the time of asking. */
  materials: Material[];
  target: object | null;
  face: number;
  level: number;
}

/** A renderer that draws nothing and records what the environment map's maker asks of it. */
function recorder() {
  const requests: Request[] = [];
  let target: object | null = null;
  let face = 0;
  let level = 0;
  const record = (asked: Request['asked']) => (subject: Object3D) => {
    const materials = new Set<Material>();
    subject.traverse((object) => {
      const material = (object as Mesh).material as Material | Material[] | undefined;
      for (const one of [material ?? []].flat()) materials.add(one);
    });
    requests.push({ asked, subject, materials: [...materials], target, face, level });
    return materials;
  };
  const renderer = {
    isWebGLRenderer: true,
    coordinateSystem: 2000,
    state: { buffers: { depth: { getReversed: () => false } } },
    xr: { enabled: false },
    autoClear: false,
    autoClearColor: false,
    autoClearDepth: false,
    autoClearStencil: false,
    getClearColor: (colour: Color) => colour.set(0x000000),
    getRenderTarget: () => target,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => level,
    setRenderTarget(next: object | null, nextFace = 0, nextLevel = 0) {
      target = next;
      face = nextFace;
      level = nextLevel;
    },
    clearDepth() {},
    render: record('render'),
    compile: record('compile'),
  };
  return { renderer: renderer as unknown as WebGLRenderer, requests };
}

afterEach(() => {
  vi.restoreAllMocks();
});

test('preparing the environment asks for every program its render draws with, on the same targets, and draws nothing', () => {
  const { renderer, requests } = recorder();
  const draw = renderer.render;
  const studio = prepareEnvironment(renderer);

  assert.equal(renderer.render, draw);
  assert.ok(requests.length > 0);
  assert.ok(requests.every(({ asked }) => asked === 'compile'));
  const prepared = requests.splice(0);
  // The pass leaves the renderer on the target it found, and the application's clear settings alone.
  assert.equal(renderer.getRenderTarget(), null);
  assert.equal(renderer.autoClear, false);

  const camera = new PerspectiveCamera();
  const lighting = createAnatomicalLighting(renderer, camera, SETTINGS, studio);
  assert.ok(requests.every(({ asked }) => asked === 'render'));

  // The render asks, in order, for the same subjects with the same materials on the same face and
  // level. The studio is drawn into the one source target both passes share; the rest goes into
  // the map, which is the prepared pass's dropped one and then the lighting's own.
  const [source] = [prepared[0]!.target];
  const role = (request: Request) => (request.target === source ? 'source' : 'map');
  const shape = (list: Request[]) =>
    list.map((request) => ({
      subject: request.subject,
      materials: request.materials,
      into: role(request),
      face: request.face,
      level: request.level,
    }));
  assert.deepEqual(shape(requests), shape(prepared));
  assert.equal(requests[0]!.subject, studio.room);
  assert.equal(requests[0]!.target, source);
  const maps = (list: Request[]) =>
    new Set(list.filter((r) => role(r) === 'map').map((r) => r.target));
  assert.equal(maps(prepared).size, 1);
  assert.equal(maps(requests).size, 1);
  const [map] = maps(requests) as Set<{ texture: unknown }>;
  assert.equal(lighting.texture, map!.texture);
  assert.notEqual(map, [...maps(prepared)][0]);
  // Several programs: the studio's own materials, the blur and the two prefilters.
  assert.ok(new Set(prepared.flatMap(({ materials }) => materials)).size >= 6);
  lighting.dispose();
});

test('a program that cannot be made leaves the renderer drawing as before', () => {
  const { renderer } = recorder();
  const draw = renderer.render;
  renderer.compile = () => {
    throw new Error('The shader did not compile.');
  };
  assert.throws(() => prepareEnvironment(renderer), /did not compile/);
  assert.equal(renderer.render, draw);
});

test('the studio is used up by the lighting it renders, prepared or not, and freed unused on request', () => {
  const rigOf = (camera: Camera) =>
    camera.children
      .filter((child): child is Group => child instanceof Group)
      .flatMap((group) => group.children)
      .filter((child) => child instanceof HemisphereLight || child instanceof DirectionalLight);

  const { renderer, requests } = recorder();
  const studio = prepareEnvironment(renderer);
  const freed = {
    room: vi.spyOn(studio.room, 'dispose'),
    maker: vi.spyOn(studio.generator, 'dispose'),
  };
  const camera = new PerspectiveCamera();
  const lighting = createAnatomicalLighting(renderer, camera, SETTINGS, studio);
  assert.deepEqual([freed.room.mock.calls.length, freed.maker.mock.calls.length], [1, 1]);
  assert.equal(rigOf(camera).length, 4);
  lighting.dispose();
  assert.equal(rigOf(camera).length, 0);

  // Without a prepared studio the lighting makes one, and asks for the same renders.
  const prepared = requests.filter(({ asked }) => asked === 'render').length;
  requests.length = 0;
  const own = createAnatomicalLighting(renderer, camera, SETTINGS);
  assert.ok(requests.every(({ asked }) => asked === 'render'));
  assert.equal(requests.length, prepared);
  assert.notEqual(requests[0]!.subject, studio.room);
  own.dispose();

  const unused = prepareEnvironment(renderer);
  const unusedFreed = [vi.spyOn(unused.room, 'dispose'), vi.spyOn(unused.generator, 'dispose')];
  disposeEnvironment(unused);
  assert.deepEqual(
    unusedFreed.map((spy) => spy.mock.calls.length),
    [1, 1],
  );
});

test('the sky stays where it is on the screen however far the camera is and wherever it looks', () => {
  const { renderer } = recorder();
  const camera = new PerspectiveCamera();
  const scene = new Scene();
  scene.add(camera);
  const lighting = createAnatomicalLighting(renderer, camera, SETTINGS);
  let sky: HemisphereLight | undefined;
  camera.traverse((object) => {
    if (object instanceof HemisphereLight) sky = object;
  });
  const look = new Vector3(-0.8, 0.35, -0.4).normalize();
  const directions = [0.29, 2.5].flatMap((distance) =>
    [new Vector3(), new Vector3(0.03, -0.02, 0.05)].map((target) => {
      camera.position.copy(target).addScaledVector(look, distance);
      camera.lookAt(target);
      scene.updateMatrixWorld();
      // As three's WebGLLights reads a hemisphere light's direction in view space.
      return new Vector3()
        .setFromMatrixPosition(sky!.matrixWorld)
        .transformDirection(camera.matrixWorldInverse);
    }),
  );
  // Where the rig's sky fell at the CDMD anatomy's opening framing on a 1440 × 900 window.
  const opening = new Vector3(0.0078, 0.9613, 0.2752);
  for (const direction of directions) {
    assert.ok(direction.distanceTo(directions[0]!) < 1e-12, `${direction.toArray()}`);
    assert.ok(direction.distanceTo(opening) < 1e-3, `${direction.toArray()}`);
  }
  lighting.dispose();
});
