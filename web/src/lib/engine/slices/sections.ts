import { Box3, Plane, SRGBColorSpace, Vector3 } from 'three';
import type { BufferGeometry, Mesh, MeshStandardMaterial, Raycaster } from 'three';
import type {
  CutMode,
  LanguageNetwork,
  Paint,
  Region,
  Rgb,
  SliceCrop,
  Vec3,
} from '../../types/index.ts';
import { MAP_ATLASES, cutAtlasFor } from '../../core/catalog/cut-labels.ts';
import { categoryAt } from '../../core/catalog/segmentation-agreement.ts';
import type {
  AgreementCategory,
  ComparedStructure,
  SegmentationAgreement,
} from '../../core/catalog/segmentation-agreement.ts';
import { openingPoint } from '../../core/coordinates/opening.ts';
import { hitRegion } from '../model/picking.ts';
import { freshMatrices } from '../model/ray-batch.ts';
import type { CircuitMapKind } from '../render/materials.ts';
import { RestingGroup } from '../render/resting-group.ts';
import { loadOtherAnatomyFiles } from '../../core/assets/published-assets.ts';
import type { StageHit } from '../model/picking.ts';
import { TissueSections } from '../tissues/gpu-sections.ts';
import type { SurfaceMap } from '../tissues/map-surface.ts';
import { ghostKey } from '../tissues/palette.ts';
import { STRIATAL_ATLAS } from '../tissues/striatal-overlay.ts';
import type {
  Anatomy,
  CutHit,
  CutModel,
  Highlight,
  VolumeMetadata,
} from '../tissues/gpu-sections.ts';
import { centeredFrame, clippingPlane, rasToWorld, worldToRas } from './coordinates.ts';
import type { Frame, Ras } from './coordinates.ts';
import { worldBounds } from './region-at.ts';
import { sampleSlice, windowSlice } from './sampling.ts';
import type { SliceMap, SlicePaint, SliceSamples, SliceSelection } from './sampling.ts';
import { loadVolume } from './volume.ts';
import type { Volume, VolumeFile } from './volume.ts';
import type { SurfaceColor } from '../../types/index.ts';

const MODES: readonly CutMode[] = ['off', 'sagittal', 'coronal', 'axial', 'oblique'];
const OFFSET_AXIS = { sagittal: 0, coronal: 1, axial: 2, off: 2 } as const;

type Bounds = [[number, number, number], [number, number, number]];
type SectionsStatus = 'idle' | 'loading' | 'ready' | 'error';
type SectionsErrorCode = 'asset-fetch' | 'asset-updated' | 'cut-failed';

interface SectionsStateRecord {
  mode: CutMode;
  /**
   * Which label volume the cut samples: not a choice of its own, but what the
   * model's atlas, colouring and detail level call for (`cutAtlasFor`).
   */
  cutAtlas: string;
  crosshair: [number, number, number];
  reverse: boolean;
  overlay: boolean;
  agreement: number | null;
  /** The paint the linked MRI draws and the cut atlas whose labels draw it. */
  paint: { id: string; atlas: string } | null;
  colours: boolean;
  labels: string | null;
  /** The linked MRI draws the language network: the cortex does, and its volume has loaded. */
  languageNetwork: boolean;
  tilt: number;
  azimuth: number;
  status: SectionsStatus;
  error: SectionsErrorCode | null;
}

/** The model as the sections drive it: the cut's own model plus the display commands it issues. */
export interface SectionsModel extends CutModel {
  readonly manifest: CutModel['manifest'] & {
    segmentation_agreement?: { volume: VolumeFile };
    cut_atlases?: readonly { id: string }[];
    language_network?: LanguageNetwork;
  };
  /** The circuit map drawn on the cortex, announced by `circuitmapchange`. */
  readonly circuitMap: CircuitMapKind | null;
  readonly segmentationAgreement: SegmentationAgreement | null;
  readonly clippingPlanes: readonly Plane[];
  readonly visibleMeshes: readonly Mesh[];
  setClippingPlanes(planes: Plane[]): void;
  setCutState(state: { atlas: string; active: boolean }): void;
  setMriAnatomy(anatomy: Anatomy | null): void;
  setCerebellarMap(map: SurfaceMap): void;
  /** The cortical thickness on a loaded atlas's cortex, downloaded once each time it loads. */
  ensureThickness(atlas: string, baseUrl: string | URL): Promise<void>;
  /** Yeo's 17 networks on a loaded atlas's cortex, as `ensureThickness`, with the regions' shares. */
  ensureNetworks17(atlas: string, baseUrl: string | URL): Promise<void>;
  setSurfaceColor(mode: string): void;
  intersect(raycaster: Raycaster): StageHit | null;
}

interface LoadedVolumes {
  metadata: VolumeMetadata;
  mri: Volume;
  segmentation: Volume;
}

interface MriDisplay {
  fieldOfView: number;
  size: number;
  windowCenter: number;
  windowWidth: number;
  box: { min: Ras; max: Ras };
}

function boxOf(volume: Volume): { min: Ras; max: Ras } {
  const box = volume.labelledBox();
  if (!box) throw new Error('A linked volume has no voxel above zero.');
  return box;
}

function projectBounds(bounds: Bounds, normal: Vector3): [number, number] {
  const [min, max] = bounds;
  const corners = [
    [min[0], min[1], min[2]],
    [min[0], min[1], max[2]],
    [min[0], max[1], min[2]],
    [min[0], max[1], max[2]],
    [max[0], min[1], min[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], min[2]],
    [max[0], max[1], max[2]],
  ] as const;
  const projections = corners.map(([x, y, z]) => x * normal.x + y * normal.y + z * normal.z);
  return [Math.min(...projections), Math.max(...projections)];
}

/** A short name for a long text, FNV-1a: what a key needs of a whole palette. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  return (hash >>> 0).toString(36);
}

const isCode = (error: unknown): error is { code: string } =>
  typeof error === 'object' && error !== null && 'code' in error;

/** GPU categorical tissue cuts, with independent optional MRI reference views. */
export class BrainSections extends EventTarget {
  readonly model: SectionsModel;
  readonly metadataUrl: string | URL;
  readonly tissues: TissueSections;
  /** Hidden while there is no cut: the hundreds of solids it holds then rest (`RestingGroup`). */
  readonly group = new RestingGroup();
  volumes: LoadedVolumes | null = null;
  /** NextBrain's compared structures on aseg's grid, loaded the first time agreement is shown. */
  private compared: Promise<Volume> | null = null;
  private comparedVolume: Volume | null = null;
  private agreementRequest = 0;
  display: MriDisplay | null = null;
  private box: { min: Ras; max: Ras } | null = null;
  /** The reader's maps the stage draws, the one under first; the linked MRI draws them too. */
  private userMaps: readonly SliceMap[] = [];
  /** The model's paint on the cut atlas's label grid, as the linked MRI draws it. */
  private shownPaint: SlicePaint | null = null;
  /** The stage's cut-face colours on the same grid, while the linked MRI draws them. */
  private shownColours: SlicePaint | null = null;
  private shownSelection: (SliceSelection & { atlas: string }) | null = null;
  /** The language network's colour at a point while the linked MRI draws it. */
  private shownLanguage: ((x: number, y: number, z: number) => Rgb | null) | null = null;
  /** Its volume, downloaded the first time the linked MRI draws it. */
  private languageVolume: Promise<Volume> | null = null;
  private languageAsked = false;
  private languageRequest = 0;
  /** Cut label grids the linked MRI downloaded for itself, by atlas. */
  private readonly grids = new Map<string, Promise<Volume> | Volume>();
  /** What the cut labels were last drawn for, with the model's change count, so each is drawn once. */
  private paintKey: string | null = null;
  private failedLabels: string | null = null;
  private paintRequest = 0;
  private modelVersion = 0;
  readonly state: SectionsStateRecord;
  /** The downloads the status waits on: the linked views, a cut being prepared, the MRI colour. */
  private readonly loading = new Set<object>();
  private pending: Promise<void> | null = null;
  private disposed = false;
  private requestNumber = 0;
  /** The plane asked for while its anatomy loads, and when the latest request lands. */
  private asked: CutMode | null = null;
  private landed: Promise<void> = Promise.resolve();
  /** The cut atlases the build publishes, which `cutAtlasFor` chooses among. */
  private readonly published: ReadonlySet<string>;
  /** Where the crosshair starts, and stays until something is cut or sought elsewhere. */
  readonly opening: Vec3;
  private appearanceRequest = 0;
  private readonly clipPlane = new Plane();
  private visibilityKey = '';
  private readonly onModelChange: () => void;
  private readonly onCircuitMap = () => void this.syncLanguage();

  constructor(
    model: SectionsModel,
    metadataUrl: string | URL,
    tissues: TissueSections = new TissueSections(model, metadataUrl),
  ) {
    super();
    this.model = model;
    this.metadataUrl = metadataUrl;
    this.tissues = tissues;
    this.group.name = 'GPU labelled brain sections';
    this.group.add(tissues.group);
    this.group.visible = false;
    this.published = new Set((model.manifest.cut_atlases ?? []).map(({ id }) => id));
    this.opening = openingPoint(model.regions);
    this.state = {
      mode: 'off',
      cutAtlas: cutAtlasFor(model.state, this.published),
      crosshair: [...this.opening],
      reverse: false,
      overlay: false,
      colours: false,
      agreement: null,
      paint: null,
      labels: null,
      languageNetwork: false,
      tilt: 30,
      azimuth: 30,
      status: 'idle',
      error: null,
    };
    this.onModelChange = () => {
      this.modelVersion++;
      this.tissues.releaseDetails();
      const s = model.state;
      // The labels follow the atlas, the colouring and the detail level, so the cut never names or
      // colours by an atlas the stage is not showing.
      const cutAtlas = cutAtlasFor(s, this.published);
      this.state.cutAtlas = cutAtlas;
      void this.syncPaint();
      const key = JSON.stringify([
        cutAtlas,
        // The surface atlas caps the ribbon of a cut NextBrain or a map labels.
        s.atlas,
        s.hemisphere,
        s.cortexVisible,
        s.cortexOpacity,
        s.isolatedRegion,
        ghostKey(s),
        s.internalSystem,
        s.internalVisible,
        s.surfaceColor,
        s.paint?.id ?? null,
        s.detail,
        s.spinalCordVisible,
        [...(s.hiddenRegions ?? [])].sort(),
      ]);
      if (key === this.visibilityKey) return;
      this.visibilityKey = key;
      // The model's visibility reads the cut's labels at once, with no cut on screen or one loading.
      if (s.cutAtlas !== cutAtlas) this.emit();
      if (this.active) {
        const [minimum, maximum] = this.offsetRange;
        const offset = new Vector3(...this.state.crosshair).dot(this.frame.normal);
        if (offset < minimum || offset > maximum) {
          this.setOffset(Math.min(maximum, Math.max(minimum, offset)));
          return;
        }
        const detailReady = this.tissues.hasDetail(s.detail);
        if (this.labelsReady && detailReady && this.striatalReady) this.update();
        else {
          this.group.visible = false;
          // `setMode` has already reported the failure before rejecting.
          this.setMode(this.asked ?? this.state.mode).catch(() => {});
        }
      }
    };
    model.addEventListener('change', this.onModelChange);
    model.addEventListener('circuitmapchange', this.onCircuitMap);
    this.onModelChange();
  }

  get active(): boolean {
    return this.state.mode !== 'off';
  }

  /** Whether the cut's labels are there, and the surface atlas's parcels its ribbon takes. */
  private get labelsReady(): boolean {
    const { cutAtlas } = this.state;
    if (!this.tissues.layers.has(cutAtlas)) return false;
    const ribbon = this.tissues.ribbonAtlas(cutAtlas);
    return ribbon === null || this.tissues.layers.has(ribbon);
  }

  /** Whether the striatal network volume the cut's colouring reads is there, if it reads one. */
  private get striatalReady(): boolean {
    return !this.tissues.wantsStriatal() || this.tissues.layers.has(STRIATAL_ATLAS);
  }

  /** Whether a cut can be drawn without first downloading the tissue envelopes it caps. */
  get solidsReady(): boolean {
    return Boolean(this.tissues.solidsReady);
  }

  get frame(): Frame {
    return centeredFrame(this.active ? this.state.mode : 'axial', this.state.crosshair, this.state);
  }

  get coordinateBounds(): Bounds {
    const bounds: Bounds = [
      [-128, -128, -128],
      [128, 128, 128],
    ];
    // The cord hangs hundreds of millimetres below the brain. While it is
    // hidden, folding that tail into the range stretches the axial slider
    // across empty space and the millimetre readout no longer tracks the brain.
    const cordShown = Boolean(this.model.state.spinalCordVisible);
    for (const layer of this.model.manifest.supplemental_layers ?? []) {
      if (layer.id === 'pam50' && !cordShown) continue;
      if (!layer.bounds_ras_mm) continue;
      for (let axis = 0; axis < 3; axis++) {
        bounds[0][axis] = Math.floor(Math.min(bounds[0][axis]!, layer.bounds_ras_mm[0]![axis]!));
        bounds[1][axis] = Math.ceil(Math.max(bounds[1][axis]!, layer.bounds_ras_mm[1]![axis]!));
      }
    }
    return bounds;
  }

  get coordinateLimit(): number {
    return Math.max(...this.coordinateBounds.flat().map(Math.abs));
  }

  /**
   * Where the plane may sit along its normal. An oblique crosshair is the
   * plane's foot on the normal, so the range also stops where that point would
   * leave the coordinate limit: every offset in it is then a legal cut.
   */
  get offsetRange(): [number, number] {
    if (this.state.mode === 'oblique') {
      const { normal } = this.frame;
      const [minimum, maximum] = projectBounds(this.coordinateBounds, normal);
      // A hair inside, so float rounding cannot put the foot a fraction past the limit.
      const reach =
        (this.coordinateLimit /
          Math.max(Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z))) *
        (1 - 1e-12);
      return [Math.max(minimum, -reach), Math.min(maximum, reach)];
    }
    const axis = OFFSET_AXIS[this.state.mode];
    const [low, high] = this.coordinateBounds;
    return [low[axis], high[axis]];
  }

  /** The brain's box, with the shown cord's, in whole millimetres; null while no surface is loaded. */
  private get anatomyBounds(): Bounds | null {
    const layers = this.model.manifest.supplemental_layers ?? [];
    const cord = this.model.state.spinalCordVisible && layers.find(({ id }) => id === 'pam50');
    const box = new Box3();
    for (const [id, { meshes }] of this.model.layers) {
      if (layers.some((layer) => layer.id === id)) continue;
      for (const mesh of meshes) box.union(worldBounds(mesh));
    }
    if (box.isEmpty()) return null;
    if (cord) {
      for (const corner of cord.bounds_ras_mm ?? []) box.expandByPoint(rasToWorld(corner as Ras));
    }
    // The z axis turns over between the two frames, so each end is read from both corners.
    const [a, b] = [worldToRas(box.min), worldToRas(box.max)];
    const end = (pick: (...values: number[]) => number, round: (value: number) => number) =>
      a.map((value, axis) => round(pick(value, b[axis]!))) as [number, number, number];
    return [end(Math.min, Math.floor), end(Math.max, Math.ceil)];
  }

  /** The part of `offsetRange` where the plane meets the anatomy, which the position slider travels. */
  get anatomyRange(): [number, number] {
    const range = this.offsetRange;
    const bounds = this.anatomyBounds;
    if (!bounds) return range;
    const [low, high] = projectBounds(bounds, this.frame.normal);
    return [Math.max(range[0], Math.floor(low)), Math.min(range[1], Math.ceil(high))];
  }

  /**
   * Load the linked MRI views: the T1 the cut and MRI colour already hold,
   * plus the segmentation, which only these views read.
   */
  async load(): Promise<void> {
    if (this.disposed) throw new Error('BrainSections is disposed.');
    if (this.volumes) return;
    if (this.pending) return this.pending;
    this.pending = (async () => {
      const [metadata, anatomy, segmentation] = await this.whileLoading(async () => {
        const metadata = await this.tissues.loadVolumeMetadata();
        return [
          metadata,
          ...(await Promise.all([
            this.tissues.loadMri(),
            loadVolume(metadata.segmentation, this.metadataUrl),
          ])),
        ] as const;
      });
      if (this.disposed) throw new Error('BrainSections disposed during loading.');
      this.volumes = { metadata, mri: anatomy.volume, segmentation };
      const d = metadata.display;
      this.display = {
        fieldOfView: d.field_of_view_mm,
        size: d.texture_size,
        windowCenter: d.window_center,
        windowWidth: d.window_width,
        box: boxOf(anatomy.volume),
      };
      this.tissues.setWindow(this.display.windowCenter, this.display.windowWidth);
      this.succeed();
    })()
      .catch((error: unknown) => {
        this.report(error);
        throw error;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  /**
   * Load whatever the cut currently needs, and only then let it draw.
   *
   * The model can call for other labels, another surface atlas or another detail
   * level while a load is in flight, so all are re-read after every await: resuming
   * with a stale one would draw from a layer that was never loaded. `update` may assume the
   * current layer exists. Labels the model no longer calls for failing to load
   * is not the cut's failure.
   */
  async prepare(): Promise<void> {
    await this.whileLoading(async () => {
      let loaded: string | null = null;
      let surface: string | null = null;
      let detail: string | null = null;
      while (
        loaded !== this.state.cutAtlas ||
        surface !== this.model.state.atlas ||
        detail !== this.model.state.detail
      ) {
        loaded = this.state.cutAtlas;
        surface = this.model.state.atlas;
        detail = this.model.state.detail;
        try {
          await this.tissues.load(loaded);
          // A cut atlas with no parcels of its own caps the ribbon with the surface atlas's.
          const ribbon = this.tissues.ribbonAtlas(loaded);
          if (ribbon !== null && ribbon !== loaded) await this.tissues.load(ribbon);
          if (this.tissues.wantsStriatal()) await this.tissues.load(STRIATAL_ATLAS);
        } catch (error) {
          if (loaded === this.state.cutAtlas && surface === this.model.state.atlas) throw error;
        }
        // Within the loop: an atlas chosen while the programs compile is loaded too.
        await this.tissues.beforeCut();
      }
    });
    if (this.display) this.tissues.setWindow(this.display.windowCenter, this.display.windowWidth);
  }

  /**
   * Download at low priority and build what the first cut waits for, and copy its solids to the
   * cut worker, while no cut is shown. Nothing drawn changes; `prepare` then finds it all loaded.
   */
  async prefetch(): Promise<void> {
    await this.tissues.load(this.state.cutAtlas, 'low');
    this.tissues.solids.warm();
  }

  /**
   * Colour the surface. `current` is the scene command's intent check: a later
   * command, or a later colour, overtakes this one, and the download it waited
   * on then lands without changing the colour.
   */
  async setSurfaceColor(mode: SurfaceColor, current: () => boolean = () => true): Promise<void> {
    const request = ++this.appearanceRequest;
    const live = () => request === this.appearanceRequest && !this.disposed && current();
    // The atlas may change during a download; one no longer shown failing to load is not the colour's failure.
    const onShownAtlas = async (ensure: (atlas: string) => Promise<void>) => {
      let loaded: string | null = null;
      while (live() && loaded !== this.model.state.atlas) {
        loaded = this.model.state.atlas;
        try {
          await ensure(loaded);
        } catch (error) {
          if (loaded === this.model.state.atlas) throw error;
        }
      }
    };
    // The scan, the cerebellar map the cerebellar surfaces draw, and the cortex's thickness and
    // 17 networks are downloads of their own.
    const needs: (() => Promise<unknown>) | null =
      mode === 'mri'
        ? () => this.tissues.loadMri()
        : mode === 'cerebellar'
          ? () => this.tissues.load(MAP_ATLASES.cerebellar)
          : mode === 'thickness'
            ? () => onShownAtlas((atlas) => this.model.ensureThickness(atlas, this.metadataUrl))
            : mode === 'network-17'
              ? () => onShownAtlas((atlas) => this.model.ensureNetworks17(atlas, this.metadataUrl))
              : null;
    try {
      if (needs) await this.whileLoading(needs);
      // Overtaken, the download lands without a colour, and only the loading it began is over.
      if (needs && !live()) return this.settle();
      if (mode === 'mri') {
        if (this.display) {
          this.tissues.setWindow(this.display.windowCenter, this.display.windowWidth);
        }
        this.model.setMriAnatomy(this.tissues.anatomy);
      }
      if (mode === 'cerebellar') {
        this.model.setCerebellarMap(this.tissues.surfaceMap(MAP_ATLASES.cerebellar));
      }
      this.model.setSurfaceColor(mode);
    } catch (error) {
      if (live()) this.report(error);
      else this.settle();
      throw error;
    }
    this.succeed();
  }

  async setMode(mode: CutMode): Promise<void> {
    if (!MODES.includes(mode)) throw new Error(`Unknown cut mode: ${mode}`);
    this.asked = mode;
    this.landed = this.open(mode, ++this.requestNumber);
    return this.landed;
  }

  private async open(mode: CutMode, request: number): Promise<void> {
    if (mode !== 'off') {
      try {
        await this.prepare();
      } catch (error) {
        // A load a newer request overtook is not the news: the newer one reports its own outcome.
        if (request === this.requestNumber) {
          this.asked = null;
          this.report(error);
        } else this.settle();
        throw error;
      }
    }
    if (request !== this.requestNumber || this.disposed) {
      this.settle();
      // A change of the display asked for the same plane again: whoever chose it waits for that one.
      if (this.asked === mode && !this.disposed) await this.landed;
      return;
    }
    this.asked = null;
    this.state.mode = mode;
    this.update();
    if (mode !== 'off') this.tissues.solids.warm();
  }

  setCrosshair(point: Ras): void {
    if (
      !Array.isArray(point) ||
      point.length !== 3 ||
      point.some((value) => !Number.isFinite(value) || Math.abs(value) > this.coordinateLimit)
    ) {
      throw new RangeError(`RAS crosshair must be within ±${this.coordinateLimit} mm.`);
    }
    this.state.crosshair = [point[0], point[1], point[2]];
    this.update();
  }

  setOffset(offset: number): void {
    this.setCrosshair(this.crosshairFor(offset));
  }

  /**
   * Move the plane without blocking the pointer. The picture stays on the last
   * complete cut until the next caps are ready, then surface and cap land together.
   */
  async setOffsetReady(offset: number): Promise<void> {
    const point = this.crosshairFor(offset);
    await this.commitFrame(
      centeredFrame(this.active ? this.state.mode : 'axial', point, this.state),
      () => {
        this.state.crosshair = point;
      },
    );
  }

  async setAnglesReady(tilt: number, azimuth: number): Promise<void> {
    const frame = centeredFrame('oblique', this.state.crosshair, { tilt, azimuth });
    await this.commitFrame(frame, () => {
      Object.assign(this.state, { tilt, azimuth });
    });
  }

  crosshairFor(offset: number): [number, number, number] {
    const [minimum, maximum] = this.offsetRange;
    if (!Number.isFinite(offset) || offset < minimum || offset > maximum)
      throw new RangeError(`Cut position must be between ${minimum} and ${maximum} mm.`);
    const crosshair = new Vector3(...this.state.crosshair);
    if (this.state.mode === 'oblique') crosshair.copy(this.frame.normal).multiplyScalar(offset);
    // Adding a delta can move a label tie by a rounding error that depends on the previous cut.
    else crosshair.setComponent(OFFSET_AXIS[this.state.mode], offset);
    const point = crosshair.toArray();
    if (point.some((value) => Math.abs(value) > this.coordinateLimit))
      throw new RangeError(`RAS crosshair must be within ±${this.coordinateLimit} mm.`);
    return point;
  }

  async commitFrame(frame: Frame, assign: () => void): Promise<void> {
    if (!this.active) {
      assign();
      this.update();
      return;
    }
    const plane = clippingPlane(frame, this.state.reverse);
    const generation = this.tissues.solids.generation;
    const built = await this.tissues.solids.build(plane);
    // Closing the cut does not bump the generation, so a build landing after it is stale too.
    if (this.disposed || !this.active || generation !== this.tissues.solids.generation) return;
    if (!built) {
      assign();
      this.update();
      return;
    }
    assign();
    if (!this.tissues.solids.applyBuild(plane, built, generation)) return;
    this.group.visible = true;
    this.clipPlane.copy(plane);
    if (this.model.clippingPlanes[0] !== this.clipPlane)
      this.model.setClippingPlanes([this.clipPlane]);
    this.succeed();
  }

  setAngles(tilt: number, azimuth: number): void {
    centeredFrame('oblique', this.state.crosshair, { tilt, azimuth });
    Object.assign(this.state, { tilt, azimuth });
    this.update();
  }

  /** The overlay and the 3D view's colours exclude each other: turning one on turns the other off. */
  setDisplay({
    reverse = this.state.reverse,
    overlay,
    colours,
  }: { reverse?: boolean; overlay?: boolean; colours?: boolean } = {}): void {
    if (overlay === true && colours === true)
      throw new TypeError('The linked MRI draws one overlay at a time.');
    const next = {
      reverse,
      overlay: overlay ?? (colours ? false : this.state.overlay),
      colours: colours ?? (overlay ? false : this.state.colours),
    };
    if (!Object.values(next).every((value) => typeof value === 'boolean'))
      throw new TypeError('Section display options must be boolean.');
    const recut = reverse !== this.state.reverse;
    Object.assign(this.state, next);
    if (recut) this.update();
    else this.emit();
  }

  /** The compared structure the linked MRI shows, while its volume has loaded. */
  private get shownAgreement(): { structure: ComparedStructure; compared: Volume } | null {
    const code = this.state.agreement;
    if (code === null || !this.comparedVolume) return null;
    const structure = this.model.segmentationAgreement!.structures.find((s) => s.code === code)!;
    return { structure, compared: this.comparedVolume };
  }

  /**
   * Show one compared structure's agreement on the linked MRI, or none. The compared volume
   * downloads once; a later choice overtakes one still waiting for it.
   */
  async setAgreement(code: number | null): Promise<void> {
    const request = ++this.agreementRequest;
    if (code !== null) {
      const published = this.model.segmentationAgreement;
      const record = this.model.manifest.segmentation_agreement;
      if (!published || !record || !published.structures.some((s) => s.code === code))
        throw new RangeError(`No compared structure has code ${code}.`);
      this.compared ??= loadVolume(record.volume, this.metadataUrl).catch((error: unknown) => {
        this.compared = null;
        throw error;
      });
      // A failed download is the caller's to word: it is not the cut's failure.
      this.comparedVolume = await this.compared;
      if (request !== this.agreementRequest || this.disposed) return;
    }
    this.state.agreement = code;
    this.emit();
  }

  /** Re-read the accent that marks a chosen cut face. */
  applyTheme(): void {
    this.tissues.markWith();
  }

  setWindow(center: number, width: number): void {
    if (!this.display || !Number.isFinite(center) || !Number.isFinite(width) || width <= 0) {
      throw new RangeError('MRI window requires a finite center and positive width.');
    }
    this.display.windowCenter = center;
    this.display.windowWidth = width;
    this.tissues.setWindow(center, width);
    this.emit(this.active || this.model.state.surfaceColor === 'mri');
  }

  update(): void {
    if (!this.active) {
      const hadCut = this.model.clippingPlanes.length > 0;
      this.group.visible = false;
      if (hadCut) this.model.setClippingPlanes([]);
      this.state.status = this.jobStatus;
      this.emit(hadCut);
      return;
    }
    const frame = this.frame,
      reverse = this.state.reverse;

    try {
      this.tissues.update(frame, this.state.cutAtlas, reverse);
      if (this.disposed) return;
      this.group.visible = true;
      this.clipPlane.copy(clippingPlane(frame, reverse));
      if (this.model.clippingPlanes[0] !== this.clipPlane) {
        this.model.setClippingPlanes([this.clipPlane]);
      }
      this.succeed();
    } catch (error) {
      this.report(error);
    }
  }

  /** The segmentation's labelled box, measured the first time it is asked for; null before the MRI loads. */
  get labelBox(): { min: Ras; max: Ras } | null {
    if (!this.volumes) return null;
    return (this.box ??= boxOf(this.volumes.segmentation));
  }

  /**
   * A frame sampled at the requested size: all of its pixels but the MRI window, which `pixels` applies.
   * With a crop, only its pixels are sampled.
   */
  slice(frame: Frame, crop?: SliceCrop, size?: number): SliceSamples {
    const { volumes, display } = this;
    if (!volumes || !display) throw new Error('The linked MRI has not loaded.');
    const shown = this.shownAgreement;
    return sampleSlice(
      {
        mri: volumes.mri,
        segmentation: volumes.segmentation,
        metadata: { labels: volumes.metadata.labels },
        ...(shown && { agreement: shown }),
        ...(this.userMaps.length && { maps: this.userMaps }),
        ...(this.shownPaint && { paint: this.shownPaint }),
        ...(this.shownLanguage && { circuitMap: this.shownLanguage }),
        ...(this.shownColours && { colours: this.shownColours }),
        ...(this.shownSelection && { selection: this.shownSelection }),
      },
      frame,
      { size: size ?? display.size, fieldOfView: display.fieldOfView, overlay: this.state.overlay },
      crop,
    );
  }

  /** A sampled frame's pixels through the current MRI window, without reading a volume again. */
  pixels(samples: SliceSamples): Uint8ClampedArray {
    if (!this.display) throw new Error('The linked MRI has not loaded.');
    return windowSlice(samples, this.display);
  }

  sample(point: Ras): {
    labelId: number;
    name: string;
    region: Region | undefined;
    intensity: number;
    ras: Ras;
    agreement: AgreementCategory | null;
    cutRegion: Region | null;
    /** Each drawn map's value here, by slot, in drawing order. */
    mapValues: { slot: number; value: number }[];
  } {
    const { volumes } = this;
    if (!volumes) throw new Error('The linked MRI has not loaded.');
    const labelId = volumes.segmentation.label(point);
    // The linked segmentation is aseg; other atlases reuse its label numbers.
    const region = [...this.model.regions.values()].find(
      (region) =>
        region.atlas === 'aseg' &&
        region.kind === 'structure' &&
        region.source_label_id === labelId,
    );
    // Linked MRI can already be drawing this atlas before the first 3D cut.
    const { cutAtlas } = this.state;
    const grid = this.heldGrid(cutAtlas);
    const metadata =
      this.tissues.layers.get(cutAtlas)?.metadata ?? this.tissues.metadata?.atlases[cutAtlas];
    const cutId = grid && metadata?.labels[grid.label(point)]?.region_id;
    return {
      labelId,
      name: volumes.metadata.labels[labelId]!.name,
      region,
      intensity: volumes.mri.linear(point),
      ras: point,
      agreement: this.agreementAt(point, labelId),
      cutRegion: (cutId && this.model.regions.get(cutId)) || null,
      mapValues: this.userMaps.map(({ slot, at }) => ({ slot, value: at(...point) })),
    };
  }

  /** Draw the reader's maps on the linked MRI, the one under first; the planes are drawn again by their next change. */
  setUserMaps(maps: readonly SliceMap[]): void {
    this.userMaps = maps;
    this.emit();
  }

  /**
   * Draw, on the linked MRI, what the stage draws by the cut atlas's own labels: the model's paint,
   * the cut faces' colours while `colours` is on, and the selection. The atlas's grid is held even
   * when none is drawn: it names the voxel under the crosshair (`sample`). `state.paint` and
   * `state.labels` name what is drawn once it is, so the planes are sampled again when it changes. A failed
   * download is reported once, leaves the planes without any of them, and is tried again when the paint,
   * cut atlas, colours or selection change.
   */
  private async syncPaint(): Promise<void> {
    if (!this.volumes) return;
    const model = this.model.state;
    const paint = model.paint ?? null;
    const region = model.selectedRegion;
    const atlas = this.state.cutAtlas;
    // Under MRI colour the cut faces show the scan: there are no colours to carry.
    const colours = this.state.colours && model.surfaceColor !== 'mri';
    const wanted = JSON.stringify([paint?.id ?? null, atlas, colours, region?.id ?? null]);
    const key = JSON.stringify([wanted, this.modelVersion]);
    if (key === this.paintKey) return;
    this.paintKey = key;
    const request = ++this.paintRequest;
    const unnamed = !this.heldGrid(atlas);
    let drawn = null;
    if (wanted !== this.failedLabels) {
      try {
        drawn = await this.labelsToDraw(paint, colours, region, atlas);
      } catch (error) {
        // The linked MRI is drawn without them; this is not the cut's failure.
        if (request === this.paintRequest) {
          this.failedLabels = wanted;
          console.error(error);
        }
      }
    }
    if (request !== this.paintRequest || this.disposed) return;
    if (drawn) this.failedLabels = null;
    this.shownPaint = drawn?.paint ?? null;
    this.shownColours = drawn?.colours ?? null;
    this.shownSelection = drawn?.selection ?? null;
    const before = JSON.stringify([this.state.paint, this.state.labels]);
    this.state.paint = drawn?.paint ? { id: paint!.id, atlas } : null;
    this.state.labels =
      drawn?.colours || drawn?.selection
        ? JSON.stringify([
            atlas,
            drawn.colours && fingerprint(JSON.stringify(drawn.colours.colors)),
            drawn.selection && [
              region!.id,
              drawn.selection.atlas,
              fingerprint(JSON.stringify(drawn.selection.colors)),
            ],
          ])
        : null;
    if (
      (unnamed && this.heldGrid(atlas)) ||
      JSON.stringify([this.state.paint, this.state.labels]) !== before
    )
      this.emit();
  }

  /**
   * The paint and the colours by the cut's own grid, and the selection by the first grid that labels
   * it or the regions it gathers: the cut's, the surface atlas's, then any published one.
   */
  private async labelsToDraw(
    paint: Paint | null,
    colours: boolean,
    region: Region | null,
    atlas: string,
  ) {
    if (paint) await this.tissues.load(atlas);
    const layer = paint ? this.tissues.layers.get(atlas)! : null;
    await this.tissues.loadMetadata();
    const atlases = this.tissues.metadata?.atlases ?? {};
    const ids = new Set(region ? [region.id, ...(region.constituent_regions ?? [])] : []);
    const codesIn = (name: string) =>
      new Set(
        (atlases[name]?.labels ?? []).flatMap((label, code) =>
          label.region_id && ids.has(label.region_id) ? [code] : [],
        ),
      );
    const chosen = region
      ? [atlas, this.model.state.atlas, ...Object.keys(atlases)].find(
          (name) => codesIn(name).size > 0,
        )
      : undefined;
    const [grid, selectionGrid] = await Promise.all([
      this.labelGrid(atlas),
      chosen ? this.labelGrid(chosen) : null,
    ]);
    // Under MRI colour the stage shows the scan, so the selection has no colour to carry. A region that
    // only gathers another atlas's labels takes its own surface's colour, not theirs.
    const shown = (name: string) => {
      if (this.model.state.surfaceColor === 'mri') return [];
      const colours = this.tissues.labelColours(name);
      if (atlases[name]!.labels.some((label) => label.region_id === region!.id)) return colours;
      const surface = this.model.visibleMeshes.find(
        (mesh) => mesh.userData['region_id'] === region!.id,
      ) as Mesh<BufferGeometry, MeshStandardMaterial> | undefined;
      if (!surface) return colours;
      const { r, g, b } = surface.material.color.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
      const own: Rgb = [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
      return colours.map(() => own);
    };
    return {
      paint: layer && {
        volume: layer.volume,
        colors: layer.metadata.labels.map(
          (label) => (label.region_id && paint!.colors.get(label.region_id)) || null,
        ),
      },
      colours: colours ? { volume: grid, colors: this.tissues.labelColours(atlas) } : null,
      selection:
        chosen && selectionGrid
          ? { volume: selectionGrid, codes: codesIn(chosen), colors: shown(chosen), atlas: chosen }
          : null,
    };
  }

  /**
   * Draw the language network on the linked MRI while the cortex draws it, once the views have loaded;
   * its volume downloads the first time. `state.languageNetwork` says when it is drawn, so the planes
   * are sampled again. A failed download is logged, and tried again the next time the map is shown.
   */
  private async syncLanguage(): Promise<void> {
    const wanted = this.volumes !== null && this.model.circuitMap === 'language';
    if (wanted === this.languageAsked) return;
    this.languageAsked = wanted;
    const request = ++this.languageRequest;
    let colour = null;
    if (wanted) {
      const record = this.model.manifest.language_network!;
      try {
        const [{ languageOnPlanes }, volume] = await Promise.all([
          import('../model/language-network.ts'),
          this.languageGrid(record),
        ]);
        colour = languageOnPlanes(volume, record);
      } catch (error) {
        console.error(error);
        return;
      }
      if (request !== this.languageRequest || this.disposed) return;
    }
    this.shownLanguage = colour;
    this.state.languageNetwork = wanted;
    this.emit();
  }

  private languageGrid(record: LanguageNetwork) {
    // The region table and linked MRI can open in either order.
    this.languageVolume ??= loadOtherAnatomyFiles()
      .then(() => loadVolume(record.volume, this.metadataUrl))
      .catch((error) => {
        this.languageVolume = null;
        throw error;
      });
    return this.languageVolume;
  }

  async languageGrids(atlas: string) {
    await this.tissues.loadMetadata();
    const lana = this.model.manifest.language_network;
    const tissue = this.tissues.metadata!.atlases[atlas];
    if (!lana || !tissue || this.disposed) throw new Error('No language ribbon.');
    const [language, labels] = await Promise.all([this.languageGrid(lana), this.labelGrid(atlas)]);
    return {
      labels: tissue.labels,
      anatomy: {
        shape: labels.shape,
        data: labels.data,
        affine: tissue.voxel_to_surface_ras_mm,
        file: tissue.file,
      },
      language: {
        shape: language.shape,
        data: language.data,
        affine: lana.volume.voxel_to_surface_ras_mm,
        file: lana.volume.file,
      },
    };
  }

  /** A cut atlas's label grid if it has loaded. */
  private heldGrid(atlas: string): Volume | null {
    const grid = this.tissues.layers.get(atlas)?.volume ?? this.grids.get(atlas);
    return grid && !(grid instanceof Promise) ? grid : null;
  }

  /** A cut atlas's label grid: the cut's own once it has loaded, else downloaded for the linked MRI alone. */
  private async labelGrid(atlas: string): Promise<Volume> {
    const layer = this.tissues.layers.get(atlas);
    if (layer) return layer.volume;
    let grid = this.grids.get(atlas);
    if (!grid) {
      grid = loadVolume(this.tissues.metadata!.atlases[atlas]!, this.metadataUrl);
      this.grids.set(atlas, grid);
      grid.then(
        (volume) => this.grids.set(atlas, volume),
        () => this.grids.delete(atlas),
      );
    }
    return grid;
  }

  private agreementAt(point: Ras, labelId: number): AgreementCategory | null {
    const shown = this.shownAgreement;
    return shown && categoryAt(shown.structure, labelId, shown.compared.label(point));
  }

  /** Light the cut faces of the pointed-at and the chosen region. */
  setHighlight(highlight: Highlight): void {
    this.tissues.setHighlight(highlight);
  }

  /** Intersect the nearest visible surface or categorical cut-face. */
  intersect(raycaster: Raycaster): CutHit | null {
    const surfaceHit = this.model.intersect(raycaster);
    if (this.group.visible) {
      freshMatrices(this.group);
      const cap = this.tissues.intersect(raycaster);
      if (cap && (!surfaceHit || cap.distance < surfaceHit.distance + 1e-9)) {
        return cap;
      }
    }
    return surfaceHit;
  }

  /** See `SolidSections.stencilCaps`. */
  get stencilCaps(): Mesh[] {
    return this.tissues.solids.stencilCaps;
  }

  /** Pick the nearest visible surface or categorical cut-face label. */
  pick(raycaster: Raycaster): Region | null {
    const hit = this.intersect(raycaster);
    return hit && hitRegion(hit, this.model.regions);
  }

  /** Loading while any download the status waits on runs, else the latest job's failure, else ready. */
  private get jobStatus(): SectionsStatus {
    return this.loading.size > 0 ? 'loading' : this.state.error ? 'error' : 'ready';
  }

  /** Hold the status at loading while `work` downloads; whoever awaits it settles the status. */
  private async whileLoading<T>(work: () => Promise<T>): Promise<T> {
    const job = {};
    this.loading.add(job);
    this.state.status = 'loading';
    this.emit();
    try {
      return await work();
    } finally {
      this.loading.delete(job);
    }
  }

  /** A job ended without drawing or failing: report the status only if that changed it. */
  private settle(): void {
    const status = this.jobStatus;
    if (status === this.state.status) return;
    this.state.status = status;
    this.emit();
  }

  private succeed(): void {
    this.state.error = null;
    this.state.status = this.jobStatus;
    this.emit();
  }

  /** The status carries a code for the app to word: `asset-fetch`, `asset-updated` or `cut-failed`. */
  report(error: unknown): void {
    this.state.error =
      isCode(error) && (error.code === 'asset-fetch' || error.code === 'asset-updated')
        ? error.code
        : 'cut-failed';
    this.state.status = this.jobStatus;
    console.error(error);
    this.emit();
  }

  emit(redrawStage = true): void {
    // The model owns display state; the plane is ours, so we report it there
    // rather than have visibility reach across for it.
    this.model.setCutState({ atlas: this.state.cutAtlas, active: this.active });
    if (redrawStage) this.dispatchEvent(new Event('redraw'));
    this.dispatchEvent(new Event('change'));
    // The views loading and the cut atlas changing both come through here.
    void this.syncPaint();
    void this.syncLanguage();
  }

  dispose(): void {
    this.disposed = true;
    this.requestNumber++;
    this.model.removeEventListener('change', this.onModelChange);
    this.model.removeEventListener('circuitmapchange', this.onCircuitMap);
    this.tissues.dispose();
    this.model.setClippingPlanes([]);
    this.group.removeFromParent();
  }
}
