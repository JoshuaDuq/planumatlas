import { expect, test } from 'vitest';
import { Mesh, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import type { Region } from '../../types/index.ts';
import { createAnatomicalMaterial } from './materials.ts';
import { appearance, corticalMesh } from './test-support.ts';

// Real WebGL: whether the shader reads `ior` and `specularIntensity` is settled by its compiled program.
const SHADER_COMPILE_TIMEOUT_MS = 30_000;

test(
  'a region surface compiles with the manifest ior and specular intensity',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
    renderer.debug.checkShaderErrors = true;
    const camera = new PerspectiveCamera();
    camera.position.z = 1;
    const material = createAnatomicalMaterial(
      corticalMesh(false) as never,
      { id: 'r', kind: 'cortex' } as Region,
      appearance,
    );
    const scene = new Scene();
    scene.add(new Mesh(new PlaneGeometry(0.1, 0.1), material));
    renderer.render(scene, camera);
    const [{ program }] = renderer.info.programs! as unknown as [{ program: WebGLProgram }];
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const active = Array.from(
      { length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number },
      (_, index) => gl.getActiveUniform(program, index)!.name,
    );
    // Declared and read only under IOR and USE_SPECULAR, which PHYSICAL defines.
    expect(active).toEqual(expect.arrayContaining(['ior', 'specularIntensity']));
    material.dispose();
    renderer.dispose();
    // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
    renderer.forceContextLoss();
  },
);
