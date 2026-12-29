import { readIn } from '../../core/coordinates/spaces.ts';
import type { Cluster } from '../../core/user-map/clusters.ts';
import type { MapCourse } from '../../core/user-map/course.ts';
import type { CortexSurface, MapDisplay, MapSummary } from '../../core/user-map/display.ts';
import type { OverlapAreas } from '../../core/user-map/overlap.ts';
import type { MapRegionTable } from '../../core/user-map/region-table.ts';
import { MAP_SLOTS, validDisplay } from '../../core/user-map/display.ts';
import type { CoordinateSpaces } from '../../types/index.ts';
import type { EngineMapSlot, EngineUserMap } from '../api.ts';

export interface FakeMapSlot extends EngineMapSlot {
  /** The space of the loaded map, the volume it was carried at, and what the stage draws. */
  readonly loaded: string | null;
  readonly loadedVolume: number | null;
  readonly shown: MapDisplay | null;
  /** A `load` is waiting to be settled. */
  readonly loading: boolean;
  /** Each threshold the clusters were asked for, in order. */
  readonly clusterThresholds: readonly number[];
  /** Each [threshold, minVoxels, volume] the clusters and the drawn extent were asked for, in order. */
  readonly clusterSizes: readonly (readonly [number, number, number])[];
  readonly extents: readonly (readonly [number, number, number])[];
  /** What `cortexReach` answers. */
  reach: ReadonlyMap<string, number | null>;
  /** Settle the pending `load` with this summary, or reject it with this error. */
  settle(result: MapSummary | Error): void;
}

export interface FakeUserMap extends EngineUserMap {
  readonly maps: readonly FakeMapSlot[];
  readonly top: number;
  readonly surface: CortexSurface;
}

/** The maps without a brain: `load` waits until the test settles it, so its loading state can be seen. */
export function createFakeUserMap(
  /** The published registrations, or true for an anatomy that reads any space. */
  spaces: CoordinateSpaces | boolean,
  table: (threshold: number) => Cluster[] = () => [],
  courses: (region: string) => MapCourse | null = () => null,
  areas: (regions: readonly string[]) => OverlapAreas = () => ({ map: 0, function: 0, both: 0 }),
  regionTables: () => Promise<MapRegionTable> = () =>
    Promise.reject(new Error('This fake has no region table.')),
): FakeUserMap {
  let top = MAP_SLOTS - 1;
  let surface: CortexSurface = 'pial';
  const maps = Array.from({ length: MAP_SLOTS }, () =>
    createFakeMapSlot(spaces, table, courses, areas, regionTables),
  );
  return {
    available: spaces !== false,
    maps,
    get top() {
      return top;
    },
    setTop(slot) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= MAP_SLOTS) {
        throw new RangeError(`There is no map slot ${slot}.`);
      }
      top = slot;
    },
    get surface() {
      return surface;
    },
    setSurface(next) {
      surface = next;
    },
    setOverlap() {},
  };
}

function createFakeMapSlot(
  spaces: CoordinateSpaces | boolean,
  table: (threshold: number) => Cluster[],
  courses: (region: string) => MapCourse | null,
  areas: (regions: readonly string[]) => OverlapAreas,
  regionTables: () => Promise<MapRegionTable>,
): FakeMapSlot {
  const clusterThresholds: number[] = [];
  const clusterSizes: [number, number, number][] = [];
  const extents: [number, number, number][] = [];
  let loaded: string | null = null;
  let loadedVolume: number | null = null;
  let shown: MapDisplay | null = null;
  let pending: {
    space: string;
    volume: number;
    resolve: (summary: MapSummary) => void;
    reject: (error: Error) => void;
  } | null = null;
  const supersede = () => {
    pending?.reject(Object.assign(new Error('The map was replaced.'), { name: 'AbortError' }));
    pending = null;
  };
  return {
    reach: new Map(),
    get loaded() {
      return loaded;
    },
    get loadedVolume() {
      return loadedVolume;
    },
    get shown() {
      return shown;
    },
    get loading() {
      return pending !== null;
    },
    get clusterThresholds() {
      return clusterThresholds;
    },
    get clusterSizes() {
      return clusterSizes;
    },
    get extents() {
      return extents;
    },
    async extent(threshold, minVoxels, volume) {
      if (!loaded) throw new Error('No map is loaded.');
      extents.push([threshold, minVoxels, volume]);
    },
    async course(region) {
      if (!loaded) throw new Error('No map is loaded.');
      return courses(region);
    },
    async regionTable() {
      if (!loaded) throw new Error('No map is loaded.');
      return regionTables();
    },
    async overlapAreas(regions) {
      if (!loaded || !shown) throw new Error('No map is drawn.');
      return areas(regions);
    },
    async cortexReach() {
      if (!loaded) throw new Error('No map is loaded.');
      return this.reach;
    },
    async clusters(threshold, minVoxels, volume) {
      if (!loaded) throw new Error('No map is loaded.');
      clusterThresholds.push(threshold);
      clusterSizes.push([threshold, minVoxels, volume]);
      return table(threshold);
    },
    async load(_file, space, volume) {
      supersede();
      if (!spaces) throw new Error('This anatomy publishes no template registration.');
      if (spaces !== true) readIn(spaces, space);
      return new Promise((resolve, reject) => {
        pending = { space, volume, resolve, reject };
      });
    },
    settle(result) {
      if (!pending) throw new Error('No map is loading.');
      const { space, volume, resolve, reject } = pending;
      pending = null;
      if (result instanceof Error) {
        reject(result);
        return;
      }
      loaded = space;
      loadedVolume = volume;
      shown = null;
      resolve(result);
    },
    show(display) {
      if (display && !loaded) throw new Error('No map is loaded.');
      if (display && !validDisplay(display)) throw new RangeError('Invalid map display.');
      shown = display;
    },
    clear() {
      supersede();
      loaded = null;
      loadedVolume = null;
      shown = null;
    },
  };
}
