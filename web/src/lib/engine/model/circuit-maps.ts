import type { BodyPart } from '../../types/index.ts';
import { fetchAsset } from '../../core/assets/asset-cache.ts';
import { bodyPartCode, checkBodyMap } from '../../core/learning/body-map.ts';
import type { CircuitMapKind } from '../render/materials.ts';
import type { Layer } from './layers.ts';
import type { AtlasManifest } from './manifest.ts';
import type { SurfaceMaterials } from './surface-materials.ts';

const NAMES: Record<CircuitMapKind, string> = { body: 'body map', language: 'language network' };

/** What the circuit maps read of the model that draws them. */
export interface CircuitMapModel {
  manifest: AtlasManifest;
  layers: ReadonlyMap<string, Layer>;
  materials: Pick<SurfaceMaterials, 'circuitMap' | 'useCircuitMapPalette'>;
  /** The atlas shown. */
  atlas: () => string;
  /** Told each time the map drawn on the cortex changes. */
  changed: () => void;
}

/**
 * The body map and the language network on the loaded cortices. They share one slot: each loaded layer
 * carries one map's bytes, and only the map last asked for is laid on the cortex and drawn. Their code
 * (`body-map.ts`, `language-network.ts`) and files download on first use, as the thickness's do.
 */
export class CircuitMaps {
  private base: string | URL | null = null;
  private readonly carried = new WeakMap<Layer, CircuitMapKind>();
  private wanted: CircuitMapKind | null = null;
  private shown: CircuitMapKind | null = null;
  private request = 0;
  private readonly model: CircuitMapModel;

  constructor(model: CircuitMapModel) {
    this.model = model;
  }

  /** The map drawn on the cortex, or null. */
  get drawn(): CircuitMapKind | null {
    return this.shown;
  }

  /** Lays the map asked for last, drawn or still downloading, on the cortex of an atlas about to be shown. */
  async follow(atlas: string): Promise<void> {
    // A map asked for while another's bytes download is laid on in its turn.
    for (let map = this.wanted; map; map = this.wanted) {
      await this.ensure(map, atlas, this.base!);
      if (map === this.wanted) return;
    }
  }

  /**
   * A map on a loaded atlas's cortex, a byte per vertex, downloaded once for each time that atlas loads
   * and again after the other map took the slot. Rejects for an atlas the build publishes none for.
   */
  private async ensure(map: CircuitMapKind, atlas: string, baseUrl: string | URL): Promise<void> {
    const { manifest, layers } = this.model;
    const record = this.record(map)?.files[atlas];
    if (!record) throw new Error(`No ${NAMES[map]} is published for the ${atlas} cortex.`);
    const layer = layers.get(atlas);
    if (!layer) throw new Error(`The ${atlas} cortex has not loaded.`);
    if (this.carried.get(layer) === map) return;
    const url = new URL(record.file, new URL(baseUrl, globalThis.location?.href));
    const [buffer, code] = await Promise.all([fetchAsset(url), this.code(map)]);
    // A layer released while its bytes downloaded is not drawn; its next load downloads again.
    if (layers.get(atlas) !== layer || this.carried.get(layer) === map || this.wanted !== map) {
      return;
    }
    code.attach(layer, new Uint8Array(buffer), manifest.regions, atlas);
    this.carried.set(layer, map);
  }

  /** The module that lays `map` on the cortex and colours it, loaded with the map's first drawing. */
  private async code(map: CircuitMapKind) {
    if (map === 'body') {
      const { attachBodyMap, bodyMapPalette } = await import('./body-map.ts');
      return { attach: attachBodyMap, palette: bodyMapPalette };
    }
    const { attachLanguageNetwork, languagePalette } = await import('./language-network.ts');
    return {
      attach: attachLanguageNetwork,
      palette: () => languagePalette(this.model.manifest.language_network!),
    };
  }

  private record(map: CircuitMapKind) {
    const { manifest } = this.model;
    return map === 'body' ? manifest.body_map : manifest.language_network;
  }

  /**
   * Draw a map over the shown atlas's cortex, the rest of the cortex grey: the body map on every part or
   * one alone, the language network on `'all'`. Null gives the cortex its colours back, unless the other
   * map was asked for since. A later call overrides one still downloading.
   */
  async show(
    map: CircuitMapKind,
    part: BodyPart | 'all' | null,
    baseUrl: string | URL,
  ): Promise<void> {
    const { materials } = this.model;
    const uniforms = materials.circuitMap;
    if (!uniforms || !this.record(map)) throw new Error(`This anatomy publishes no ${NAMES[map]}.`);
    if (map === 'body') checkBodyMap(this.model.manifest.body_map!);
    if (part === null && this.wanted !== map) return;
    this.base ??= baseUrl;
    this.wanted = part === null ? null : map;
    const request = ++this.request;
    if (part !== null) {
      // The other map leaves the cortex at once: a failed download must not leave it drawn under this one.
      if (this.shown !== null && this.shown !== map) {
        this.shown = null;
        uniforms.circuitMapMix.value = 0;
        this.model.changed();
      }
      try {
        await this.ensure(map, this.model.atlas(), baseUrl);
        const { palette } = await this.code(map);
        if (request !== this.request) return;
        materials.useCircuitMapPalette(map, palette);
      } catch (error) {
        // The next cortex must not wait on a map that failed to download.
        if (request === this.request) this.wanted = this.shown;
        throw error;
      }
    }
    if (request !== this.request) return;
    uniforms.circuitMapMix.value = part ? 1 : 0;
    uniforms.circuitMapPart.value =
      map === 'body' && part && part !== 'all' ? bodyPartCode(part) : 0;
    const drawn = part === null ? null : map;
    if (drawn === this.shown) return;
    this.shown = drawn;
    this.model.changed();
  }
}
