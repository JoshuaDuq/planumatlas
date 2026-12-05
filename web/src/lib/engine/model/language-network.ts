// Imported when the language network is first drawn: none of it is needed before (BUILD-15).
import { languageColours } from '../../core/learning/language-network.ts';
import type { LanguageNetwork, Region } from '../../types/index.ts';
import { paletteTexture } from '../render/network-colors.ts';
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
