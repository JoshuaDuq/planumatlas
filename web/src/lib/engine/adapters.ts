import { Vector3 } from 'three';
import { lobeColor } from '../core/catalog/lobes.ts';
import type { Manifest } from '../types/index.ts';
import type {
  EngineModel,
  EngineSections,
  MprPlane,
  MriDisplay,
  MriWindow,
  PlaneFrame,
  PlaneSlice,
  SectionsState,
  Vec3,
  VolumeSample,
} from './api.ts';
import type { BrainAtlas } from './model/brain-atlas.ts';
import type { BrainSections } from './slices/sections.ts';
import { stagedFrame } from './slices/coordinates.ts';
import { cutShows } from './slices/cut-shows.ts';
import { drawnRegionAt } from './slices/region-at.ts';
import type { Frame } from './slices/coordinates.ts';
import { sampleSlice, windowSlice, type SliceSamples } from './slices/sampling.ts';

const toTuple = (vector: Vector3): Vec3 => [vector.x, vector.y, vector.z];

const planeFrame = ({ center, normal, u, v, edges }: Frame): PlaneFrame => ({
  center: toTuple(center),
  normal: toTuple(normal),
  u: toTuple(u),
  v: toTuple(v),
  edges,
});

const frameOf = ({ center, normal, u, v, edges }: PlaneFrame): Frame => ({
  center: new Vector3(...center),
  normal: new Vector3(...normal),
  u: new Vector3(...u),
  v: new Vector3(...v),
  edges: edges as Frame['edges'],
});

/**
 * `BrainAtlas` as the contract's model. The class stays a 1-1 port; what the contract adds are reads
 * the application used to make on the model's fields (`layers`, `envelopes`, `visibleMeshes`) and the
 * one prefetch that names its file. `inSight`, `seenAt` and `point` are the engine's: they need the camera, the cut
 * and what is marked.
 */
export function createEngineModel(
  atlas: BrainAtlas,
  { inSight, seenAt, point }: Pick<EngineModel, 'inSight' | 'seenAt' | 'point'>,
  baseUrl: URL,
  sections: BrainSections,
): EngineModel {
  return {
    // The model validated the manifest on load; the contract's type is its published shape.
    manifest: atlas.manifest as unknown as Manifest,
    regions: atlas.regions,
    cabNp: atlas.cabNp,
    functionalRegions: atlas.functionalRegions,
    domains: atlas.domains,
    boundaryCertainty: atlas.boundaryCertainty,
    receptors: atlas.receptors,
    stimulation: atlas.stimulation,
    connectivity: atlas.connectivity,
    disorders: atlas.disorders,
    segmentationAgreement: atlas.segmentationAgreement,
    get defaultDetail() {
      return atlas.defaultDetail;
    },
    get settings() {
      return atlas.settings;
    },
    get state() {
      return atlas.state;
    },
    get disposed() {
      return atlas.disposed;
    },
    hasLayer: (id) => atlas.hasLayer(id),
    get envelopesLoaded() {
      return atlas.envelopes !== null;
    },
    get spinalCordLoad() {
      return atlas.spinalCordLoadState;
    },
    isRegionDrawn: (id) => atlas.visibleMeshes.some((mesh) => mesh.userData['region_id'] === id),
    surfaceSwatch(id) {
      const region = atlas.regions.get(id);
      const { surfaceColor, paint } = atlas.settings;
      if (region?.kind !== 'cortex' || paint) return null;
      const coloured =
        surfaceColor === 'atlas' ||
        surfaceColor === 'lobe-regions' ||
        (surfaceColor === 'lobe' && lobeColor(region));
      if (!coloured) return null;
      const mesh = atlas.visibleMeshes.find((mesh) => mesh.userData['region_id'] === id);
      return mesh?.material.color.getStyle() ?? null;
    },
    centroidOf: (id) => atlas.centroidOf(id),
    anchorOf(id) {
      const anchor = atlas.anchorOf(id);
      if (!anchor || !id || !sections.active || sections.state.cutAtlas !== 'nextbrain')
        return anchor;
      // A 0.4 mm anchor can lose its label in the cut's 0.8 mm majority vote.
      if (atlas.regions.get(id)?.kind !== 'tissue-region') return anchor;
      const layer = sections.tissues.layers.get('nextbrain');
      const code = layer?.codes.get(id);
      if (!layer || code === undefined || layer.volume.label(anchor) === code) return anchor;
      return layer.volume.nearestLabelCentre(code, anchor) ?? anchor;
    },
    canSelect: (region) => atlas.canSelect(region),
    inSight,
    seenAt,
    point,

    select: (id) => atlas.select(id),
    setInternalSystem: (system) => atlas.setInternalSystem(system),
    setHemisphere: (hemisphere) => atlas.setHemisphere(hemisphere),
    setCortexVisible: (visible) => atlas.setCortexVisible(visible),
    setCortexOpacity: (opacity) => atlas.setCortexOpacity(opacity),
    setExploded: (exploded) => atlas.setExploded(exploded),
    setInternalVisible: (visible) => atlas.setInternalVisible(visible),
    setSpinalCordVisible: (visible, onProgress) => atlas.setSpinalCordVisible(visible, onProgress),
    setSurfaceColor: (mode) => atlas.setSurfaceColor(mode),
    setAtlasBorders: (overlay) => atlas.setAtlasBorders(overlay, baseUrl),
    setPaint: (paint) => atlas.setPaint(paint),
    isolate: () => atlas.isolate(),
    clearIsolation: () => atlas.clearIsolation(),
    setFocused: (focused, options) => atlas.setFocused(focused, options),
    ghostAround: (ids) => atlas.ghostAround(ids),
    hideRegions: (ids) => atlas.hideRegions([...ids]),
    showRegions: (ids) => atlas.showRegions([...ids]),
    restoreHiddenRegions: () => atlas.restoreHiddenRegions(),
    undoDissection: () => atlas.undoDissection(),
    loadHiddenRegions: (ids) => atlas.loadHiddenRegions([...ids]),
    reset: () => atlas.reset(),

    setAtlas: (id, onProgress) => atlas.setAtlas(id, onProgress),
    setDetail: (id, onProgress) => atlas.setDetail(id, onProgress),
    async ensureEnvelopes(onProgress) {
      await atlas.ensureEnvelopes(onProgress);
    },
    ensureSpinalCord: (onProgress) => atlas.ensureSpinalCord(onProgress),
    ensureSupplementalLayer: (id, onProgress) => atlas.ensureSupplementalLayer(id, onProgress),
    async prefetchLayer(id) {
      // An atlas or a detail level: the supplemental layers load with their own commands.
      const entry =
        atlas.manifest.atlases.find((candidate) => candidate.id === id) ??
        atlas.manifest.detail_levels.find((candidate) => candidate.id === id);
      if (!entry) {
        throw Object.assign(new Error(`Unknown layer: ${id}`), { code: 'unknown-layer' });
      }
      // A prefetch never outranks a download the reader asked for.
      await atlas.loadLayer(id, entry.file, undefined, 'low');
    },
  };
}

/**
 * `BrainSections` as the contract's sections: the cut's own frame and pixels in tuples, a fresh
 * snapshot of its state on every read, and the reads the panels make on its fields. `markMotion` draws a
 * slide as the camera moving: at the motion resolution, and in full once it rests.
 */
export function createEngineSections(
  sections: BrainSections,
  prefetch: () => Promise<void>,
  markMotion: () => void,
): EngineSections {
  const snapshot = (): SectionsState => ({
    ...sections.state,
    crosshair: [...sections.state.crosshair],
  });
  const published = (): MriWindow | null => {
    const display = sections.volumes?.metadata.display;
    return display ? { center: display.window_center, width: display.window_width } : null;
  };
  let outlines: ReturnType<EngineSections['loadOutlines']> | null = null;

  return {
    get state() {
      return snapshot();
    },
    get active() {
      return sections.active;
    },
    get solidsReady() {
      return sections.solidsReady;
    },
    get frame() {
      return planeFrame(sections.frame);
    },
    get offsetRange() {
      return sections.offsetRange;
    },
    get anatomyRange() {
      return sections.anatomyRange;
    },
    opening: sections.opening,
    get offset() {
      return new Vector3(...sections.state.crosshair).dot(sections.frame.normal);
    },
    get volumesLoaded() {
      return sections.volumes !== null;
    },
    get display(): MriDisplay | null {
      return sections.display && { ...sections.display };
    },
    get publishedWindow() {
      return published();
    },
    get labelBox() {
      const box = sections.labelBox;
      return box && { min: [...box.min] as Vec3, max: [...box.max] as Vec3 };
    },
    mriWindowLink() {
      const shown = sections.display;
      const window = published();
      if (!shown || !window) return null;
      if (shown.windowCenter === window.center && shown.windowWidth === window.width) return null;
      return { center: shown.windowCenter, width: shown.windowWidth };
    },
    cutSpacingMm: (atlas) => sections.tissues.metadata?.atlases[atlas]?.voxel_spacing_mm?.[0] ?? 1,
    languageGrids: (atlas) => sections.languageGrids(atlas),
    shows(id) {
      if (!sections.active) return false;
      const layer = sections.tissues.layers.get(sections.state.cutAtlas);
      const code = layer?.codes.get(id);
      return cutShows(
        sections.frame,
        sections.model.visibleMeshes.filter((mesh) => mesh.userData['region_id'] === id),
        layer && code !== undefined ? { volume: layer.volume, code } : null,
      );
    },

    load: () => sections.load(),
    prefetch,
    setMode: (mode) => sections.setMode(mode),
    setCrosshair: (point, dragging) => {
      sections.setCrosshair(point);
      if (dragging && sections.active) markMotion();
    },
    setOffset: (offset) => sections.setOffset(offset),
    setOffsetReady: (offset) => sections.setOffsetReady(offset).then(markMotion),
    setAngles: (tilt, azimuth) => sections.setAngles(tilt, azimuth),
    setAnglesReady: (tilt, azimuth) => sections.setAnglesReady(tilt, azimuth).then(markMotion),
    setDisplay: (options) => sections.setDisplay(options),
    setAgreement: (code) => sections.setAgreement(code),
    setWindow: (center, width) => sections.setWindow(center, width),
    setSurfaceColor: (mode, current) => sections.setSurfaceColor(mode, current),

    mprFrame: (plane: MprPlane) => {
      const { crosshair, mode, reverse } = sections.state;
      return planeFrame(stagedFrame(plane, crosshair, mode === plane && reverse));
    },
    t1Preview(frame, fieldOfView, size) {
      const window = published();
      if (!sections.volumes || !window) throw new Error('The linked MRI has not loaded.');
      const { mri, segmentation, metadata } = sections.volumes;
      const samples = sampleSlice({ mri, segmentation, metadata }, frameOf(frame), {
        size,
        fieldOfView,
        overlay: false,
      });
      const pixels = windowSlice(samples, {
        windowCenter: window.center,
        windowWidth: window.width,
      });
      // As in the linked MRI, the segmentation mask must not hide T1 signal.
      for (let alpha = 3; alpha < pixels.length; alpha += 4) pixels[alpha] = 255;
      return pixels;
    },
    slice: (frame, crop, size) =>
      sections.slice(frameOf(frame), crop, size) as unknown as PlaneSlice,
    pixels: (slice) => sections.pixels(slice as unknown as SliceSamples),
    sample: (point): VolumeSample => sections.sample(point),
    regionAt: (point) => drawnRegionAt(sections.model, sections.metadataUrl, point),
    // Loaded with its first use, and again after a failure.
    loadOutlines: () =>
      (outlines ??= Promise.all([sections.model.ensureEnvelopes(), import('./slices/outlines.ts')])
        .then(([envelopes, { envelopeOutlines }]) => envelopeOutlines(envelopes))
        .catch((error: unknown) => {
          outlines = null;
          throw error;
        })),
  };
}
