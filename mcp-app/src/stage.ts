import {
  Box3,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// The decoder without WebAssembly, which a chat client's content policy blocks.
import { MeshoptDecoder } from '../node_modules/meshoptimizer/meshopt_decoder_reference.js';
import { crossing, PLANES, type Section } from './section.ts';
import type { Shown } from './server.ts';
import { colorOf, passes, type Tract } from './tracts.ts';

/**
 * Planum's first three highlight colours, then the one that stays furthest from them under
 * colour-vision deficiency: amber, next in Planum's order, is too close to green.
 */
export const COLORS = [
  'rgb(57, 135, 229)',
  'rgb(213, 81, 129)',
  'rgb(0, 131, 0)',
  'rgb(98, 80, 214)',
];
const TISSUE = new Color('#d0ada0');
/** Of the see-through cortex, as the site draws it: a hue would tint what lies inside. */
const VEIL = '#dcdcdc';
/** The slider's own, for the line it moves. */
const SECTION = '#7fd0cc';
/** What stands for the three directions in the key. */
export const DIRECTIONS = 'linear-gradient(90deg, #e5484d 33%, #46a758 33% 67%, #3e63dd 67%)';
/** A tapped part that has no colour of its own. */
export const TAPPED = '#ffffff';
/** The brain's outside, drawn around whatever is asked for. */
const SULCUS = /^destrieux:/;
const CONTEXT = /^desikan:|lobule|crus|vermis|midbrain|pons|medulla/;
const FIELD_OF_VIEW = 30;
/** A sulcus is a part of the cortex too, and is drawn this much nearer, over the same surface. */
const NEARER = 0.001;
/** Of a drawn streamline: thick enough to see, and no measure of anything. */
const STREAMLINE_RADIUS_MM = 0.3;
const rod = new CylinderGeometry(1, 1, 1, 5, 1, true);
const KEY_TURN = Math.PI / 24;

type Direction = [number, number, number];
export type Letter = 'R' | 'L' | 'S' | 'I' | 'P' | 'A';
export type Edges = Record<'left' | 'right' | 'top' | 'bottom', Letter>;

/** The model's axes: x right, y superior, z posterior. */
const ENDS: [Letter, Letter][] = [
  ['L', 'R'],
  ['I', 'S'],
  ['A', 'P'],
];

/** The anatomical direction nearest each edge of the picture. */
function edgesOf(camera: PerspectiveCamera): Edges {
  const [across, upward] = [0, 1].map((column) => {
    const direction = new Vector3().setFromMatrixColumn(camera.matrixWorld, column).toArray();
    const axis = direction.reduce(
      (best, value, index) => (Math.abs(value) > Math.abs(direction[best]!) ? index : best),
      0,
    );
    const [low, high] = ENDS[axis]!;
    return direction[axis]! > 0 ? [low, high] : [high, low];
  }) as [[Letter, Letter], [Letter, Letter]];
  return { left: across[0], right: across[1], bottom: upward[0], top: upward[1] };
}

/** Where the camera stands. */
function standpoint({ view, sides }: Shown): Direction {
  const outward = sides[0] === 'left' ? -1 : 1;
  switch (view) {
    case 'lateral':
      return [outward, 0, 0];
    case 'medial':
      return [-outward, 0, 0];
    // OrbitControls turns about one fixed axis, up. From a hair behind it, the back of the brain is
    // at the top seen from below, and the front seen from above.
    case 'inferior':
      return [0, -1, 0.001];
    case 'superior':
      return [0, 1, 0.001];
    // From the side, high enough to see over to the other hemisphere.
    case 'raised':
      return [outward, 0.6, 0];
    case 'oblique':
      // Nearer the side than the front: at 45° the letters at the edges would be a toss-up.
      return [outward * 0.8, 0.35, -0.7];
    // From above, the putamen and the caudate hide the pallidum and the subthalamic nucleus.
    case 'low':
      return [outward * 0.8, -0.35, -0.7];
  }
}

/** One rod for each straight step of the streamlines. */
function rods(id: string, { points, starts }: Tract) {
  const at = (point: number) =>
    new Vector3(
      points[point * 3]! / 1000,
      points[point * 3 + 2]! / 1000,
      -points[point * 3 + 1]! / 1000,
    );
  const mesh = new InstancedMesh(rod, undefined, points.length / 3 - (starts.length - 1));
  const place = new Object3D();
  const upright = new Vector3(0, 1, 0);
  const color = new Color();
  let count = 0;
  for (let line = 0; line + 1 < starts.length; line++) {
    for (let point = starts[line]!; point + 1 < starts[line + 1]!; point++) {
      const [from, to] = [at(point), at(point + 1)];
      const step = to.clone().sub(from);
      place.position.copy(from).add(to).divideScalar(2);
      place.scale.set(STREAMLINE_RADIUS_MM / 1000, step.length(), STREAMLINE_RADIUS_MM / 1000);
      place.quaternion.setFromUnitVectors(upright, step.normalize());
      place.updateMatrix();
      // The model counts R, S, −A.
      const [right, high, back] = step.toArray();
      mesh.setColorAt(count, color.setRGB(...colorOf([right, back, high]), SRGBColorSpace));
      mesh.setMatrixAt(count++, place.matrix);
    }
  }
  mesh.userData = { name: id, directions: mesh.instanceColor };
  return mesh;
}

const sideOf = (id: string) => /(^|[:-])(left|right)($|:)/.exec(id)?.[2];

export async function createStage(
  canvas: HTMLCanvasElement,
  glb: Promise<ArrayBuffer>,
  tracts: Promise<Map<string, Tract>>,
  onTurn: (edges: Edges) => void,
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 5);
  scene.add(camera, new HemisphereLight('#ffffff', '#5a5a64', 1.4));
  // The light turns with the camera, so no view faces an unlit side.
  const lamp = new DirectionalLight('#ffffff', 2.2);
  lamp.position.set(-0.4, 0.6, 1);
  camera.add(lamp);

  const { scene: model } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await glb, '');
  scene.add(model);
  const streams = await tracts;
  const meshes = new Map<string, Mesh<BufferGeometry>>();
  model.traverse((object: Object3D) => {
    // GLTFLoader strips the colons from `name` and keeps the original here.
    if (object instanceof Mesh) meshes.set(object.userData.name ?? object.name, object);
  });

  // Counted as transparent so that three.js draws them after what they are seen through.
  const lit = COLORS.map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.55, transparent: true }),
  );
  /** Lets the colours of the directions through. */
  const plain = new MeshStandardMaterial({ roughness: 0.55 });
  const tissue = new MeshStandardMaterial({ color: TISSUE, roughness: 0.6 });
  // Depth first, then colour: only the nearest cortex tints what lies behind it.
  const nearest = new MeshStandardMaterial({ colorWrite: false, transparent: true });
  // Clear where it faces the reader and dense where it turns away, so that the folds are seen to
  // pass in front.
  const sheer = (color: string, least: number) => {
    const material = new MeshStandardMaterial({
      color,
      roughness: 0.6,
      transparent: true,
      depthWrite: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float turned = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        diffuseColor.a = mix(${least}, 0.8, turned * turned);
        #include <opaque_fragment>`,
      );
    };
    material.customProgramCacheKey = () => `sheer ${least}`;
    return material;
  };
  const veil = sheer(VEIL, 0.12);
  const behind = COLORS.map((color) => sheer(color, 0.3));
  const front = COLORS.map((color) => sheer(color, 0));
  const over = COLORS.map((color) => {
    const material = new MeshStandardMaterial({
      color,
      roughness: 0.55,
      side: DoubleSide,
      transparent: true,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${NEARER}, 0.0));
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
      );
    };
    return material;
  });
  const tapped = new MeshStandardMaterial({ color: TAPPED, roughness: 0.6 });
  let touched: (() => void) | null = null;
  let seen = false;
  let asked = new Set<string>();
  /** Of those, the ones that others are seen through. */
  let sheers = new Set<string>();
  let around = new Set<string>();
  /** The brain's whole surface as drawn, whatever its colour. */
  let surface: string[] = [];
  const plane = new LineSegments(
    new BufferGeometry(), // Drawn after the see-through cortex, which hides its far side.
    new LineBasicMaterial({ color: SECTION, transparent: true }),
  );
  plane.renderOrder = 5;
  scene.add(plane);
  const veils = new Group();
  /** Forgets how near those structures are, before what they hold is drawn. */
  const fresh = new Mesh(new BufferGeometry(), nearest);
  fresh.frustumCulled = false;
  fresh.renderOrder = -1;
  fresh.onBeforeRender = () => renderer.clearDepth();
  scene.add(veils);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  // The wheel and a vertical swipe belong to the conversation.
  controls.enableZoom = false;

  const draw = () => {
    renderer.render(scene, camera);
    onTurn(edgesOf(camera));
  };
  controls.addEventListener('change', draw);
  const TURNS: Record<string, () => void> = {
    ArrowLeft: () => controls.rotateLeft(KEY_TURN),
    ArrowRight: () => controls.rotateLeft(-KEY_TURN),
    ArrowUp: () => controls.rotateUp(KEY_TURN),
    ArrowDown: () => controls.rotateUp(-KEY_TURN),
  };
  canvas.addEventListener('keydown', (event) => {
    const turn = TURNS[event.key];
    if (!turn) return;
    event.preventDefault();
    turn();
    controls.update();
  });

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frame();
    draw();
  };

  let radius = 0;
  /** Stands back until the whole brain, however it is turned, fits the narrower side. */
  function frame() {
    if (!radius) return;
    const half = (FIELD_OF_VIEW * Math.PI) / 360;
    const narrow = Math.min(half, Math.atan(Math.tan(half) * camera.aspect));
    const direction = camera.position.clone().sub(controls.target).normalize();
    const distance = radius / Math.sin(narrow);
    controls.minDistance = distance / 4;
    controls.maxDistance = distance;
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
  }
  new ResizeObserver(resize).observe(canvas);

  /** Where the section crosses a part, for the picture of it. */
  function cut(id: string, { plane: name, at }: Section) {
    if (streams.has(id)) return [];
    const { geometry, matrixWorld } = meshes.get(id)!;
    const { position } = geometry.attributes;
    const points = new Float32Array(position!.count * 3);
    const point = new Vector3();
    for (let index = 0; index < position!.count; index++) {
      point.fromBufferAttribute(position!, index).applyMatrix4(matrixWorld);
      points.set([point.x * 1000, -point.z * 1000, point.y * 1000], index * 3);
    }
    return crossing(points, geometry.index!.array, name, at);
  }

  const middle = new Vector3();
  /** Draws where the section crosses the brain's surface. */
  function trace(section: Section | null) {
    plane.visible = section !== null;
    if (section) {
      // Drawn a hair outside the surface, so that the surface does not hide it.
      const ends = surface.flatMap((id) => cut(id, section));
      plane.geometry.dispose();
      plane.geometry = new BufferGeometry().setFromPoints(
        Array.from({ length: ends.length / 2 }, (_, end) => {
          const { normal, across, up: upward } = PLANES[section.plane];
          const at = [0, 0, 0];
          at[normal] = section.at;
          at[across[0]] = across[1] * ends[end * 2]!;
          at[upward[0]] = upward[1] * ends[end * 2 + 1]!;
          return new Vector3(at[0]! / 1000, at[2]! / 1000, -at[1]! / 1000)
            .sub(middle)
            .multiplyScalar(1.006)
            .add(middle);
        }),
      );
    }
  }

  // A browser keeps about sixteen live 3D contexts and drops the oldest. A long conversation can
  // hold more views than that, so one out of sight gives its own back.
  const lending = renderer.getContext().getExtension('WEBGL_lose_context');
  canvas.addEventListener('webglcontextrestored', () => draw());
  if (lending) {
    let lent = false;
    new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting === !lent) return;
      lent = !entry!.isIntersecting;
      if (lent) lending.loseContext();
      else lending.restoreContext();
    }).observe(canvas);
  }

  return {
    /** Lets the wheel and a pinch zoom, where the view does not share them with a conversation. */
    zoomable(on: boolean) {
      controls.enableZoom = on;
      // OrbitControls sets this to `none`, which would stop a swipe from scrolling the chat.
      canvas.style.touchAction = on ? 'none' : 'pan-y';
    },
    /**
     * The part under a point of the page, and that point in the scan's millimetres: what was asked
     * for first, as it shows through.
     */
    partAt(x: number, y: number): { id: string; ras: [number, number, number] } | null {
      const box = canvas.getBoundingClientRect();
      const pointer = new Vector2(
        ((x - box.left) / box.width) * 2 - 1,
        1 - ((y - box.top) / box.height) * 2,
      );
      const ray = new Raycaster();
      ray.setFromCamera(pointer, camera);
      const hit = (ids: Set<string>) =>
        ray.intersectObjects([...ids].map((id) => meshes.get(id)!))[0];
      const own = hit(new Set([...asked].filter((id) => !sheers.has(id)))) ?? hit(sheers);
      const other = hit(around);
      const first = own && (seen || !other || own.distance <= other.distance) ? own : other;
      if (!first) return null;
      const { x: right, y: high, z: back } = first.point;
      return {
        id: first.object.userData.name ?? first.object.name,
        ras: [right * 1000, -back * 1000, high * 1000],
      };
    },
    /** Marks one part, or none. */
    mark(ids: string[]) {
      touched?.();
      const before = ids
        .filter((id) => !asked.has(id))
        .map((id) => meshes.get(id)!)
        .map((mesh) => ({ mesh, visible: mesh.visible, material: mesh.material }));
      for (const { mesh } of before) Object.assign(mesh, { visible: true, material: tapped });
      touched = () => {
        for (const { mesh, ...was } of before) Object.assign(mesh, was);
      };
      draw();
    },
    cut,
    /** Where the section crosses a tract's streamlines, one point each. */
    dots(id: string, { plane: name, at }: Section) {
      const tract = streams.get(id);
      return tract ? passes(tract, name, at) : [];
    },
    /** What a section can name beside the cortex, the small structures first. */
    nameable: [...meshes.keys()]
      .filter((id) => id.startsWith('learning:'))
      .toSorted((a, b) => Number(CONTEXT.test(a)) - Number(CONTEXT.test(b))),
    /** Moves the line that marks the section. */
    moveTo(section: Section) {
      trace(section);
      draw();
    },
    show(shown: Shown) {
      touched?.();
      touched = null;
      seen = shown.seeThrough;
      const color = new Map(
        shown.regions.flatMap(({ members }, index) =>
          members.map((id) => [
            id,
            shown.byDirection ? plain : (SULCUS.test(id) ? over : lit)[index]!,
          ]),
        ),
      );
      for (const id of color.keys()) {
        const tract = streams.get(id);
        if (!tract || meshes.has(id)) continue;
        const drawn = rods(id, tract);
        meshes.set(id, drawn);
        scene.add(drawn);
      }
      const missing = [...color.keys()].filter((id) => !meshes.has(id));
      if (missing.length) throw new Error(`No mesh for ${missing.join(', ')}.`);
      const oneSide = shown.view === 'medial' ? shown.sides[0] : null;
      veils.clear();
      veils.add(fresh);
      asked = new Set(color.keys());
      const through = new Map(
        shown.regions.flatMap(({ members, open: isOpen }, index) =>
          isOpen ? members.map((id) => [id, index]) : [],
        ),
      );
      sheers = new Set(through.keys());
      around = new Set();
      surface = [];
      for (const [id, mesh] of meshes) {
        const context = CONTEXT.test(id);
        const side = sideOf(id);
        const facing = !oneSide || !side || side === oneSide;
        if (context && facing) surface.push(id);
        if (context && facing && !color.has(id)) around.add(id);
        mesh.visible =
          (color.has(id) && !through.has(id)) || (!shown.seeThrough && context && facing);
        mesh.material = color.get(id) ?? tissue;
        if (mesh instanceof InstancedMesh) {
          mesh.instanceColor = shown.byDirection ? mesh.userData.directions : null;
        }
        const own = through.get(id);
        if (own === undefined && (!facing || !shown.seeThrough || !context || color.has(id)))
          continue;
        // A see-through structure is painted under what it holds, whose colour the key gives, and
        // its folds over it.
        const layers =
          own === undefined
            ? ([
                [3, nearest],
                [4, veil],
              ] as const)
            : ([
                [-3, nearest],
                [-2, behind[own]!],
                [1, nearest],
                [2, front[own]!],
              ] as const);
        for (const [order, material] of layers) {
          const layer = new Mesh(mesh.geometry, material);
          layer.applyMatrix4(mesh.matrixWorld);
          layer.renderOrder = order;
          veils.add(layer);
        }
      }
      scene.updateMatrixWorld(true);
      const outside = [...meshes].filter(([id]) => CONTEXT.test(id)).map(([, mesh]) => mesh);
      const bounds = new Box3();
      for (const mesh of outside) bounds.expandByObject(mesh);
      const center = bounds.getCenter(new Vector3());
      const point = new Vector3();
      radius = 0;
      for (const mesh of outside) {
        const { position } = mesh.geometry.attributes;
        for (let index = 0; index < position!.count; index++) {
          point.fromBufferAttribute(position!, index).applyMatrix4(mesh.matrixWorld);
          radius = Math.max(radius, point.distanceTo(center));
        }
      }
      middle.copy(center);
      trace(null);
      controls.target.copy(center);
      camera.position.copy(center).add(new Vector3(...standpoint(shown)));
      resize();
    },
  };
}
