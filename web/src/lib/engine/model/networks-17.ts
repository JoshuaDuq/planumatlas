// Imported when the first 17-network file is asked for: none of it is needed before (BUILD-15).
import type { Region } from '../../types/index.ts';
import type { Layer } from './layers.ts';
import { attachVertexCodes } from './vertex-codes.ts';

export { readNetworks17Shares } from '../../core/catalog/networks-17.ts';

/**
 * Give each mesh of an atlas's cortex its vertices' 17-network bytes (`attachVertexCodes`). The build
 * writes one number per published network; a larger one means the file and the manifest disagree,
 * which drawing it as "no network" would hide.
 */
export function attachNetworks17(
  layer: Pick<Layer, 'meshes'>,
  codes: Uint8Array,
  regions: readonly Region[],
  atlas: string,
  networks: number,
): void {
  for (const code of codes) {
    if (code > networks) throw new Error(`Vertex index ${code} has no published network.`);
  }
  attachVertexCodes(layer, codes, regions, atlas, '17 networks', ({ network17 }) =>
    network17
      ? {
          codes: network17.network17Codes,
          width: network17.network17Width,
          ready: network17.network17Ready,
        }
      : null,
  );
}
