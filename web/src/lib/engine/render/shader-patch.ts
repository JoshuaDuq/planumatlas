import type { Material, WebGLProgramParametersWithUniforms } from 'three';

/** Run each shader edit after the previous one and keep their cache keys in the same order. */
export function patchShader(
  material: Material,
  suffix: string,
  edit: (shader: WebGLProgramParametersWithUniforms) => void,
): void {
  const compile = material.onBeforeCompile;
  // The default key depends on the hook itself, so read it before replacing the hook.
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    edit(shader);
  };
  material.customProgramCacheKey = () => `${key}-${suffix}`;
}
