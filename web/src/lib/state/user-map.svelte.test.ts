import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Cluster } from '../core/user-map/clusters.ts';
import { VOLUMES_PER_SECOND } from '../core/user-map/display.ts';
import type { MapSummary } from '../core/user-map/display.ts';
import { MapFileError } from '../core/user-map/map-file-error.ts';
import { MAX_FILE_BYTES } from '../core/user-map/nifti.ts';
import { createFakeUserMap } from '../engine/fake/user-map.ts';
import type { LinkedMap, SurfaceColor } from '../types/index.ts';
import { createUserMapStore } from './user-map.svelte.ts';

const summary: MapSummary = {
  shape: [97, 115, 97],
  voxelMm: [2, 2, 2],
  range: [-5.2, 7.8054],
  binary: false,
  intent: 5,
  description: '',
  volumes: 1,
  secondsPerVolume: null,
  cortexCovered: 0.99,
};

/**
 * The maps and their fake engine; `store` and `engine` are the first slot's, which a single map
 * is read into.
 */
function setup(color: SurfaceColor = 'atlas', table?: (threshold: number) => Cluster[]) {
  const engines = createFakeUserMap(true, table);
  const display = {
    color,
    setColor(value: SurfaceColor) {
      display.color = value;
    },
  };
  const maps = createUserMapStore({ engine: engines, display });
  return { engine: engines.maps[0]!, engines, display, store: maps.maps[0]!, maps };
}

const file = (name: string) => new File([new Uint8Array(4)], name);
// `open` reads the file before it asks the engine, which then waits to be settled.
const loading = (engine: { readonly loading: boolean }) =>
  expect.poll(() => engine.loading).toBe(true);

test('a statistical map waits for its threshold, then is drawn over the tissue colour it takes from the atlas', async () => {
  const { engine, display, store } = setup();
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  expect(store.state).toEqual({ status: 'loading', name: 'zstat1.nii.gz' });
  engine.settle(summary);
  await opened;
  expect(store.state).toEqual({ status: 'ready', name: 'zstat1.nii.gz', summary });
  expect(store.settings).toEqual({
    threshold: Number.NaN,
    max: 7.81,
    opacity: 1,
    colours: 'red-yellow',
  });
  expect(store.title).toBe('zstat1');
  expect(store.statistic).toBe('z');
  expect(engine.shown).toBeNull();
  expect(display.color).toBe('atlas');

  store.setSettings({ ...store.settings, threshold: 3.1 });
  expect(engine.shown).toEqual({ threshold: 3.1, max: 7.81, opacity: 1, colours: 'red-yellow' });
  expect(display.color).toBe('tissue');
  store.setShown(false);
  expect(engine.shown).toBeNull();
  expect(display.color).toBe('atlas');
});

test('the title and statistic are the reader’s to change; an empty title gives the file’s back', async () => {
  const { engine, store } = setup();
  const opened = store.open(file('spmT_0001.nii'));
  await loading(engine);
  engine.settle({ ...summary, intent: 0 });
  await opened;
  expect(store.statistic).toBe('t');
  store.setTitle('  Faces > Houses ');
  store.setStatistic(null);
  expect([store.title, store.statistic]).toEqual(['Faces > Houses', null]);
  store.setTitle('   ');
  expect(store.title).toBe('spmT_0001');
});

test('a file of p values is refused and leaves the stage, by its header or its BIDS name; a 1 − p map is read', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { engine, store } = setup();
  const read = async (name: string, intent: number) => {
    const opened = store.open(file(name));
    await loading(engine);
    engine.settle({ ...summary, intent, range: [0, 1] });
    await opened;
  };
  for (const [name, intent] of [
    ['map.nii.gz', 22],
    ['sub-01_stat-p_statmap.nii.gz', 0],
  ] as const) {
    await read(name, intent);
    expect(store.state).toMatchObject({ status: 'error', name });
    expect((store.state as { error: MapFileError }).error.code).toBe('pValues');
    expect(engine.loaded).toBeNull();
    // Reading it again would refuse it again.
    expect(store.state).not.toHaveProperty('retry');
  }
  await read('tfce_corrp_tstat1.nii.gz', 0);
  expect(store.state.status).toBe('ready');
});

test('a threshold the stage cannot draw hides the map until it can', async () => {
  const { engine, store } = setup();
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  engine.settle(summary);
  await opened;
  store.setSettings({ threshold: 9, max: 7.81, opacity: 1, colours: 'red-yellow' });
  expect(engine.shown).toBeNull();
  expect(store.drawn).toBe(false);
  store.setSettings({ threshold: 3.1, max: 7.81, opacity: 0.5, colours: 'red-yellow' });
  expect(engine.shown).toEqual({ threshold: 3.1, max: 7.81, opacity: 0.5, colours: 'red-yellow' });
});

test('the scan and a colour the reader chose meanwhile are left as they are', async () => {
  const { engine, display, store } = setup('mri');
  const opened = store.open(file('mask.nii'));
  await loading(engine);
  engine.settle({ ...summary, range: [0, 1], binary: true });
  await opened;
  expect(store.settings).toEqual({ threshold: 0.5, max: 1, opacity: 1, colours: 'red-yellow' });
  expect(display.color).toBe('mri');

  display.color = 'atlas';
  store.setShown(false);
  store.setShown(true);
  expect(display.color).toBe('tissue');
  display.color = 'network';
  store.remove();
  expect(display.color).toBe('network');
  expect(engine.shown).toBeNull();
  expect(store.state).toEqual({ status: 'empty' });
});

test('a file that cannot be placed is reported by name, and the colour taken for the last map is given back', async () => {
  const { engine, display, store } = setup();
  const first = store.open(file('a.nii'));
  await loading(engine);
  engine.settle(summary);
  await first;
  store.setSettings({ ...store.settings, threshold: 2 });
  expect(display.color).toBe('tissue');
  const second = store.open(file('b.nii'));
  await loading(engine);
  expect(display.color).toBe('atlas');
  const refused = new MapFileError('tooManyVolumes', [300, 61]);
  engine.settle(refused);
  await second;
  expect(store.state).toEqual({ status: 'error', name: 'b.nii', error: refused });
  // The last map is not left on the stage under the error.
  expect(engine.loaded).toBeNull();
});

test('FUNC-55 · a file larger than any map is reported by name, never read nor handed to the engine', async () => {
  const { engine, store } = setup();
  const huge = file('bold.nii.gz');
  Object.defineProperty(huge, 'size', { value: MAX_FILE_BYTES + 1 });
  const read = vi.spyOn(huge, 'arrayBuffer');
  await store.open(huge);
  expect(store.state).toMatchObject({ status: 'error', name: 'bold.nii.gz' });
  const { error } = store.state as { error: MapFileError };
  expect(error).toBeInstanceOf(MapFileError);
  expect([error.code, error.params]).toEqual(['fileSize', [MAX_FILE_BYTES + 1, MAX_FILE_BYTES]]);
  expect(read).not.toHaveBeenCalled();
  expect(engine.loading).toBe(false);
});

test('a map opened over one still loading replaces it, and the first never lands', async () => {
  const { engine, store } = setup();
  const first = store.open(file('first.nii'));
  await loading(engine);
  const second = store.open(file('second.nii'));
  await loading(engine);
  await first;
  expect(store.state).toEqual({ status: 'loading', name: 'second.nii' });
  engine.settle(summary);
  await second;
  expect(store.state.status === 'ready' && store.state.name).toBe('second.nii');
});

test('another template reads the same file again and keeps how it is drawn', async () => {
  const { engine, store } = setup();
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  engine.settle(summary);
  await opened;
  store.setSettings({ threshold: 3.1, max: 6, opacity: 0.8, colours: 'red-yellow' });
  store.setTitle('Faces > Houses');
  const moved = store.setSpace('spm12');
  await loading(engine);
  expect(store.state.status).toBe('loading');
  engine.settle(summary);
  await moved;
  expect(engine.loaded).toBe('spm12');
  expect(engine.shown).toEqual({ threshold: 3.1, max: 6, opacity: 0.8, colours: 'red-yellow' });
  expect(store.title).toBe('Faces > Houses');
});

test('a template that fails leaves the file to be read again in the one before', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { engine, store } = setup();
  const opened = store.open(file('zstat1.nii.gz'));
  const before = store.space;
  await loading(engine);
  engine.settle(summary);
  await opened;
  vi.spyOn(engine, 'load').mockRejectedValueOnce(new Error('HTTP 503'));
  await store.setSpace('spm12');
  expect(store.state.status).toBe('error');
  const back = store.setSpace(before);
  await loading(engine);
  engine.settle(summary);
  await back;
  expect(store.state).toEqual({ status: 'ready', name: 'zstat1.nii.gz', summary });
});

test('the template a file’s name gives goes with the file, and the reader’s own choice outweighs it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { engine, store } = setup();
  const read = async (result: MapSummary | Error) => {
    const opened = store.open(file('space-X_map.nii'), 'x');
    await loading(engine);
    expect(store.space).toBe('x');
    engine.settle(result);
    await opened;
  };
  await read(summary);
  expect([engine.loaded, store.space]).toEqual(['x', 'x']);
  store.remove();
  expect(store.space).toBe('unstated');
  await read(new MapFileError('zeros'));
  expect(store.space).toBe('unstated');

  // Choosing "not stated" is a choice too.
  void store.setSpace('spm12');
  void store.setSpace('unstated');
  const opened = store.open(file('space-X_map.nii'), 'x');
  await loading(engine);
  engine.settle(summary);
  await opened;
  expect([engine.loaded, store.space]).toEqual(['unstated', 'unstated']);
});

test('the cluster table follows the threshold the map is drawn at, not its scale or opacity', async () => {
  const peak = (threshold: number): Cluster[] => [
    {
      id: 1,
      sign: 1,
      voxels: 10,
      sizeMm3: 80,
      peaks: [{ mm: [-38, -22, 56], value: threshold + 4 }],
    },
  ];
  const { engine, store } = setup('atlas', peak);
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  engine.settle(summary);
  await opened;
  expect(store.clusters).toEqual({ status: 'idle' });
  store.setSettings({ ...store.settings, threshold: 3.1 });
  await expect.poll(() => store.clusters.status).toBe('ready');
  expect(store.clusters).toEqual({
    status: 'ready',
    threshold: 3.1,
    minVoxels: 0,
    volume: 0,
    data: peak(3.1),
  });
  store.setSettings({ ...store.settings, max: 6, opacity: 0.5 });
  store.setSettings({ ...store.settings, threshold: 4 });
  await expect.poll(() => store.clusters.status === 'ready' && store.clusters.threshold).toBe(4);
  expect(engine.clusterThresholds).toEqual([3.1, 4]);
  store.setShown(false);
  expect(store.clusters).toEqual({ status: 'idle' });
});

test('the cortex surface chosen reaches the engine', () => {
  const { engines, maps } = setup();
  maps.setSurface('mid');
  expect([maps.surface, engines.surface]).toEqual(['mid', 'mid']);
});

test('a minimum cluster size trims the drawn map and the table at the threshold drawn', async () => {
  const { engine, store } = setup();
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  engine.settle(summary);
  await opened;
  store.setSettings({ ...store.settings, threshold: 3.1 });
  store.setMinVoxels(20);
  expect(engine.extents.at(-1)).toEqual([3.1, 20, 0]);
  await expect.poll(() => store.clusters.status === 'ready' && store.clusters.minVoxels).toBe(20);
  expect(engine.clusterSizes.at(-1)).toEqual([3.1, 20, 0]);
  store.setSettings({ ...store.settings, threshold: 4 });
  expect(engine.extents.at(-1)).toEqual([4, 20, 0]);
  expect(() => store.setMinVoxels(2.5)).toThrow(RangeError);
  expect(store.minVoxels).toBe(20);
  // Each trimmed map placed says so, for the linked MRI to draw it again.
  const before = store.placed;
  store.setMinVoxels(30);
  await expect.poll(() => store.placed).toBeGreaterThan(before);
});

const series: MapSummary = { ...summary, volumes: 3, secondsPerVolume: 2 };

async function openSeries(name = 'fir.nii.gz') {
  const context = setup();
  const opened = context.store.open(file(name));
  await loading(context.engine);
  context.engine.settle(series);
  await opened;
  return context;
}

test('a series draws the volume chosen, and lists that volume’s clusters', async () => {
  const { engine, store } = await openSeries();
  expect(engine.loadedVolume).toBe(0);
  store.setSettings({ ...store.settings, threshold: 3.1 });
  store.setVolume(2);
  expect(store.volume).toBe(2);
  expect(engine.extents.at(-1)).toEqual([3.1, 0, 2]);
  await expect.poll(() => store.clusters.status === 'ready' && store.clusters.volume).toBe(2);
  expect(engine.clusterSizes.at(-1)).toEqual([3.1, 0, 2]);
  expect(() => store.setVolume(3)).toThrow(RangeError);
  expect(() => store.setVolume(1.5)).toThrow(RangeError);
  expect(store.volume).toBe(2);
});

test('a replacement mask starts without the previous file’s cluster filter, which a template change keeps', async () => {
  const { engine, store } = await openSeries();
  store.setMinVoxels(20);
  const moved = store.setSpace('spm12');
  await loading(engine);
  engine.settle(series);
  await moved;
  expect(store.minVoxels).toBe(20);

  const next = store.open(file('mask.nii'));
  await loading(engine);
  engine.settle({ ...summary, range: [0, 1], binary: true });
  await next;
  expect(store.minVoxels).toBe(0);
  expect(engine.extents.at(-1)).toEqual([0.5, 0, 0]);
  expect(engine.clusterSizes.at(-1)).toEqual([0.5, 0, 0]);
});

test('an extent failure stops playback and removes the previous volume', async () => {
  const { engine, store, display } = await openSeries();
  store.setSettings({ ...store.settings, threshold: 3 });
  const error = new Error('Volume failed');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(engine, 'extent').mockRejectedValueOnce(error);
  store.setPlaying(true);
  try {
    await expect.poll(() => store.state.status).toBe('error');
    expect(store.state).toMatchObject({ name: 'fir.nii.gz', error });
    expect(store.playing).toBe(false);
    expect(store.drawn).toBe(false);
    expect(engine.shown).toBeNull();
    expect(display.color).toBe('atlas');
  } finally {
    store.remove();
  }
});

test('a series read again in another template keeps its volume; another file starts at the first', async () => {
  const { engine, store } = await openSeries();
  store.setVolume(2);
  const reread = store.setSpace('spm12');
  await loading(engine);
  engine.settle(series);
  await reread;
  expect([engine.loadedVolume, store.volume]).toEqual([2, 2]);
  const next = store.open(file('other.nii.gz'));
  await loading(engine);
  engine.settle(series);
  await next;
  expect([engine.loadedVolume, store.volume]).toEqual([0, 0]);
});

test('a drawn series plays volume by volume and loops, listing no clusters until it is paused', async () => {
  vi.useFakeTimers();
  try {
    const { engine, store } = await openSeries();
    expect(() => store.setPlaying(true)).toThrow(/drawn series/);
    store.setSettings({ ...store.settings, threshold: 3.1 });
    store.setVolume(1);
    store.setPlaying(true);
    expect(store.clusters).toEqual({ status: 'idle' });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.volume).toBe(2);
    await vi.advanceTimersByTimeAsync(1000 / VOLUMES_PER_SECOND);
    expect(store.volume).toBe(0);
    expect(engine.extents.map(([, , volume]) => volume)).toEqual([0, 1, 2, 0]);
    store.setPlaying(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.volume).toBe(0);
    await vi.waitFor(() =>
      expect(store.clusters.status === 'ready' && store.clusters.volume).toBe(0),
    );
    // Hiding the map stops it.
    store.setPlaying(true);
    store.setShown(false);
    expect(store.playing).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test('a region’s course is the engine’s', async () => {
  const course = { means: Float32Array.of(1, 2, 3), counts: Uint32Array.of(5, 5, 5), points: 5 };
  const engines = createFakeUserMap(true, undefined, (region) => (region === 'v1' ? course : null));
  const store = createUserMapStore({
    engine: engines,
    display: { color: 'atlas' as SurfaceColor, setColor() {} },
  }).maps[0]!;
  const engine = engines.maps[0]!;
  const opened = store.open(file('fir.nii.gz'));
  await loading(engine);
  engine.settle(series);
  await opened;
  expect(await store.course('v1')).toBe(course);
  expect(await store.course('thalamus')).toBeNull();
});

/** A first map read and drawn in `space`, and the maps it was read into. */
async function drawnFirst(space = 'spm12') {
  const context = setup();
  const { engine, store } = context;
  void store.setSpace(space);
  const opened = store.open(file('zstat1.nii.gz'));
  await loading(engine);
  engine.settle(summary);
  await opened;
  store.setSettings({ ...store.settings, threshold: 3.1 });
  return context;
}

test('FUNC-60 · a map added beside another goes on top in its template, in the other colour scale', async () => {
  const { engines, display, maps, store } = await drawnFirst();
  expect(maps.free).toBe(1);
  const added = maps.add(file('mask.nii'));
  const second = maps.maps[1]!;
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle({ ...summary, range: [0, 1], binary: true });
  await added;
  expect([maps.top, engines.top]).toEqual([1, 1]);
  expect(engines.maps[1]!.loaded).toBe('spm12');
  expect(second.settings).toEqual({ threshold: 0.5, max: 1, opacity: 1, colours: 'green-magenta' });
  expect(maps.drawnMaps.map((map) => map.slot)).toEqual([1, 0]);
  expect(maps.free).toBeNull();
  expect(() => maps.add(file('third.nii'))).toThrow(/Every map slot/);
  // The tissue colour is held until the last drawn map goes.
  expect(display.color).toBe('tissue');
  store.setShown(false);
  expect(display.color).toBe('tissue');
  second.remove();
  expect(display.color).toBe('atlas');
  expect(maps.listed.map((map) => map.slot)).toEqual([0]);
});

test('FUNC-60 · either map can be drawn on top, but only a loaded one', async () => {
  const { engines, maps } = await drawnFirst();
  expect(() => maps.setTop(1)).toThrow(/slot 1/);
  const added = maps.add(file('b.nii'));
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle(summary);
  await added;
  maps.setTop(0);
  expect([maps.top, engines.top]).toEqual([0, 0]);
  expect(maps.listed.map((map) => map.slot)).toEqual([0, 1]);
  // A map added in place of the one underneath goes over the one left.
  maps.maps[1]!.remove();
  const again = maps.add(file('c.nii'));
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle(summary);
  await again;
  expect([maps.top, engines.top]).toEqual([1, 1]);
});

test('FUNC-62 · a second series is refused while the other map is one, which stays as it was drawn', async () => {
  const { engines, maps, store } = await drawnFirst();
  const added = maps.add(file('fir.nii.gz'));
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle(series);
  await added;
  expect(maps.maps[1]!.state.status).toBe('ready');
  // Read again in place of the first: now both would step through volumes.
  const again = store.open(file('fir2.nii.gz'));
  await loading(engines.maps[0]!);
  engines.maps[0]!.settle(series);
  await again;
  expect(store.state).toMatchObject({ status: 'error', name: 'fir2.nii.gz' });
  expect((store.state as { error: MapFileError }).error.code).toBe('secondSeries');
  expect(engines.maps[0]!.loaded).toBeNull();
  expect(maps.maps[1]!.state).toMatchObject({ status: 'ready', summary: series });
  expect(engines.maps[1]!.loaded).toBe('spm12');
});

test('FUNC-60 · a removed map leaves nothing of itself in its slot: the next map read there is drawn whole', async () => {
  const { engines, maps } = await drawnFirst();
  const second = maps.maps[1]!;
  const added = maps.add(file('b.nii'));
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle(summary);
  await added;
  second.setSettings({ ...second.settings, threshold: 3 });
  second.setMinVoxels(20);
  second.setShown(false);
  second.setTitle('Faces');
  second.remove();
  const again = maps.add(file('c.nii'));
  await loading(engines.maps[1]!);
  engines.maps[1]!.settle(summary);
  await again;
  second.setSettings({ ...second.settings, threshold: 3 });
  expect([second.shown, second.drawn, second.minVoxels, second.title]).toEqual([
    true,
    true,
    0,
    'c',
  ]);
  expect(engines.maps[1]!.extents.at(-1)).toEqual([3, 0, 0]);
});

test('a file read that ends after a newer map is loaded never reaches the engine', async () => {
  const { engine, store } = setup();
  let release!: (value: ArrayBuffer) => void;
  const pending = new Promise<ArrayBuffer>((resolve) => {
    release = resolve;
  });
  const slow = Object.assign(file('slow.nii'), { arrayBuffer: vi.fn(() => pending) });
  const first = store.open(slow, 'mni');
  await expect.poll(() => slow.arrayBuffer.mock.calls.length).toBe(1);
  const second = store.open(file('second.nii'), 'spm12');
  await loading(engine);
  engine.settle(summary);
  await second;
  release(new ArrayBuffer(4));
  await Promise.resolve();
  await Promise.resolve();
  if (engine.loading) engine.settle(summary);
  await first;
  expect([store.state.status === 'ready' && store.state.name, store.space, engine.loaded]).toEqual([
    'second.nii',
    'spm12',
    'spm12',
  ]);
});

describe('NeuroVault images', () => {
  const image = (number: number, drawn: Partial<LinkedMap> = {}): LinkedMap => ({
    image: number,
    threshold: null,
    max: null,
    space: null,
    colours: null,
    opacity: 1,
    minVoxels: 0,
    ...drawn,
  });
  /** neurovault.org, answering each image's record and file; `refuse` makes the next request fail. */
  function neurovault(change: object = {}) {
    const site = { refuse: false };
    vi.stubGlobal('fetch', async (url: string, { signal }: RequestInit) => {
      signal!.throwIfAborted();
      if (site.refuse) return new Response('', { status: 503 });
      const id = /images\/(\d+)\//.exec(url)![1];
      if (!url.includes('/api/')) return new Response(new Uint8Array(4));
      return Response.json({
        name: `Faces ${id}`,
        file: `http://neurovault.org/media/images/${id}/tstat1.nii.gz`,
        file_size: 4,
        map_type: 'T map',
        target_template_image: 'MNI152NLin2009cAsym',
        not_mni: false,
        ...change,
      });
    });
    return site;
  }
  afterEach(() => vi.unstubAllGlobals());

  test('NVLT-7 · an image is read as NeuroVault describes it, and drawn as its link says', async () => {
    neurovault();
    const { engine, display, store, maps } = setup();
    const opened = store.open(image(3155, { threshold: 3.1, opacity: 0.6, minVoxels: 20 }));
    expect(store.state).toEqual({ status: 'loading', name: 'NeuroVault 3155' });
    await loading(engine);
    engine.settle(summary);
    await opened;
    expect(store.state).toEqual({ status: 'ready', name: 'NeuroVault 3155', summary });
    // The record's own words, over the header's z.
    expect([store.title, store.statistic, store.space]).toEqual([
      'Faces 3155',
      't',
      'mni152nlin2009casym',
    ]);
    expect(engine.loaded).toBe('mni152nlin2009casym');
    expect(engine.shown).toEqual({
      threshold: 3.1,
      max: 7.81,
      opacity: 0.6,
      colours: 'red-yellow',
    });
    expect(store.minVoxels).toBe(20);
    expect([display.color, maps.heldColor]).toEqual(['tissue', 'atlas']);
    store.setTitle('Mine');
    store.setTitle('');
    expect(store.title).toBe('Faces 3155');
    // A colour chosen over the map is the reader's; none is held for it any more.
    display.color = 'network';
    expect(maps.heldColor).toBeNull();
  });

  test('NVLT-8 · the link names what differs from how the image opens, and follows each change', async () => {
    neurovault();
    const { engine, store, maps } = setup();
    expect(maps.linked).toEqual([]);
    const opened = store.open(image(3155, { threshold: 3.1 }));
    expect(maps.linked).toEqual([image(3155, { threshold: 3.1 })]);
    await loading(engine);
    engine.settle(summary);
    await opened;
    expect(maps.linked).toEqual([image(3155, { threshold: 3.1 })]);
    store.setSettings({ threshold: 2, max: 9, opacity: 0.5, colours: 'green-magenta' });
    store.setMinVoxels(5);
    const changed = image(3155, {
      threshold: 2,
      max: 9,
      opacity: 0.5,
      colours: 'green-magenta',
      minVoxels: 5,
    });
    expect(maps.linked).toEqual([changed]);
    // Read again in another template, it is the same image.
    const again = store.setSpace('unstated');
    await loading(engine);
    engine.settle(summary);
    await again;
    expect(maps.linked).toEqual([{ ...changed, space: 'unstated' }]);
    // A scale that cannot be drawn is not written: the link would not be read back.
    store.setSettings({ ...store.settings, threshold: 12 });
    expect(maps.linked).toEqual([{ ...changed, space: 'unstated', threshold: null, max: null }]);
    store.setShown(false);
    expect(maps.linked).toEqual([]);
    store.setShown(true);
    store.remove();
    expect(maps.linked).toEqual([]);
  });

  test('NVLT-27 · a link without a threshold is drawn on NeuroVault’s scale, and carries none until one is chosen', async () => {
    neurovault();
    const { engine, store, maps } = setup();
    async function follow(asked: LinkedMap, change: Partial<typeof summary> = {}) {
      maps.removeLinked();
      const [[map, placed]] = maps.place([asked])! as [[typeof store, LinkedMap]];
      const opened = map.open(placed);
      await loading(engine);
      engine.settle({ ...summary, ...change });
      await opened;
      return [store.settings.threshold, store.settings.max, store.byViewer];
    }
    // Image 494326 (−5.774 to 4.135), on which NeuroVault's viewer opens at 1 to 3.
    const range: [number, number] = [-5.77386999130249, 4.135221481323242];
    expect(await follow(image(494326, { opacity: 0.6 }), { range })).toEqual([1, 3, true]);
    expect(store.drawn).toBe(true);
    const bare = image(494326, { opacity: 0.6 });
    expect(maps.linked).toEqual([bare]);
    // How it looks is not its threshold.
    store.setSettings({ ...store.settings, opacity: 1 });
    expect(store.byViewer).toBe(true);
    const again = store.setSpace('unstated');
    await loading(engine);
    engine.settle({ ...summary, range });
    await again;
    expect(store.byViewer).toBe(true);
    store.setSettings({ ...store.settings, threshold: 2 });
    // NeuroVault's own numbers, chosen, are a threshold like any other.
    store.setSettings({ ...store.settings, threshold: 1 });
    expect(store.byViewer).toBe(false);
    expect(maps.linked).toMatchObject([{ threshold: 1, max: 3 }]);

    // A threshold in the link, a mask, and a map without positive values keep their own rule.
    expect(await follow(image(1, { threshold: 1 }), { range })).toEqual([1, 5.78, false]);
    expect(await follow(image(1), { range: [0, 1], binary: true })).toEqual([0.5, 1, false]);
    expect(await follow(image(1), { range: [-4, 0] })).toEqual([Number.NaN, 4, false]);
    // Opened by its number in Overlay, the image waits for a threshold.
    maps.removeLinked();
    const own = store.open(image(1));
    await loading(engine);
    engine.settle({ ...summary, range });
    await own;
    expect([store.drawn, store.byViewer]).toEqual([false, false]);
  });

  test('NVLT-9 · a file read over an image, or beside it, is never in the link', async () => {
    neurovault();
    const { engines, maps } = setup();
    const first = maps.maps[0]!.open(image(3155, { threshold: 3 }));
    await loading(engines.maps[0]!);
    engines.maps[0]!.settle(summary);
    await first;
    const second = maps.add(file('mine.nii'));
    await loading(engines.maps[1]!);
    engines.maps[1]!.settle(summary);
    await second;
    expect(maps.linked).toEqual([image(3155, { threshold: 3 })]);
    const over = maps.maps[0]!.open(file('other.nii'));
    expect(maps.linked).toEqual([]);
    await loading(engines.maps[0]!);
    engines.maps[0]!.settle(summary);
    await over;
    expect(maps.linked).toEqual([]);
    expect(maps.maps[0]!.title).toBe('other');
  });

  test('a file read in the slot an image held is not in the image’s template; one added beside it is', async () => {
    for (const space of [null, 'spm12']) {
      for (const leave of ['over', 'removed', 'beside']) {
        neurovault();
        const { engines, maps } = setup();
        const store = maps.maps[0]!;
        const opened = store.open(image(3155, { space }));
        await loading(engines.maps[0]!);
        engines.maps[0]!.settle(summary);
        await opened;
        if (leave === 'removed') store.remove();
        const slot = leave === 'beside' ? 1 : 0;
        const mine = leave === 'beside' ? maps.add(file('mine.nii')) : store.open(file('mine.nii'));
        await loading(engines.maps[slot]!);
        engines.maps[slot]!.settle(summary);
        await mine;
        const expected = leave === 'beside' ? (space ?? 'mni152nlin2009casym') : 'unstated';
        expect([maps.maps[slot]!.space, engines.maps[slot]!.loaded], leave).toEqual([
          expected,
          expected,
        ]);
      }
    }
  });

  test('a file whose name gives its template is read in it, beside an image in another', async () => {
    neurovault();
    const { engines, maps } = setup();
    const opened = maps.maps[0]!.open(image(3155, { space: 'spm12' }));
    await loading(engines.maps[0]!);
    engines.maps[0]!.settle(summary);
    await opened;
    const mine = maps.add(file('mine.nii'), 'mni152nlin2009casym');
    await loading(engines.maps[1]!);
    engines.maps[1]!.settle(summary);
    await mine;
    expect(engines.maps[1]!.loaded).toBe('mni152nlin2009casym');
  });

  test('NVLT-10 · a failed image stays in the link, and opens when it is asked for again', async () => {
    const site = neurovault();
    site.refuse = true;
    const { engine, store, maps } = setup();
    const asked = image(3155, { threshold: 3 });
    await store.open(asked);
    expect(store.state).toMatchObject({ status: 'error', name: 'NeuroVault 3155' });
    expect(maps.linked).toEqual([asked]);
    site.refuse = false;
    const opened = store.open(asked);
    await loading(engine);
    engine.settle(summary);
    await opened;
    expect(store.drawn).toBe(true);
  });

  test('an image is judged by its record: a z map with the header of the p map it came from opens', async () => {
    neurovault();
    const { engine, store } = setup();
    const opened = store.open(image(3155));
    await loading(engine);
    engine.settle({ ...summary, intent: 22 });
    await opened;
    expect(store.state.status).toBe('ready');
  });

  test('NVLT-11 · a download given up neither draws nor reports a failure', async () => {
    neurovault();
    const { engine, store } = setup();
    const given = store.open(image(3155));
    store.remove();
    await given;
    expect(store.state).toEqual({ status: 'empty' });
    expect(engine.loading).toBe(false);
  });

  test('NVLT-12 · a link’s images take the empty slots, the last on top, each in colours of its own', async () => {
    neurovault();
    const { engines, maps } = setup();
    const placed = maps.place([image(1, { threshold: 3 }), image(2, { colours: 'red-yellow' })])!;
    expect(placed.map(([map, { image, colours }]) => [map.slot, image, colours])).toEqual([
      [0, 1, 'green-magenta'],
      [1, 2, 'red-yellow'],
    ]);
    expect(maps.top).toBe(1);
    const opening = placed.map(([map, asked]) => map.open(asked));
    for (const engine of engines.maps) {
      await loading(engine);
      engine.settle(summary);
    }
    await Promise.all(opening);
    maps.setTop(0);
    // The one on top last.
    expect(maps.linked.map(({ image }) => image)).toEqual([2, 1]);

    maps.removeLinked();
    expect(maps.listed).toEqual([]);
    const mine = maps.add(file('mine.nii'));
    await loading(engines.maps[0]!);
    engines.maps[0]!.settle(summary);
    await mine;
    // The reader's file keeps its slot and its colours.
    expect(maps.place([image(1), image(2)])).toBeNull();
    expect(maps.place([image(1)])!.map(([map, { colours }]) => [map.slot, colours])).toEqual([
      [1, 'green-magenta'],
    ]);
    maps.removeLinked();
    expect(maps.listed.map(({ title }) => title)).toEqual(['mine']);
  });
});
