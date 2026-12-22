import { DataTexture, FloatType, RGBAFormat } from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial } from 'three';
import { patchShader } from './shader-patch.ts';

/**
 * How far along the surface a border's share falls from half to none, in metres.
 *
 * On a scan, whose borders keep to triangle edges, the colours fade over it: about two vertex
 * spacings, which hides the ~0.8 mm teeth. On a smoothed border the hairline measures itself by it.
 */
export const FEATHER_RADIUS = 0.0015;

/** Up to two neighbour slots and their weights: three parcels meet at most. */
export const FEATHER_ITEM_SIZE = 4;

/** One texel per slot: the linear colour each parcel is drawn in, alpha 0 where that colour does not show. */
export function createFeatherPalette(count: number): DataTexture {
  return new DataTexture(new Float32Array(count * 4), count, 1, RGBAFormat, FloatType);
}

/** Copy each mesh's current colour into its slot, and whether it shows (by default, while visible). */
export function writeFeatherPalette(
  texture: DataTexture,
  meshes: readonly Mesh<BufferGeometry, MeshStandardMaterial>[],
  shows: (mesh: Mesh) => boolean = (mesh) => mesh.visible,
): void {
  const data = texture.image.data as Float32Array;
  meshes.forEach((mesh, slot) => {
    const { r, g, b } = mesh.material.color;
    data.set([r, g, b, shows(mesh) ? 1 : 0], slot * 4);
  });
  texture.needsUpdate = true;
}

/** The hairline between two parcels drawn in different colours: how dark, and its half-width at most. */
const BORDER_LINE = { ink: 0.45, pixels: 1, metres: 0.0003 };

const BLEND = 'diffuseColor.rgb = diffuseColor.rgb * (1.0 - vFeather.a) + vFeather.rgb;';

/*
 * The share across the border falls linearly from it, so over its slope it is a distance in pixels.
 * The cap in metres keeps the line from filling a fold seen edge on or a brain drawn small.
 */
const HAIRLINE = `if (vBorder.y > 0.0) {
        float borderSlope = max(fwidth(vBorder.x), 1e-6);
        float borderHalf = min(${BORDER_LINE.pixels.toFixed(1)}, ${BORDER_LINE.metres / FEATHER_RADIUS} / borderSlope);
        float borderCover = (1.0 - smoothstep(borderHalf - 0.5, borderHalf + 0.5, (1.0 - vBorder.x) / borderSlope)) * borderHalf;
        diffuseColor.rgb *= 1.0 - ${BORDER_LINE.ink} * borderCover * vBorder.y / vBorder.x;
      }`;

/**
 * Draw the borders in this material's colour. Chained like the MRI appearance, so it composes with
 * whatever the material already draws. The vertex stage looks the neighbours' colours up, because a
 * slot cannot be interpolated.
 *
 * A smoothed border (`smoothBorders`) is a hairline where the parcel across it shows another colour.
 * A border left on the triangles' edges is blended across, its colours read at the centroid as the
 * network colours are (materials.ts); the hairline takes a slope, so it is not.
 */
export function addBorderFeather(
  material: Material,
  palette: DataTexture,
  smoothed: boolean,
): void {
  const uniform = { value: palette };
  const varying = smoothed ? 'varying vec2 vBorder;' : 'centroid varying vec4 vFeather;';
  patchShader(material, smoothed ? 'border-line' : 'feather', (shader) => {
    shader.uniforms.featherPalette = uniform;
    shader.vertexShader = `attribute vec4 _feather;
uniform highp sampler2D featherPalette;
${smoothed ? 'uniform vec3 diffuse;' : ''}
${varying}
${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vec4 featherA = texelFetch(featherPalette, ivec2(int(_feather.x + 0.5), 0), 0);
vec4 featherB = texelFetch(featherPalette, ivec2(int(_feather.z + 0.5), 0), 0);
${
  smoothed
    ? `float borderNear = (_feather.y + _feather.w) * (_feather.w > 0.0 ? 1.5 : 2.0);
bool borderA = _feather.y > 0.0 && featherA.a > 0.5 && distance(featherA.rgb, diffuse) > 0.004;
bool borderB = _feather.w > 0.0 && featherB.a > 0.5 && distance(featherB.rgb, diffuse) > 0.004;
vBorder = vec2(borderNear, borderA || borderB ? borderNear : 0.0);`
    : `float weightA = _feather.y * featherA.a;
float weightB = _feather.w * featherB.a;
vFeather = vec4(featherA.rgb * weightA + featherB.rgb * weightB, weightA + weightB);`
}`,
    );
    shader.fragmentShader = `${varying}
${shader.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      ${smoothed ? HAIRLINE : BLEND}`,
    );
  });
  material.needsUpdate = true;
}
