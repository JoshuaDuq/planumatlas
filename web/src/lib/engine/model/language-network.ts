// Imported when the language network is first drawn: none of it is needed before (BUILD-15).
import { languageColour, languageColours } from '../../core/learning/language-network.ts';
import { createSampler, valueOf } from '../../core/user-map/sampling.ts';
import type { LanguageNetwork, Region, Rgb } from '../../types/index.ts';
import { paletteTexture } from '../render/network-colors.ts';
import type { Volume } from '../slices/volume.ts';
import type { Layer } from './layers.ts';
import { attachVertexCodes, circuitMapSlot } from './vertex-codes.ts';

/** The colour of each published byte, as the cortex looks it up through the circuit map's palette. */
export const languagePalette = (record: LanguageNetwork) => paletteTexture(languageColours(record));

/** Give each mesh of an atlas's cortex its vertices' language-network bytes (`attachVertexCodes`). */
export function attachLanguageNetwork(
  layer: Pick<Layer, 'meshes'>,
  codes: Uint8Array,
  regions: readonly Region[],
  atlas: string,
): void {
  attachVertexCodes(layer, codes, regions, atlas, 'language network', circuitMapSlot);
}

/**
 * The language network on the linked MRI: the colour of the share at a point (surface RAS mm), read from
 * the ribbon's bytes as the reader's maps are read, between the voxels that hold a share; null under the
 * floor and off the ribbon.
 */
export function languageOnPlanes(volume: Volume, record: LanguageNetwork) {
  const sample = createSampler({
    shape: volume.shape,
    voxelToWorld: record.volume.voxel_to_surface_ras_mm,
    data: volume.data,
  });
  const out = new Float64Array(2);
  return (x: number, y: number, z: number): Rgb | null => {
    sample(x, y, z, out);
    return languageColour(valueOf(out[0]!, out[1]!) / record.levels, record.display);
  };
}
