import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AtlasLayers } from './anatomy.ts';
import type { BuildListener } from './scan.ts';
import type { ScanProvenance } from './provenance.ts';
import type { ScanStatistics } from './statistics.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';
import type { Manifest, Region } from '../../types/index.ts';
import { regionVolume } from '../catalog/region-volume.ts';

// The fit and the registration, which need a GPU and FreeSurfer's licence, answer these.
const fits = vi.hoisted(() => {
  vi.resetModules();
  return { surfaces: null as unknown, registered: null as unknown, fittedTo: null as unknown };
});
vi.mock('./topofit/surfaces.ts', () => ({
  loadTopoFit: async () => {},
  fitSurfaces: async (t1: Uint8Array) => {
    fits.fittedTo = t1;
    return fits.surfaces;
  },
}));
vi.mock('./register/register.ts', () => ({ registeredLayers: async () => fits.registered }));
vi.mock('./anatomy.ts', { spy: true });
vi.mock('./volume-file.ts', { spy: true });
afterAll(() => {
  vi.doUnmock('./topofit/surfaces.ts');
  vi.doUnmock('./register/register.ts');
  vi.doUnmock('./anatomy.ts');
  vi.doUnmock('./volume-file.ts');
  vi.resetModules();
});

const { GRID, scanCortices, shadedAnatomy } = await import('./anatomy.ts');
const { scanFiles } = await import('./files.ts');
const { addCaudates, GRID_TO_SCANNER } = await import('./files-test-support.ts');
const { readLayers } = await import('./fsaverage/read.ts');
const { NIFTI_HEADER_BYTES, writeNiftiHeader } = await import('./mgh.ts');
const { MINDSNAP_CODES } = await import('./mindsnap.ts');
const { occlusionOf } = await import('./occlusion.ts');
const { stubOcclusionWorkers } = await import('./occlusion-test-support.ts');
const { buildScanFiles, conformScan } = await import('./scan.ts');
const { statisticsCsv } = await import('./statistics.ts');
const support = await import('./subject-test-support.ts');
const { volumeFile } = await import('./volume-file.ts');

beforeAll(support.buildSubject, 60_000);

/** The synthetic brain, with a block of each other class of mindsnap's beside it. */
function labelledScan() {
  const codes = support.codes.map((code) => (code === 77 ? 2 : code));
  const present = new Set(codes);
  MINDSNAP_CODES.filter((code) => !present.has(code)).forEach((code, n) => {
    const [i, j] = [40 + 4 * (n % 20), 40 + 4 * Math.floor(n / 20)];
    for (const at of [0, 1, 2, 3, 4, 5, 6, 7])
      codes[i + (at & 1) + GRID[0] * (j + ((at >> 1) & 1) + GRID[1] * (60 + (at >> 2)))] = code;
  });
  const scan = {
    shape: [...GRID] as [number, number, number],
    voxelToWorld: GRID_TO_SCANNER,
    volumes: [Float32Array.from(codes, (code) => (code >= 1000 ? 96 : code ? 144 : 0))],
    secondsPerVolume: null,
    intent: 0,
    description: '',
  };
  return { codes, scan };
}

/** MindSnap's labels file of these codes. */
function labelsFile(codes: Uint16Array, voxelToWorld = GRID_TO_SCANNER) {
  const labels = new Uint8Array(NIFTI_HEADER_BYTES + codes.length);
  writeNiftiHeader(labels, GRID, [1, 1, 1], { nifti: 2, bytes: 1 }, voxelToWorld);
  labels.set(
    codes.map((code) => MINDSNAP_CODES.indexOf(code)),
    NIFTI_HEADER_BYTES,
  );
  return labels.buffer;
}

it('builds a registered scan’s last files as if it had built none before, from the cortices and the compressed scan of its first', async () => {
  const { given, fsaverage, vertices, shells, sulcAt, HEMISPHERES } = support;
  const { codes, scan } = labelledScan();
  const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
  const layers = HEMISPHERES.map((hemi) => readLayers(fsaverage, hemi, sphere));
  const both = <T>(of: (hemi: 'lh' | 'rh', h: number) => T) => ({
    lh: of('lh', 0),
    rh: of('rh', 1),
  });
  const surfaces = both(shells) satisfies TopoFitSurfaces;
  const registered = {
    layers: {
      ...given.atlasRecords,
      labels: both((_, h) => layers[h]!.labels),
      language: both((_, h) => layers[h]!.language),
      body: both((_, h) => layers[h]!.body),
    } satisfies AtlasLayers,
    sulc: both((hemi) => Float32Array.from(vertices, ([, , z]) => sulcAt(hemi, z!))),
    sphere: both(() => sphere),
    registration: {
      left: { distance_error_percent: 18, folds: 0 },
      right: { distance_error_percent: 18, folds: 0 },
    },
  };
  fits.surfaces = surfaces;
  fits.registered = registered;
  stubOcclusionWorkers(support.cast);
  vi.stubEnv('SCAN_TOOLS', '/scan-tools/');
  vi.mocked(scanCortices).mockClear();
  vi.mocked(volumeFile).mockClear();
  // As scan-worker.ts hands a build's files over: it keeps none of them.
  const opened: string[][] = [];
  const handOver = (files: Map<string, ArrayBuffer>) => {
    opened.push([...files.keys()]);
    structuredClone(null, { transfer: [...files.values()] });
  };
  const failed = vi.fn();
  const listener: BuildListener = {
    onProgress: () => {},
    onView: () => {},
    onFitFailed: failed,
    onOpen: handOver,
    onLobules: () => {},
    onRegistrationFailed: failed,
  };
  const last = await buildScanFiles(
    'sub-01_T1w.nii.gz',
    scan,
    labelsFile(codes),
    { ...given, segmentation: 'mindsnap', segmentationSeconds: 1 },
    listener,
    true,
    'a licence',
    { run: async () => 'stopped' },
    null,
  );
  expect(failed).not.toHaveBeenCalled();
  expect(opened).toHaveLength(1);
  expect(opened[0]).toContain('mri.volume');

  // The work the two builds share is done once.
  expect(scanCortices).toHaveBeenCalledTimes(1);
  const [cortices] = vi.mocked(scanCortices).mock.results;
  expect(vi.mocked(shadedAnatomy).mock.calls.at(-1)![5]).toBe(cortices!.value);
  const scans = vi.mocked(volumeFile).mock.calls.filter(([file]) => file === 'mri.volume');
  expect(scans).toHaveLength(1);

  const t1 = scans[0]![1] as Uint8Array;
  expect(gunzipSync(new Uint8Array(last!.get('mri.volume')!)).equals(t1)).toBe(true);
  const withDepth = both((hemi) => ({
    ...shells(hemi),
    sulc: registered.sulc[hemi],
    sphere,
  }));
  const { atlasRecords: _, ...companions } = given;
  const alone = await scanFiles({
    ...companions,
    segmentation: 'mindsnap',
    codes,
    t1,
    voxelToWorld: GRID_TO_SCANNER,
    anatomy: await shadedAnatomy(
      codes,
      t1,
      occlusionOf(given.appearance),
      withDepth,
      registered.layers,
    ),
    surfaces: withDepth,
    statistics: () => JSON.parse(new TextDecoder().decode(last!.get('statistics.json'))),
  });
  const drawn = [...alone.files.keys()].filter((name) =>
    /\.(glb|volume)$|^volumes\.json$/.test(name),
  );
  expect(drawn).toContain('mri.volume');
  expect(drawn.filter((name) => name.endsWith('.glb')).length).toBeGreaterThan(4);
  const same = (a?: ArrayBuffer, b?: ArrayBuffer) =>
    !!a && !!b && Buffer.from(a).equals(Buffer.from(b));
  expect(drawn.filter((name) => !same(last!.get(name), alone.files.get(name)))).toEqual([]);
}, 60_000);

it('withholds the volume of a caudate that is mostly CSF, and keeps its label and shape', async () => {
  const { codes, scan } = labelledScan();
  addCaudates(codes, scan.volumes[0]!);
  fits.surfaces = { lh: support.shells('lh'), rh: support.shells('rh') };
  stubOcclusionWorkers(support.cast);
  vi.stubEnv('SCAN_TOOLS', '');
  const files = await buildScanFiles(
    'sub-01_T1w.nii.gz',
    scan,
    labelsFile(codes),
    { ...support.given, segmentation: 'mindsnap', segmentationSeconds: 1 },
    {
      onProgress: () => {},
      onView: () => {},
      onFitFailed: () => {},
      onOpen: () => {},
      onLobules: () => {},
      onRegistrationFailed: () => {},
    },
    true,
    'a licence',
    null,
    null,
  );
  const json = <T>(name: string) => JSON.parse(new TextDecoder().decode(files!.get(name))) as T;
  const { regions, scan_statistics } = json<Manifest>('manifest.json');
  const caudates = regions.filter(({ id }) => ['aseg:left:11', 'aseg:right:50'].includes(id));
  expect(caudates.map((region) => [region.segmentation_volume_mm3, regionVolume(region)])).toEqual([
    [8, undefined],
    [8, 8],
  ]);
  expect(regions.filter(({ mostly_csf }) => mostly_csf).map(({ id }) => id)).toEqual([
    'aseg:left:11',
  ]);
  const statistics = json<ScanStatistics>('statistics.json');
  expect(statisticsCsv(regions, statistics)).toMatch(/,volume,aseg,right,[^\n]*,50,8,mm3/);
  expect(statisticsCsv(regions, statistics)).not.toContain('Left-Caudate');
  expect(json<ScanProvenance>('provenance.json').cautions).toContain('caudate-mostly-csf');
  expect(scan_statistics!.review).toBe(true);
}, 60_000);

describe('a scan built around an outlined lesion', () => {
  const at = (i: number, j: number, k: number) => i + GRID[0] * (j + GRID[1] * k);
  // The left hemisphere's labels 13 mm in front of its centre, and four voxels of the right one's.
  const outlined = async () => {
    const { codes, scan } = labelledScan();
    const outline = new Uint8Array(codes.length);
    let left = 0;
    for (let v = at(0, 0, 141); v < codes.length; v++)
      if (codes[v] && v % GRID[0] > 128) left += outline[v] = 1;
    for (let i = 86; i < 90; i++) outline[at(i, 128, 128)] = 1;
    // Labelled again once filled: another structure where the lesion and its surroundings were.
    const again = codes.slice();
    again[at(168, 128, 150)] = 2;
    again[at(168, 128, 130)] = 17;
    const conformed = await conformScan(scan, labelsFile(codes));
    return {
      scan,
      again,
      volumes: { left, right: 4 },
      lesion: {
        conformed,
        outline,
        // Right is where the first axis falls below 128.
        plane: { normal: [-1, 0, 0] as [number, number, number], offset: -128 },
        filled: conformed.t1.map((byte, v) => (outline[v] ? 77 : byte)),
        mirrored: 0.031249,
      },
    };
  };
  const listener = () => ({
    onProgress: vi.fn(),
    onView: vi.fn(),
    onFitFailed: vi.fn(),
    onOpen: vi.fn<BuildListener['onOpen']>(),
    onLobules: vi.fn<BuildListener['onLobules']>(),
    onRegistrationFailed: vi.fn(),
  });
  const json = <T>(files: Map<string, ArrayBuffer>, name: string) =>
    JSON.parse(new TextDecoder().decode(files.get(name))) as T;
  const stepsOf = (files: Map<string, ArrayBuffer>) =>
    json<{ steps: { step: string }[] }>(files, 'provenance.json').steps.map(({ step }) => step);
  beforeEach(() => {
    vi.stubEnv('SCAN_TOOLS', '');
    fits.surfaces = { lh: support.shells('lh'), rh: support.shells('rh') };
    stubOcclusionWorkers(support.cast);
  });

  it('fits the filled scan, shows it unfilled, and records the lesion laid over the new labels', async () => {
    const { scan, again, volumes, lesion } = await outlined();
    const told = listener();
    // CerebNet's left cerebellar white matter, in two blocks: one in the lesion, one outside it.
    const lobules = new Uint16Array(again.length);
    for (let k = 0; k < 4; k++)
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          lobules[at(166 + i, 126 + j, 142 + k)] = 7;
          lobules[at(166 + i, 126 + j, 110 + k)] = 7;
        }
    let segmented: Uint16Array | undefined;
    const files = await buildScanFiles(
      'sub-01_T1w.nii.gz',
      scan,
      labelsFile(again),
      {
        ...support.given,
        segmentation: 'mindsnap',
        segmentationSeconds: 3,
        lesion: { origin: { from: 'file', file: 'mask.nii.gz' }, seconds: 7 },
      },
      told,
      true,
      'a licence',
      {
        run: async ({ codes }) => {
          segmented = codes;
          return lobules;
        },
      },
      lesion,
    );
    expect(files).toBeNull();
    expect(told.onFitFailed).not.toHaveBeenCalled();
    // Compared by identity alone: a printed difference of two volumes runs out of memory.
    expect(fits.fittedTo === lesion.filled).toBe(true);
    const opened = told.onOpen.mock.calls[0]![0];
    const { t1 } = lesion.conformed;
    expect(gunzipSync(new Uint8Array(opened.get('mri.volume')!)).equals(t1)).toBe(true);
    // The new labels, and the lesion over them.
    const at25 = segmented!.reduce((sum, code) => sum + +(code === 25), 0);
    expect(at25).toBe(volumes.left);
    expect(segmented![at(168, 128, 130)]).toBe(17);
    expect([86, 87, 88, 89].map((i) => segmented![at(i, 128, 128)])).toEqual([57, 57, 57, 57]);

    const statistics = json<ScanStatistics>(opened, 'statistics.json');
    expect(statistics.lesion).toEqual({
      from: 'file',
      file: 'mask.nii.gz',
      volumes_mm3: volumes,
      filled: true,
      mirrored_in_lesion: 0.0312,
    });
    expect(statistics.seconds).toMatchObject({ segmentation: 3, lesion: 7 });
    // No volume between surfaces fitted through tissue that is not the scan's.
    expect(statistics.volumes).toHaveProperty('lhCerebralWhiteMatterVol');
    for (const between of ['lhCortexVol', 'rhCortexVol', 'CortexVol', 'TotalGrayVol'])
      expect(statistics.volumes).not.toHaveProperty(between);
    // The left cortex is open where the lesion is; the right one is whole.
    const { left, right } = statistics.surfaces!;
    expect(left.pial_mm2).toBeLessThan(0.9 * right.pial_mm2);

    const [withLobules] = told.onLobules.mock.calls[0]!;
    const { regions } = json<{ regions: Region[] }>(
      withLobules as Map<string, ArrayBuffer>,
      'manifest.json',
    );
    const white = regions.find(
      ({ source_name, atlas }) =>
        source_name === 'Left-Cerebellum-White-Matter' && atlas !== 'aseg',
    );
    expect(white!.voxel_count).toBe(64);
    const methods = JSON.stringify(json(opened, 'manifest.json'));
    expect(methods).toContain(
      'mindsnap; lesion from a mask file, filled with the other hemisphere’s mirrored tissue before the brain was labelled again and the cortex fitted; cortical surfaces by TopoFit',
    );
    expect(stepsOf(opened)).toEqual(['segmentation', 'surfaces']);
  }, 60_000);

  it('fits the scan as it was read where the lesion could not be filled, and says so', async () => {
    const { scan, again, lesion } = await outlined();
    const files = await buildScanFiles(
      'sub-01_T1w.nii.gz',
      scan,
      labelsFile(again),
      {
        ...support.given,
        segmentation: 'mindsnap',
        segmentationSeconds: 3,
        lesion: { origin: { from: 'suggestion' }, seconds: 7 },
      },
      listener(),
      true,
      'a licence',
      null,
      { ...lesion, filled: null, mirrored: 0.25 },
    );
    expect(fits.fittedTo === lesion.conformed.t1).toBe(true);
    expect(json<ScanStatistics>(files!, 'statistics.json').lesion).toMatchObject({
      from: 'suggestion',
      filled: false,
      mirrored_in_lesion: 0.25,
    });
    expect(JSON.stringify(json(files!, 'manifest.json'))).toContain(
      'lesion suggested by SynthStroke and accepted, not filled, since its mirror image lies partly in the lesion',
    );
    expect(stepsOf(files!)).toEqual(['segmentation', 'lesion', 'surfaces']);
  }, 60_000);

  it('refuses new labels on another grid than the outline’s, or that hold no brain', async () => {
    const { scan, again, lesion } = await outlined();
    const moved = GRID_TO_SCANNER.map((row, r) =>
      row.map((v, c) => (r === 0 && c === 3 ? v + 1 : v)),
    );
    const build = (labels: ArrayBuffer) =>
      buildScanFiles(
        'sub-01_T1w.nii.gz',
        scan,
        labels,
        {
          ...support.given,
          segmentation: 'mindsnap',
          segmentationSeconds: 3,
          lesion: { origin: { from: 'suggestion' }, seconds: 7 },
        },
        listener(),
        false,
        null,
        null,
        lesion,
      );
    await expect(build(labelsFile(again, moved))).rejects.toThrow(
      'The filled scan was labelled on another grid',
    );
    await expect(build(labelsFile(again.map(() => 0)))).rejects.toMatchObject({ code: 'input' });
  });
});
