import { fetchAsset } from '../core/assets/asset-cache.ts';
import {
  validateStimulationFtract,
  type StimulationFtract,
} from '../core/catalog/stimulation-ftract.ts';
import type { Region } from '../types/index.ts';
import { createDownload } from './download.svelte.ts';

/**
 * F-TRACT's responses by Julich-Brain area, downloaded once: at idle after the start (app/boot.ts),
 * or when an area is first shown. Asked again after a failure, they are downloaded again. Without a
 * published file (`url` null) nothing loads.
 */
export function createFtractStore({
  url,
  regions,
  fetch = fetchAsset,
}: {
  url: URL | null;
  regions: ReadonlyMap<string, Region>;
  fetch?: (url: URL) => Promise<ArrayBuffer>;
}) {
  const download = createDownload<StimulationFtract>();
  const read = async (from: URL) =>
    validateStimulationFtract(
      JSON.parse(new TextDecoder().decode(await fetch(from))) as StimulationFtract,
      regions,
    );
  return {
    get available() {
      return url !== null;
    },
    get state() {
      return download.state;
    },
    /** The published responses once downloaded, else null. */
    get data() {
      return download.data;
    },
    load(): void {
      if (url) download.load(() => read(url), true);
    },
  };
}

export type FtractStore = ReturnType<typeof createFtractStore>;
