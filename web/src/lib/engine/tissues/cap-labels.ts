import { Matrix4, Vector2, Vector3 } from 'three';
import type { Data3DTexture, DataTexture, IUniform, Material } from 'three';
import type { DisplaySettings } from '../../types/index.ts';
import { CAP_LAYER, inCapLayer } from '../render/cap-layers.ts';
import { patchShader } from '../render/shader-patch.ts';
import { LABEL_AT } from './label-sampling.ts';

/** The uniforms a cap reads its sampled labels from. */
export interface CapLabelUniforms {
  capLabelsEnabled: IUniform<boolean>;
  /** The sampled label's colour paints the cap, as the voxel cut would; under MRI the scan does. */
  capLabelsColour: IUniform<boolean>;
  capLabelVolume: IUniform<Data3DTexture | null>;
  capLabelPalette: IUniform<DataTexture | null>;
  capWorldToLabels: IUniform<Matrix4>;
  capLabelShape: IUniform<Vector3>;
  capHighlightCodes: IUniform<Vector2>;
  capHighlightLifts: IUniform<Vector2>;
  capIsolated: IUniform<boolean>;
  [uniform: string]: IUniform;
}

/** The part of a cut layer that the caps sample. */
export interface CutLayer {
  texture: Data3DTexture;
  palette: DataTexture;
  wedged: boolean;
  uniforms: {
    worldToVoxel: IUniform<Matrix4>;
    volumeShape: IUniform<Vector3>;
    highlightCodes: IUniform<Vector2>;
    highlightLifts: IUniform<Vector2>;
  };
}

/**
 * A cut-only atlas has no meshes of its own: its cut is the smooth envelopes and structures, each
 * cap taking the label the volume holds under it. The outline is the reconstruction's, not the
 * label grid's, and fluid outside the pial surface is not drawn.
 */
export function createCapLabels(): CapLabelUniforms {
  return {
    capLabelsEnabled: { value: false },
    capLabelsColour: { value: false },
    capLabelVolume: { value: null },
    capLabelPalette: { value: null },
    capWorldToLabels: { value: new Matrix4() },
    capLabelShape: { value: new Vector3() },
    capHighlightCodes: { value: new Vector2(-1, -1) },
    capHighlightLifts: { value: new Vector2() },
    capIsolated: { value: false },
  };
}

export function updateCapLabels(
  uniforms: CapLabelUniforms,
  layer: CutLayer,
  state: Pick<DisplaySettings, 'surfaceColor' | 'isolatedRegion'>,
): void {
  uniforms.capLabelsEnabled.value = !layer.wedged && state.surfaceColor !== 'tissue';
  uniforms.capLabelsColour.value = uniforms.capLabelsEnabled.value && state.surfaceColor !== 'mri';
  uniforms.capLabelVolume.value = layer.texture;
  uniforms.capLabelPalette.value = layer.palette;
  uniforms.capWorldToLabels.value = layer.uniforms.worldToVoxel.value;
  uniforms.capLabelShape.value = layer.uniforms.volumeShape.value;
  uniforms.capHighlightCodes.value = layer.uniforms.highlightCodes.value;
  uniforms.capHighlightLifts.value = layer.uniforms.highlightLifts.value;
  uniforms.capIsolated.value = Boolean(state.isolatedRegion);
}

export function addCapLabels(material: Material, uniforms: CapLabelUniforms): void {
  material.userData.sampledLabels = { value: false };
  patchShader(material, 'cap-labels-v5', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.capSampleLabels = material.userData.sampledLabels;
    shader.fragmentShader = `
      uniform bool capLabelsEnabled;
      uniform bool capLabelsColour;
      uniform bool capSampleLabels;
      uniform highp usampler3D capLabelVolume;
      uniform sampler2D capLabelPalette;
      uniform mat4 capWorldToLabels;
      uniform ivec3 capLabelShape;
      uniform vec2 capHighlightCodes;
      uniform vec2 capHighlightLifts;
      uniform bool capIsolated;
      ${LABEL_AT}
      // The label pointed at or chosen, else the solid that gathers it (createPalette's alpha).
      float capLabelLift(uint code, float alpha) {
        float here = float(code);
        float gatherer = alpha > 1.5 ? -alpha : 0.0;
        return here == capHighlightCodes.y ? capHighlightLifts.y
          : here == capHighlightCodes.x ? capHighlightLifts.x
          : gatherer == capHighlightCodes.y ? capHighlightLifts.y
          : gatherer == capHighlightCodes.x ? capHighlightLifts.x : 0.0;
      }
      ${shader.fragmentShader}`
      // Before the solid's own lift, so the sampled region lights as a meshed one does; code 0,
      // which the atlas leaves unlabelled, keeps the solid's own colour.
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${inCapLayer(
          CAP_LAYER.labels,
          `uint capCode = 0u;
        vec4 capLabelled = vec4(0.0);
        if (capLabelsEnabled && capSampleLabels) {
          capCode = labelAt(capLabelVolume, capLabelShape,
            (capWorldToLabels * vec4(sourceWorld, 1.0)).xyz);
          capLabelled = texelFetch(capLabelPalette, ivec2(int(capCode), 0), 0);
          if (capLabelsColour && capCode > uint(0) && capLabelled.a >= 0.5) {
            diffuseColor.rgb = liftHighlight(capLabelled.rgb, capLabelLift(capCode, capLabelled.a));
          }
        }`,
        )}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${inCapLayer(
          CAP_LAYER.labels,
          `if (capLabelsEnabled && capSampleLabels) {
          if ((capCode > uint(0) || capIsolated) && capLabelled.a < 0.5) discard;
          capLift = capLabelLift(capCode, capLabelled.a);
        }`,
        )}
        #include <opaque_fragment>
      `,
      );
  });
}
