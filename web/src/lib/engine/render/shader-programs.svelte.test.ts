import { expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import {
  AmbientLight,
  BufferAttribute,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';
import type { AnatomicalUserData } from './materials.ts';
import { cutSamples, programKinds, surfaceSamples } from '../programs-ahead.ts';
import { requirePrograms } from './renderer.ts';
import { patchCombinations, publishedCortex } from './test-support.ts';

// Real WebGL: nothing else proves a patched shader compiles and links. Each distinct combination of
// patches is drawn once on one shared renderer at a desktop viewport and again at a phone viewport,
// where the cortex compiles only its active maps, so a program two combinations share, or that fails
// to link, shows in the renderer's program list. Only the cortex differs between the two.
const COMPILE_TIMEOUT_MS = 120_000;
const DISTINCT = 26;
const CORTICAL = 15;

test(
  'SHADER-35 every combination of patches the app uses links under real WebGL, on desktop and on a phone, and gets its own program',
  { timeout: COMPILE_TIMEOUT_MS },
  async () => {
    const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
    renderer.debug.checkShaderErrors = true;
    const camera = new PerspectiveCamera();
    camera.position.z = 1;
    const materials: { dispose(): void }[] = [];
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ] as const) {
      await page.viewport(width, height);
      const combinations = patchCombinations();
      expect(combinations.size).toBe(DISTINCT);
      for (const [name, material] of combinations) {
        const scene = new Scene();
        scene.add(new Mesh(new PlaneGeometry(0.1, 0.1), material));
        try {
          renderer.render(scene, camera);
        } catch (error) {
          throw new Error(`${name} at ${width}: ${(error as Error).message}`);
        }
        materials.push(material);
      }
    }
    const programs = renderer.info.programs! as unknown as {
      name: string;
      cacheKey: string;
      diagnostics?: { runnable: boolean };
    }[];
    expect(programs).toHaveLength(DISTINCT + CORTICAL);
    const failed = programs
      .filter((program) => program.diagnostics && !program.diagnostics.runnable)
      .map(
        (program) =>
          `${program.name} ${program.cacheKey.slice(-80)}: ${JSON.stringify(program.diagnostics)}`,
      );
    expect(failed).toEqual([]);
    for (const material of materials) material.dispose();
    renderer.dispose();
    // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
    renderer.forceContextLoss();
  },
);

// At sixteen active attributes, the most WebGL 2 guarantees and gl_VertexID among them, Chrome on some
// phones and tablets failed to link the cortex, and it was never drawn.
const CORTEX_ATTRIBUTES = 13;
// WebGL 2 guarantees sixteen texture units to each stage; the cortex reads its bytes in the vertex stage.
const CORTEX_SAMPLERS = 16;

test('SHADER-36 the cortex as dressed on CDMD links with three of the sixteen vertex attributes WebGL 2 guarantees free, and within sixteen texture units', async () => {
  await page.viewport(1280, 800);
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  renderer.debug.checkShaderErrors = true;
  const camera = new PerspectiveCamera();
  camera.position.z = 1;
  const { material, materials } = publishedCortex();
  const scene = new Scene();
  scene.add(new Mesh(new PlaneGeometry(0.1, 0.1), material));
  renderer.render(scene, camera);
  const programs = renderer.info.programs! as unknown as { program: WebGLProgram }[];
  expect(programs).toHaveLength(1);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const { program } = programs[0]!;
  expect(gl.getProgramParameter(program, gl.LINK_STATUS)).toBe(true);
  expect(gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES)).toBeLessThanOrEqual(
    CORTEX_ATTRIBUTES,
  );
  const uniforms = Array.from(
    { length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number },
    (_, index) => gl.getActiveUniform(program, index)!,
  );
  const samplerTypes: number[] = [
    gl.SAMPLER_2D,
    gl.SAMPLER_3D,
    gl.SAMPLER_CUBE,
    gl.UNSIGNED_INT_SAMPLER_3D,
  ];
  const samplers = uniforms.filter(({ type }) => samplerTypes.includes(type));
  // The borders' bytes are drawn by the dressed cortex, within the units every GPU has.
  expect(samplers.map(({ name }) => name)).toContain('bordersCodes');
  expect(samplers.length).toBeLessThanOrEqual(CORTEX_SAMPLERS);
  materials.dispose();
  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
});

test(
  'on a phone every program compiled ahead for a map links, within the attributes a phone can link',
  { timeout: COMPILE_TIMEOUT_MS },
  async () => {
    await page.viewport(390, 844);
    const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
    const { material, materials } = publishedCortex();
    const mesh = Object.assign(new Mesh(new PlaneGeometry(0.1, 0.1), material), {
      userData: { cortical: true },
    });
    const kinds = programKinds({
      layers: new Map([['layer', { meshes: [mesh] }]]) as never,
      whiteMatterSurfaces: null,
    });
    const samples = [...surfaceSamples(kinds, { retinotopy: {} } as never), ...cutSamples(kinds)];
    // The seven published maps, the depth twin plain and clipped, Focus, and the two a cut draws.
    expect(samples).toHaveLength(12);
    renderer.localClippingEnabled = true;
    await renderer.compileAsync(new Group().add(...samples), new PerspectiveCamera(), new Scene());
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const programs = renderer.info.programs! as unknown as { program: WebGLProgram }[];
    expect(programs.length).toBeGreaterThanOrEqual(samples.length);
    for (const { program } of programs) {
      expect(gl.getProgramParameter(program, gl.LINK_STATUS)).toBe(true);
      expect(gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES)).toBeLessThanOrEqual(
        CORTEX_ATTRIBUTES,
      );
    }
    materials.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  },
);

test(
  'the phone draws the cortex without unused maps and restores its colours after changing layers',
  { timeout: COMPILE_TIMEOUT_MS },
  async () => {
    await page.viewport(320, 546);
    const renderer = new WebGLRenderer();
    renderer.setSize(8, 8);
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const camera = new PerspectiveCamera();
    camera.position.z = 1;
    const { material, materials } = publishedCortex();
    const data = material.userData as AnatomicalUserData;
    const geometry = new PlaneGeometry(1, 1);
    geometry.setAttribute('_network', new BufferAttribute(new Uint8Array(4).fill(1), 1));
    const scene = new Scene();
    scene.add(new Mesh(geometry, material), new AmbientLight(0xffffff, Math.PI));
    const draw = () => {
      renderer.render(scene, camera);
      const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;
      expect(gl.getProgramParameter(program, gl.LINK_STATUS)).toBe(true);
      const pixel = new Uint8Array(4);
      gl.readPixels(4, 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      expect(gl.getError()).toBe(gl.NO_ERROR);
      return { program, rgb: pixel.slice(0, 3) };
    };
    try {
      const atlas = draw();
      expect(Math.max(...atlas.rgb)).toBeGreaterThan(0);
      // Position, normal, feather, sulcal depth, openness, T1 and (with atlas borders) gl_VertexID.
      expect(gl.getProgramParameter(atlas.program, gl.ACTIVE_ATTRIBUTES)).toBeLessThanOrEqual(7);
      expect(gl.getUniformLocation(atlas.program, 'networkPalette')).toBeNull();
      expect(gl.getUniformLocation(atlas.program, 'thicknessCodes')).toBeNull();
      expect(gl.getUniformLocation(atlas.program, 'visualMix')).toBeNull();

      data.networkMix!.value = 1;
      const network = draw();
      expect(network.rgb).not.toEqual(atlas.rgb);
      data.networkMix!.value = 0;
      for (const [mix, uniform] of [
        [data.territoryMix!, 'territoryPalette'],
        [data.thicknessMix!, 'thicknessCodes'],
        [data.network17Mix!, 'network17Codes'],
        [data.sulcMix!, 'sulcMix'],
        [materials.visualField!.visualMix, 'visualMix'],
        [materials.circuitMap!.circuitMapMix, 'circuitMapCodes'],
      ] as const) {
        mix.value = 1;
        const { program } = draw();
        expect(gl.getUniformLocation(program, uniform), uniform).not.toBeNull();
        expect(gl.getUniformLocation(program, 'networkPalette')).toBeNull();
        mix.value = 0;
      }
      data.userMapReady[1].value = true;
      expect(draw().program).toBe(atlas.program);
      materials.userMap['userMapOn1']!.value = true;
      expect(gl.getUniformLocation(draw().program, 'userMapReady1')).not.toBeNull();
      materials.userMap['userMapOn1']!.value = false;
      expect(draw().program).toBe(atlas.program);
      data.userMapReady[1].value = false;
      expect(draw().rgb).toEqual(atlas.rgb);
      data.networkMix!.value = 1;
      const again = draw();
      expect(again.program).toBe(network.program);
      expect(again.rgb).toEqual(network.rgb);
    } finally {
      geometry.dispose();
      material.dispose();
      materials.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  },
);

test('BOOT-38 a program the browser refuses is an error, not a part missing from the picture', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  const camera = new PerspectiveCamera();
  const drawn = async (fragmentShader: string) => {
    const root = new Group();
    const mesh = new Mesh(new PlaneGeometry(0.1, 0.1), new ShaderMaterial({ fragmentShader }));
    mesh.name = 'cortex';
    root.add(mesh);
    await renderer.compileAsync(root, camera, new Scene());
    return root;
  };
  const good = await drawn('void main() { gl_FragColor = vec4(1.0); }');
  const refused = await drawn('void main() { gl_FragColor = undeclared; }');
  expect(() => requirePrograms(renderer, good)).not.toThrow();
  expect(() => requirePrograms(renderer, refused)).toThrow(
    expect.objectContaining({ code: 'shader-failed' }),
  );
  // Why it was refused stays in the console.
  expect(logged.mock.calls.flat().join(' ')).toContain('undeclared');
  // A lost context answers that no program linked, and its restoration compiles them again.
  renderer.forceContextLoss();
  expect(() => requirePrograms(renderer, refused)).not.toThrow();
  renderer.dispose();
});
