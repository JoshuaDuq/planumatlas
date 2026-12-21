import { DirectionalLight, Group, HemisphereLight, PMREMGenerator, Vector3 } from 'three';
import type { Camera, Texture, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** The intensities of the light rig (`appearance.lighting` in the manifest). */
export interface LightingSettings {
  hemisphere: number;
  key: number;
  /** Where the key stands in view space; absent in a scan saved before it was published. */
  key_position?: readonly [number, number, number];
  fill: number;
  rim: number;
}

/** The blur given to the studio before it is prefiltered into the environment map. */
const STUDIO_BLUR = 0.04;

/**
 * The hemisphere light's sky in view space: up the screen and 16° toward the viewer, where it fell at
 * the CDMD anatomy's opening framing on a 1440 × 900 window.
 */
const SKY = new Vector3(0.008, 0.961, 0.275).normalize();

/** The studio and the generator that renders it into an environment map. Used once. */
export interface EnvironmentSource {
  room: RoomEnvironment;
  generator: PMREMGenerator;
}

/**
 * The studio and its generator, with every program the environment map is rendered with sent to
 * the GPU and none of it rendered. Rendering the map waits on each program it meets for the first
 * time, one after another, and holds the thread meanwhile; sent ahead, they link together while
 * the thread does other work, and the map's render finds them ready.
 *
 * The map's own render is gone through with `compile` in place of `render`, so each program is
 * asked for with the target and the lights it is later drawn with. The map this pass returns holds
 * nothing and is dropped.
 */
export function prepareEnvironment(renderer: WebGLRenderer): EnvironmentSource {
  const source = { room: new RoomEnvironment(), generator: new PMREMGenerator(renderer) };
  const { render } = renderer;
  renderer.render = (scene, camera) => void renderer.compile(scene, camera);
  try {
    source.generator.fromScene(source.room, STUDIO_BLUR).dispose();
  } finally {
    renderer.render = render;
  }
  return source;
}

/** Free a studio and generator that rendered no map. */
export function disposeEnvironment({ room, generator }: EnvironmentSource): void {
  room.dispose();
  generator.dispose();
}

/**
 * A soft studio environment plus lights that keep shape legible while orbiting. `source` is the
 * studio prepared ahead (`prepareEnvironment`), which this uses up; without one it is made here.
 */
export function createAnatomicalLighting(
  renderer: WebGLRenderer,
  camera: Camera,
  settings: LightingSettings,
  source: EnvironmentSource = {
    room: new RoomEnvironment(),
    generator: new PMREMGenerator(renderer),
  },
): { texture: Texture; dispose(): void } {
  const environment = source.generator.fromScene(source.room, STUDIO_BLUR);
  disposeEnvironment(source);

  const rig = new Group();
  const sky = new HemisphereLight(0xffffff, 0x777777, settings.hemisphere);
  // three aims a hemisphere light along its world position from the world origin, not from its
  // parent, so a zoom or pan would turn it: it takes the camera's rotation alone.
  const skyward = new Vector3();
  sky.updateMatrixWorld = () => {
    sky.matrixWorld.makeTranslation(skyward.copy(SKY).transformDirection(camera.matrixWorld));
  };
  rig.add(sky);
  const lights: [number, number, readonly [number, number, number]][] = [
    [0xffffff, settings.key, settings.key_position ?? [-1.5, 2, 1]],
    [0xffffff, settings.fill, [2, 0.3, 0.5]],
    [0xffffff, settings.rim, [0.4, 1, -2]],
  ];
  for (const [color, intensity, position] of lights) {
    const light = new DirectionalLight(color, intensity);
    light.position.set(...position);
    light.target.position.set(0, 0, -1);
    rig.add(light, light.target);
  }
  camera.add(rig);
  return {
    texture: environment.texture,
    dispose() {
      rig.removeFromParent();
      environment.dispose();
    },
  };
}
