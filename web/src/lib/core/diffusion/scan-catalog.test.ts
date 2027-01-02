import { afterAll, expect, test, vi } from 'vitest';
import { ASSET_BASE } from '../../../../build/site.ts';
import { readDiffusionAsset } from '../assets/diffusion-assets.ts';
import { SCAN_ANATOMY, serveLocalAnatomy, stageLocalFiles } from '../assets/local-anatomy.ts';
import { TRACT_CATALOGS, loadTractCatalog, ownTractIds, tractCatalog } from './catalogs.ts';
import { SCAN_TRACT_CATALOG, withScanTracts } from './scan-catalog.ts';

// The catalogs' list is module state the unit files share (isolate: false).
vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});

const BASE = new URL(`${ASSET_BASE}models/${SCAN_ANATOMY}/`, 'https://planum.test/');
const ANATOMY = {
  id: SCAN_ANATOMY,
  display_name: 'Your scan',
  label: 'Your scan',
  individual: true,
};
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const listed = (bundles: { id: string; file: string }[]) =>
  bytes({ schema_version: 1, resample_step_mm: 0.5, bundles });
const open = (files: [string, ArrayBuffer][]) =>
  serveLocalAnatomy(ANATOMY, BASE, new Map([['manifest.json', bytes({})], ...files]));

test('a scan without tracts keeps the published tracts as a reference', async () => {
  open([]);
  await loadTractCatalog(SCAN_ANATOMY);
  expect(TRACT_CATALOGS).toHaveLength(1);
  expect(tractCatalog(SCAN_ANATOMY).anatomy).toBe('cdmd');
  expect(ownTractIds(SCAN_ANATOMY)).toEqual([]);
});

test('a scan’s tract list is its own catalog, named as the published bundles and read from its files', async () => {
  const trk = Uint8Array.of(1, 2, 3).buffer;
  open([
    [
      SCAN_TRACT_CATALOG,
      listed([
        { id: 'cst-right', file: 'cst.right.trk' },
        { id: 'callosum-7', file: 'callosum.7.trk' },
      ]),
    ],
    ['tracts/cst.right.trk', trk],
  ]);
  await loadTractCatalog(SCAN_ANATOMY);
  const catalog = tractCatalog(SCAN_ANATOMY);
  const published = TRACT_CATALOGS[0]!;
  const named = (id: string) => published.bundles.find((bundle) => bundle.id === id)!;
  expect(catalog.anatomy).toBe(SCAN_ANATOMY);
  expect(catalog.brain_outline).toBeUndefined();
  expect(catalog.maps).toEqual([]);
  expect(catalog.bundles).toEqual([
    {
      id: 'cst-right',
      file: 'your-scan/tracts/cst.right.trk',
      name: named('cst-right').name,
      class: 'projection',
      past_midline_mm: Infinity,
      initial: true,
    },
    {
      id: 'callosum-7',
      file: 'your-scan/tracts/callosum.7.trk',
      name: named('callosum-7').name,
      class: 'commissural',
      past_midline_mm: Infinity,
      segment: named('callosum-7').segment,
    },
  ]);
  expect(ownTractIds(SCAN_ANATOMY)).toEqual(['cst-right', 'callosum-7']);
  // The bundle's file is the scan's own, served from memory: nothing is fetched.
  vi.stubGlobal('location', new URL('https://planum.test/'));
  const fetch = vi.spyOn(globalThis, 'fetch');
  const read = await readDiffusionAsset(catalog.bundles[0]!.file);
  expect([...new Uint8Array(read.buffer)]).toEqual([1, 2, 3]);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockRestore();
  vi.unstubAllGlobals();
});

test('another scan opened without tracts drops the earlier scan’s catalog', async () => {
  open([[SCAN_TRACT_CATALOG, listed([{ id: 'mcp', file: 'mcp.trk' }])]]);
  await loadTractCatalog(SCAN_ANATOMY);
  expect(ownTractIds(SCAN_ANATOMY)).toEqual(['mcp']);
  open([]);
  await loadTractCatalog(SCAN_ANATOMY);
  expect(ownTractIds(SCAN_ANATOMY)).toEqual([]);
  expect(TRACT_CATALOGS).toHaveLength(1);
});

test('a tract list that names a bundle the published catalog lacks is refused', async () => {
  open([[SCAN_TRACT_CATALOG, listed([{ id: 'fornix-left', file: 'fornix.left.trk' }])]]);
  await expect(loadTractCatalog(SCAN_ANATOMY)).rejects.toThrow('unknown bundle: fornix-left');
});

test('a later build of the scan keeps the tract files it holds, staged ones first', () => {
  const [first, second, mesh] = [bytes('first'), bytes('second'), bytes('mesh')];
  open([['tracts/mcp.trk', first]]);
  const built = new Map([['cortex.glb', mesh]]);
  expect([...withScanTracts(built)]).toEqual([
    ['cortex.glb', mesh],
    ['tracts/mcp.trk', first],
  ]);
  stageLocalFiles(new Map([['tracts/mcp.trk', second]]));
  expect(withScanTracts(built).get('tracts/mcp.trk')).toBe(second);
  // A scan without tracts gets the build as it is.
  open([]);
  expect(withScanTracts(built)).toBe(built);
});
