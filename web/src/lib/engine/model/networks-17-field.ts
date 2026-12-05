import type { Region } from '../../types/index.ts';
import { fetchAsset } from '../../core/assets/asset-cache.ts';
import type { Networks17Colours } from '../tissues/palette.ts';
import type { Layer } from './layers.ts';
import type { AtlasManifest } from './manifest.ts';

/** What the 17 networks read of the model that draws them. */
export interface Networks17Model {
  manifest: AtlasManifest;
  regions: ReadonlyMap<string, Region>;
  layers: ReadonlyMap<string, Layer>;
}

/**
 * Yeo's 17 networks on the loaded cortices: which carry their bytes, where the files are, and every
 * region's shares of them. Their code (`networks-17.ts`) and files download on first use, as the
 * thickness's do.
 */
export class Networks17Field {
  /**
   * The networks' colours and every region's shares, from the first download: what a cut, which has
   * one label a parcel, colours by.
   */
  colours: Networks17Colours | null = null;
  private base: string | URL | null = null;
  private readonly carried = new WeakSet<Layer>();
  private readonly model: Networks17Model;

  constructor(model: Networks17Model) {
    this.model = model;
  }

  /** Whether the loaded cortex of `atlas` carries the networks. */
  carries(atlas: string): boolean {
    const layer = this.model.layers.get(atlas);
    return Boolean(layer && this.carried.has(layer));
  }

  /**
   * The networks on a loaded atlas's cortex, a byte per vertex, downloaded once for each time that
   * atlas loads, and every region's shares, downloaded once. `baseUrl` is where the files are, kept
   * from the first call. Rejects for an atlas the build publishes none for.
   */
  async ensure(atlas: string, baseUrl: string | URL | null = this.base): Promise<void> {
    const { manifest, regions, layers } = this.model;
    const published = manifest.networks_17;
    const record = published?.files[atlas];
    if (!published || !record || baseUrl === null)
      throw new Error(`No 17 networks are published for the ${atlas} cortex.`);
    const layer = layers.get(atlas);
    if (!layer) throw new Error(`The ${atlas} cortex has not loaded.`);
    this.base ??= baseUrl;
    if (this.carried.has(layer)) return;
    const base = new URL(baseUrl, globalThis.location?.href);
    const [buffer, counts, { attachNetworks17, readNetworks17Shares }] = await Promise.all([
      fetchAsset(new URL(record.file, base)),
      this.colours ? null : fetchAsset(new URL(published.file, base)),
      import('./networks-17.ts'),
    ]);
    if (counts && !this.colours) {
      this.colours = {
        colors: published.colors,
        shares: readNetworks17Shares(
          JSON.parse(new TextDecoder().decode(counts)),
          regions,
          published,
        ),
      };
    }
    // A layer released while its networks downloaded is not drawn; its next load downloads again.
    if (layers.get(atlas) !== layer || this.carried.has(layer)) return;
    attachNetworks17(
      layer,
      new Uint8Array(buffer),
      manifest.regions,
      atlas,
      published.networks.length,
    );
    this.carried.add(layer);
  }
}
