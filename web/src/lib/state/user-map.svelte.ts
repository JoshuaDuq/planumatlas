import { UNSTATED } from '../core/coordinates/spaces.ts';
import {
  COLOUR_SCALE_IDS,
  MAP_SLOTS,
  VOLUMES_PER_SECOND,
  defaultDisplay,
  fileStatistic,
  mapTitle,
  validDisplay,
  viewerRange,
} from '../core/user-map/display.ts';
import type { CortexSurface, MapDisplay, MapSummary, Statistic } from '../core/user-map/display.ts';
import type { Cluster } from '../core/user-map/clusters.ts';
import type { MapCourse } from '../core/user-map/course.ts';
import { MapFileError } from '../core/user-map/map-file-error.ts';
import type { NeuroVaultImage } from '../core/user-map/neurovault.ts';
import type { EngineMapSlot, EngineUserMap } from '../engine/api.ts';
import type { ColourScale, LinkedMap, SurfaceColor } from '../types/index.ts';

export type UserMapState =
  | { status: 'empty' }
  | { status: 'loading'; name: string }
  | { status: 'ready'; name: string; summary: MapSummary }
  | { status: 'error'; name: string; error: unknown; retry?: () => Promise<void> };

type ClusterAsk = { threshold: number; minVoxels: number; volume: number };
export type ClusterState =
  | { status: 'idle' }
  | ({ status: 'loading' } & ClusterAsk)
  | ({ status: 'ready'; data: Cluster[] } & ClusterAsk)
  | ({ status: 'error'; message: string } & ClusterAsk);

/** Colourings the maps are drawn over as they are: the tissue's own, and the achromatic scan. */
const UNDER: readonly SurfaceColor[] = ['tissue', 'mri'];

const isSeries = (map: MapLayer) => map.state.status === 'ready' && map.state.summary.volumes > 1;

/**
 * The reader's own maps, `MAP_SLOTS` of them: each its file, the template it is in, and how it is
 * drawn, the one added last on top. While any is shown, the surface colour is the tissue's, so no
 * atlas colour competes with the maps'; hiding or removing the last gives back the colour it
 * replaced, unless the reader has changed it meanwhile. A link's image holds the tissue colour even
 * when it cannot be drawn: under its name, the atlas's colours would read as the map.
 */
export function createUserMapStore({
  engine,
  display,
}: {
  engine: EngineUserMap;
  display: { readonly color: SurfaceColor; setColor(color: SurfaceColor): void };
}) {
  let surface = $state<CortexSurface>('pial');
  let top = $state(MAP_SLOTS - 1);
  let heldColor: SurfaceColor | null = null;
  const fromLink = new WeakSet<LinkedMap>();
  const holds = ({ drawn, shown, asked }: MapLayer) =>
    drawn || (shown && asked !== null && fromLink.has(asked));

  /** The tissue colour is held while any map is drawn or named by a link, and given back once none is. */
  function syncColor() {
    if (maps.some(holds)) {
      if (heldColor !== null || UNDER.includes(display.color)) return;
      heldColor = display.color;
      display.setColor('tissue');
      return;
    }
    const color = heldColor;
    heldColor = null;
    if (color !== null && display.color === 'tissue') display.setColor(color);
  }

  /** The first scale no other loaded map is drawn in. */
  function freeColours(slot: number): ColourScale {
    const taken = new Set(
      maps
        .filter((map) => map.slot !== slot && map.state.status === 'ready')
        .map((map) => map.settings.colours),
    );
    return COLOUR_SCALE_IDS.find((id) => !taken.has(id)) ?? COLOUR_SCALE_IDS[0]!;
  }

  function setTop(slot: number) {
    top = slot;
    engine.setTop(slot);
  }

  const maps: MapLayer[] = Array.from({ length: MAP_SLOTS }, (_, slot) =>
    createMapLayer({
      slot,
      engine: engine.maps[slot]!,
      changed: syncColor,
      colours: () => freeColours(slot),
      seriesElsewhere: () => maps.some((map) => map.slot !== slot && isSeries(map)),
      linked: (image) => fromLink.has(image),
    }),
  );

  /** In use: loading, ready or failed, the one on top first. */
  const listed = () =>
    maps.filter((map) => map.state.status !== 'empty').sort((a, b) => order(a) - order(b));
  const order = (map: MapLayer) => (map.slot === top ? 0 : 1);
  const empty = () => maps.filter((map) => map.state.status === 'empty');

  return {
    get available() {
      return engine.available;
    },
    /** Every slot's map, in slot order, whether or not it holds one. */
    maps: maps as readonly MapLayer[],
    /** The maps in use, the one drawn on top first. */
    get listed(): MapLayer[] {
      return listed();
    },
    /** The maps on the stage now, the one on top first. */
    get drawnMaps(): MapLayer[] {
      return listed().filter((map) => map.drawn);
    },
    /** A map is on the stage now. */
    get drawn() {
      return maps.some((map) => map.drawn);
    },
    /** The slot drawn over the other. */
    get top() {
      return top;
    },
    setTop(slot: number): void {
      if (maps[slot]?.state.status !== 'ready')
        throw new Error(`No map is loaded in slot ${slot}.`);
      setTop(slot);
    },
    /** An empty slot a map can be added to, or null when every slot holds one. */
    get free(): number | null {
      return empty()[0]?.slot ?? null;
    },
    /**
     * Read a map into an empty slot, on top of the map there is; its threshold and scale start at the
     * defaults. A file is read in that map's template, or in `named` as `open` says.
     */
    add(source: File | LinkedMap, named: string | null = null): Promise<void> {
      const [map] = empty();
      if (!map) throw new Error('Every map slot holds a map.');
      const other = listed()[0];
      setTop(map.slot);
      // An image is in the template its record states, which is no choice of the reader's.
      const from =
        other && other.image !== null ? { space: other.space, chosen: false } : other?.template;
      return map.open(source, named, from);
    },
    /** The NeuroVault images a link carries, the one on top last: never the reader's own files. */
    get linked(): LinkedMap[] {
      const linked = listed()
        .reverse()
        .flatMap((map) => map.linked ?? []);
      const [only] = linked;
      return linked.length === 1 && only!.colours === COLOUR_SCALE_IDS[0]
        ? [{ ...only!, colours: null }]
        : linked;
    },
    /**
     * The empty slot each of a link's images opens in, the last on top, and the image in colours no
     * other map takes. Null when there are not slots enough for them all.
     */
    place(linked: readonly LinkedMap[]): [MapLayer, LinkedMap][] | null {
      const free = empty();
      if (linked.length > free.length) return null;
      const taken = new Set([
        ...linked.map(({ colours }) => colours),
        ...listed().map(({ settings }) => settings.colours),
      ]);
      const placed = linked.map((image, index): [MapLayer, LinkedMap] => {
        const colours =
          image.colours ?? COLOUR_SCALE_IDS.find((id) => !taken.has(id)) ?? COLOUR_SCALE_IDS[0]!;
        taken.add(colours);
        const asked = { ...image, colours };
        fromLink.add(asked);
        return [free[index]!, asked];
      });
      if (placed.length) setTop(placed.at(-1)![0].slot);
      return placed;
    },
    /** Remove the NeuroVault images, hidden ones too, and keep the reader's own files. */
    removeLinked(): void {
      for (const map of maps) if (map.image !== null) map.remove();
    },
    /** The colour the drawn maps replaced, given back with the last of them; null once the reader chose another. */
    get heldColor(): SurfaceColor | null {
      return display.color === 'tissue' ? heldColor : null;
    },
    /** A map put the tissue colour in place of another, whatever colour the reader chose since. */
    get holdsColor(): boolean {
      return heldColor !== null;
    },
    /** The surface the cortex is drawn on, map or not (Overlay and Display both set it); a cut draws the pial. */
    get surface() {
      return surface;
    },
    setSurface(next: CortexSurface): void {
      surface = next;
      engine.setSurface(next);
    },
  };
}

/** One slot's map and how it is drawn. */
function createMapLayer({
  slot,
  engine,
  changed,
  colours,
  seriesElsewhere,
  linked,
}: {
  slot: number;
  engine: EngineMapSlot;
  /** Called after the map is drawn, hidden or removed. */
  changed: () => void;
  /** The colour scale a newly read map takes. */
  colours: () => ColourScale;
  /** Another slot holds a series: only one map may step through volumes. */
  seriesElsewhere: () => boolean;
  /** The image was named by a link, not opened from Overlay. */
  linked: (image: LinkedMap) => boolean;
}) {
  let state = $state.raw<UserMapState>({ status: 'empty' });
  let space = $state(UNSTATED);
  // The template files are read in, and whether the reader chose it: only then does it outweigh the
  // one a file's name gives, which holds for that file alone.
  let template = { space: UNSTATED, chosen: false };
  let settings = $state.raw<MapDisplay>({
    threshold: Number.NaN,
    max: 1,
    opacity: 1,
    colours: 'red-yellow',
  });
  // The scale is NeuroVault's, for a link that gives none, until the reader changes it.
  let byViewer = $state(false);
  let shown = $state(true);
  // What the key and caption call the map: its file's name and its statistic until the reader says.
  let title = $state('');
  let statistic = $state<Statistic | null>(null);
  let clusters = $state.raw<ClusterState>({ status: 'idle' });
  let clusterRequest = 0;
  // nilearn's cluster_threshold: clusters of fewer voxels are neither drawn nor listed.
  let minVoxels = $state(0);
  let extentRequest = 0;
  // The series' volume drawn, from 0, and whether it steps through them.
  let volume = $state(0);
  let playing = $state(false);
  let playRequest = 0;
  // Counts each map the engine has finished placing, carried or trimmed, for what redraws from it.
  let placed = $state(0);
  let file: File | null = null;
  // The NeuroVault image the map is, as it was asked for, and its record once NeuroVault answers.
  let image = $state.raw<LinkedMap | null>(null);
  let record = $state.raw<NeuroVaultImage | null>(null);
  let reading = new AbortController();

  const isDrawn = () => state.status === 'ready' && shown && validDisplay(settings);

  /**
   * The table follows the volume, threshold and minimum size the map is drawn at; a newer request
   * wins. A playing series lists none, so its volumes are not held up by tables nobody reads.
   */
  function tabulate() {
    if (!isDrawn() || playing) {
      clusterRequest++;
      clusters = { status: 'idle' };
      return;
    }
    const asked: ClusterAsk = { threshold: settings.threshold, minVoxels, volume };
    if (
      clusters.status !== 'idle' &&
      clusters.threshold === asked.threshold &&
      clusters.minVoxels === asked.minVoxels &&
      clusters.volume === asked.volume
    )
      return;
    const ask = ++clusterRequest;
    clusters = { status: 'loading', ...asked };
    engine.clusters(asked.threshold, asked.minVoxels, asked.volume).then(
      (data) => {
        if (ask === clusterRequest) clusters = { status: 'ready', ...asked, data };
      },
      (error: unknown) => {
        if (ask !== clusterRequest) return;
        console.error(error);
        clusters = { status: 'error', ...asked, message: String(error) };
      },
    );
  }

  function failed(name: string, error: unknown) {
    console.error(error);
    const source = file;
    state = {
      status: 'error',
      name,
      error,
      ...(source && { retry: () => read(source, settings) }),
    };
  }

  /**
   * The drawn volume, its small clusters trimmed at the threshold it is drawn at; the engine keeps the
   * last. Settles once it is placed or given up.
   */
  function trim(): Promise<void> {
    const ask = ++extentRequest;
    return engine.extent(settings.threshold, minVoxels, volume).then(
      () => {
        if (ask === extentRequest) placed++;
      },
      (error: Error) => {
        if (ask !== extentRequest || error.name === 'AbortError' || state.status !== 'ready')
          return;
        // The engine may still hold the previous volume. Its image and the new table must go together.
        stop();
        engine.clear();
        failed(state.name, error);
        tabulate();
        changed();
      },
    );
  }

  function draw(): Promise<void> {
    const drawn = isDrawn();
    if (!drawn) {
      extentRequest++;
      stop();
    }
    const placing = drawn ? trim() : Promise.resolve();
    engine.show(drawn ? settings : null);
    changed();
    tabulate();
    return placing;
  }

  function stop() {
    playRequest++;
    playing = false;
  }

  /** Step to the next volume once the last is placed and its share of a second has passed. */
  async function play(ask: number) {
    while (ask === playRequest && state.status === 'ready') {
      const started = performance.now();
      volume = (volume + 1) % state.summary.volumes;
      await draw();
      const left = 1000 / VOLUMES_PER_SECOND - (performance.now() - started);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    }
  }

  const ownTitle = (name: string) => record?.name ?? mapTitle(name);

  /** The image's file, once its record says what it is and the template it is in. */
  async function download(asked: LinkedMap, signal: AbortSignal): Promise<File> {
    const { downloadImage, findImage } = await import('../core/user-map/neurovault.ts');
    const found = await findImage(asked.image, signal);
    signal.throwIfAborted();
    record = found;
    space = asked.space ?? found.space;
    return downloadImage(found, signal);
  }

  /** How a map just read is drawn: as its link says, and at the defaults where it says nothing. */
  function opening(summary: MapSummary): MapDisplay {
    const own = defaultDisplay(summary, image?.colours ?? colours());
    if (!image) return own;
    const { threshold, max, opacity } = image;
    const viewer =
      linked(image) &&
      threshold === null &&
      max === null &&
      !summary.binary &&
      summary.volumes === 1
        ? viewerRange(summary.range[1])
        : null;
    byViewer = viewer !== null;
    if (viewer) return { ...own, ...viewer, opacity };
    return { ...own, threshold: threshold ?? own.threshold, max: max ?? own.max, opacity };
  }

  /** `keep` is how the map was drawn when it is read again in another template. */
  async function read(source: File | LinkedMap, keep: MapDisplay | null) {
    reading.abort();
    reading = new AbortController();
    const { signal } = reading;
    const name = image ? `NeuroVault ${image.image}` : (source as File).name;
    stop();
    const at = keep ? volume : 0;
    extentRequest++;
    engine.clear();
    clusterRequest++;
    clusters = { status: 'idle' };
    state = { status: 'loading', name };
    changed();
    try {
      const next = source instanceof File ? source : await download(source, signal);
      // The reader comes with the first file: nothing of it is needed before.
      const [{ readMapFile }, { holdsPValues }] = await Promise.all([
        import('../core/user-map/nifti.ts'),
        import('../core/user-map/file-name.ts'),
      ]);
      const bytes = await readMapFile(next);
      if (signal.aborted) return;
      const summary = await engine.load(bytes, space, at);
      if (signal.aborted) return;
      if (summary.volumes > 1 && seriesElsewhere()) {
        engine.clear();
        throw new MapFileError('secondSeries');
      }
      // NeuroVault's record has already said what an image holds.
      if (!image && holdsPValues(summary.intent, next.name)) {
        engine.clear();
        throw new MapFileError('pValues');
      }
      file = next;
      volume = at;
      if (!keep) {
        title = ownTitle(next.name);
        statistic =
          record?.statistic ?? fileStatistic(summary.intent, summary.description, next.name);
        minVoxels = image?.minVoxels ?? 0;
      }
      settings = keep ?? opening(summary);
      placed++;
      state = { status: 'ready', name, summary };
      draw();
    } catch (error) {
      if (signal.aborted || (error as Error).name === 'AbortError') return;
      // Another template that failed leaves the file to be read again in the one before.
      if (!keep) {
        file = null;
        space = template.space;
      }
      failed(name, error);
    }
  }

  return {
    slot,
    get state() {
      return state;
    },
    /** The published template the file is read in, or `unstated`. */
    get space() {
      return space;
    },
    /** The template the next file is read in, unless its name gives one and the reader chose none. */
    get template() {
      return template;
    },
    get settings() {
      return settings;
    },
    /** The map is drawn on the scale NeuroVault's viewer opens it on, which nobody chose as a threshold. */
    get byViewer() {
      return byViewer;
    },
    get shown() {
      return shown;
    },
    get title() {
      return title;
    },
    /** The name of the file the map was read from: at NeuroVault, not the image's number. */
    get fileName(): string {
      return record?.fileName ?? ('name' in state ? state.name : '');
    },
    /** The clusters and peaks of the map as drawn, in its own template space. */
    get clusters() {
      return clusters;
    },
    retryClusters() {
      if (clusters.status !== 'error') return;
      clusters = { status: 'idle' };
      tabulate();
    },
    get statistic() {
      return statistic;
    },
    /** The volume of a series drawn, from 0; 0 for a single map. */
    get volume() {
      return volume;
    },
    setVolume(next: number): void {
      const count = state.status === 'ready' ? state.summary.volumes : 0;
      if (!(Number.isInteger(next) && next >= 0 && next < count)) {
        throw new RangeError(`The map has no volume ${next}.`);
      }
      volume = next;
      void draw();
    },
    /** A drawn series steps through its volumes, from the one shown, looping until paused. */
    get playing() {
      return playing;
    },
    setPlaying(next: boolean): void {
      if (!next) {
        stop();
        tabulate();
        return;
      }
      if (playing) return;
      if (state.status !== 'ready' || !isDrawn() || state.summary.volumes < 2) {
        throw new Error('Only a drawn series of volumes can play.');
      }
      playing = true;
      tabulate();
      void play(++playRequest);
    },
    /** A region's mean in each volume of the map, or null for a region the engine has no solid for. */
    course(region: string): Promise<MapCourse | null> {
      return engine.course(region);
    },
    /** Every region's values of the map, as each one's course reads them. */
    regionTable(): ReturnType<EngineMapSlot['regionTable']> {
      return engine.regionTable();
    },
    /** An empty title gives the map's own back: the file's name, or what NeuroVault calls the image. */
    setTitle(next: string): void {
      title = next.trim() || (state.status === 'ready' ? ownTitle(state.name) : '');
    },
    setStatistic(next: Statistic | null): void {
      statistic = next;
    },
    /** Rises each time the engine has placed a new map or a new extent of it. */
    get placed() {
      return placed;
    },
    /** nilearn's cluster_threshold, in the map's own voxels: smaller clusters are not drawn or listed. */
    get minVoxels() {
      return minVoxels;
    },
    setMinVoxels(next: number): void {
      if (!(Number.isInteger(next) && next >= 0)) {
        throw new RangeError(`A minimum cluster size is a whole number of voxels, not ${next}.`);
      }
      minVoxels = next;
      draw();
    },
    /** The map is on the stage now. */
    get drawn() {
      return isDrawn();
    },
    /** The NeuroVault image's number, or null for a file of the reader's. */
    get image(): number | null {
      return image?.image ?? null;
    },
    /** The NeuroVault image as it was asked for, or null for a file of the reader's. */
    get asked(): LinkedMap | null {
      return image;
    },
    /** The NeuroVault image and how it is drawn, as a link carries it; null for a file, or while hidden. */
    get linked(): LinkedMap | null {
      if (!image || !shown) return null;
      if (state.status !== 'ready') return image;
      const own = defaultDisplay(state.summary, settings.colours);
      const { threshold, max, opacity, colours } = settings;
      const valid = validDisplay(settings) && !byViewer;
      return {
        image: image.image,
        threshold: valid && threshold !== own.threshold ? threshold : null,
        max: valid && max !== own.max ? max : null,
        space: space === record!.space ? null : space,
        colours,
        opacity,
        minVoxels,
      };
    },
    /**
     * Read a file in the template the reader chose, else in `named`, the one its name gives, or a
     * NeuroVault image in the one it states. Its threshold and scale start at the defaults, or as the
     * link that names the image gives them.
     */
    open(
      source: File | LinkedMap,
      named: string | null = null,
      from: typeof template = template,
    ): Promise<void> {
      image = source instanceof File ? null : source;
      record = null;
      byViewer = false;
      if (!image) {
        template = from;
        space = from.chosen ? from.space : (named ?? from.space);
      }
      return read(source, null);
    },
    /** Read the open map again in another template, keeping how it is drawn. */
    setSpace(next: string): Promise<void> {
      space = next;
      template = { space, chosen: true };
      return file ? read(file, settings) : Promise.resolve();
    },
    /** A threshold, scale or opacity the stage cannot draw keeps the map hidden until it can. */
    setSettings(next: MapDisplay): void {
      byViewer &&= next.threshold === settings.threshold && next.max === settings.max;
      settings = next;
      draw();
    },
    setShown(next: boolean): void {
      shown = next;
      draw();
    },
    /** Forget the map, and how it was drawn: the next file read into this slot starts afresh. */
    remove(): void {
      reading.abort();
      stop();
      extentRequest++;
      clusterRequest++;
      clusters = { status: 'idle' };
      file = null;
      image = null;
      record = null;
      byViewer = false;
      space = template.space;
      engine.clear();
      state = { status: 'empty' };
      shown = true;
      minVoxels = 0;
      volume = 0;
      title = '';
      statistic = null;
      changed();
    },
  };
}

export type MapLayer = ReturnType<typeof createMapLayer>;
export type UserMapStore = ReturnType<typeof createUserMapStore>;
