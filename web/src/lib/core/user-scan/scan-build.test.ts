import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { AtlasLayers } from './anatomy.ts';
import type { BuildListener } from './scan.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';

// The fit and the registration, which need a GPU and FreeSurfer's licence, answer these.
const fits = vi.hoisted(() => {
  vi.resetModules();
  return { surfaces: null as unknown, registered: null as unknown };
});
vi.mock('./topofit/surfaces.ts', () => ({
  loadTopoFit: async () => {},
  fitSurfaces: async () => fits.surfaces,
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
const { GRID_TO_SCANNER } = await import('./files-test-support.ts');
const { readLayers } = await import('./fsaverage/read.ts');
const { NIFTI_HEADER_BYTES, writeNiftiHeader } = await import('./mgh.ts');
const { MINDSNAP_CODES } = await import('./mindsnap.ts');
const { occlusionOf } = await import('./occlusion.ts');
const { stubOcclusionWorkers } = await import('./occlusion-test-support.ts');
const { buildScanFiles } = await import('./scan.ts');
const support = await import('./subject-test-support.ts');
const { volumeFile } = await import('./volume-file.ts');

beforeAll(support.buildSubject, 60_000);

it('builds a registered scan’s last files as if it had built none before, from the cortices and the compressed scan of its first', async () => {
  const { given, fsaverage, vertices, shells, sulcAt, HEMISPHERES } = support;
  // The synthetic brain, with a block of each other class of mindsnap's beside it.
  const codes = support.codes.map((code) => (code === 77 ? 2 : code));
  const present = new Set(codes);
  MINDSNAP_CODES.filter((code) => !present.has(code)).forEach((code, n) => {
    const [i, j] = [40 + 4 * (n % 20), 40 + 4 * Math.floor(n / 20)];
    for (const at of [0, 1, 2, 3, 4, 5, 6, 7])
      codes[i + (at & 1) + GRID[0] * (j + ((at >> 1) & 1) + GRID[1] * (60 + (at >> 2)))] = code;
  });
  const labels = new Uint8Array(NIFTI_HEADER_BYTES + codes.length);
  writeNiftiHeader(labels, GRID, [1, 1, 1], { nifti: 2, bytes: 1 }, GRID_TO_SCANNER);
  labels.set(
    codes.map((code) => MINDSNAP_CODES.indexOf(code)),
    NIFTI_HEADER_BYTES,
  );
  const scan = {
    shape: [...GRID] as [number, number, number],
    voxelToWorld: GRID_TO_SCANNER,
    volumes: [Float32Array.from(codes, (code) => (code >= 1000 ? 96 : code ? 144 : 0))],
    secondsPerVolume: null,
    intent: 0,
    description: '',
  };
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
    labels.buffer,
    { ...given, segmentation: 'mindsnap', segmentationSeconds: 1 },
    listener,
    true,
    'a licence',
    { label: async () => 'stopped' },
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
