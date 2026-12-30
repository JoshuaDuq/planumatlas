import { afterEach, expect, test } from 'vitest';
import type { Region } from '../../../types/index.ts';
import {
  adoptStagedFiles,
  SCAN_ANATOMY,
  serveLocalAnatomy,
  stageLocalFiles,
} from '../../assets/local-anatomy.ts';
import { readGlb, writeGlb } from '../glb.ts';
import {
  withNextbrain,
  withoutNextbrain,
  withScanNextbrain,
  type NextbrainLevel,
} from './level.ts';

const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const parsed = (files: ReadonlyMap<string, ArrayBuffer>, name: string) =>
  JSON.parse(new TextDecoder().decode(files.get(name)!)) as Record<string, any>;
const glb = (ids: string[]) =>
  writeGlb(
    ids.map((id, n) => ({
      name: id,
      extras: { region_id: id },
      color: [n, 20, 30] as [number, number, number],
      positions: Float32Array.of(n, 0, 0, 1, 0, 0, 0, 1, 0),
      normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
      index: Uint32Array.of(0, 1, 2),
    })),
  );
const names = (file: ArrayBuffer | undefined) => readGlb(file!).map(({ name }) => name);

const region = (id: string, extra: Partial<Region> = {}): Region => {
  const [atlas, hemisphere, code] = id.split(':') as [string, 'left' | 'right', string];
  return {
    id,
    atlas,
    hemisphere,
    source_label_id: Number(code),
    kind: 'structure',
    ...extra,
  } as Region;
};
const ASEG = ['aseg:left:4', 'aseg:left:8', 'aseg:left:10', 'aseg:midline:251'];
const LOBULES = ['subregions:left:601', 'subregions:left:7'];

/** A build of a scan, as far as the level reads it. */
function scan(lobules = false): Map<string, ArrayBuffer> {
  return new Map([
    [
      'manifest.json',
      json({
        anatomy: { id: SCAN_ANATOMY },
        detail_levels: [{ id: 'aseg' }, ...(lobules ? [{ id: 'subregions' }] : [])],
        regions: [
          // The lobules' level draws the scan's thalamus too, from a mesh of its own.
          ...ASEG.map((id) =>
            region(id, lobules && id.endsWith(':10') ? { also_drawn_in: ['subregions'] } : {}),
          ),
          ...(lobules ? LOBULES.map((id) => region(id)) : []),
        ],
        cut_atlases: [{ id: 'aseg' }],
      }),
    ],
    [
      'tissue-labels.json',
      json({ version: 1, atlases: { aseg: { file: 'tissues-aseg.volume' } } }),
    ],
    ['structures.glb', glb(ASEG)],
    ...(lobules
      ? ([['subregions.glb', glb([...LOBULES, 'aseg:left:10'])]] as [string, ArrayBuffer][])
      : []),
  ]);
}

const added = (id = 'nextbrain:left:200'): NextbrainLevel => ({
  regions: [region(id, { source_name: 'lateral_nucleus' })],
  glb: glb([id]),
  level: { id: 'nextbrain', label: 'NextBrain', display_geometry: {} },
  cutAtlas: { id: 'nextbrain', label: 'NextBrain', citation: 'doi', surface: false },
  tissues: { file: 'tissues-nextbrain.volume', labels: [] },
  volume: Uint8Array.of(1, 2, 3).buffer,
});

/** Files by name, their JSON read and their meshes named. */
const contents = (files: ReadonlyMap<string, ArrayBuffer>) =>
  Object.fromEntries(
    [...files].map(([name, bytes]) => [
      name,
      name.endsWith('.json')
        ? parsed(files, name)
        : name.endsWith('.glb')
          ? readGlb(bytes)
          : [...new Uint8Array(bytes)],
    ]),
  );

const serve = (files: ReadonlyMap<string, ArrayBuffer>) =>
  serveLocalAnatomy(
    { id: SCAN_ANATOMY, display_name: 'Your scan', label: 'Your scan', individual: true },
    new URL('https://planum.test/models/your-scan/'),
    files,
  );
afterEach(() => serve(new Map()));

test('the level joins a scan with the ventricles, the callosum and the cerebellar cortex it lacks', () => {
  const before = scan();
  const files = withNextbrain(before, added());
  const manifest = parsed(files, 'manifest.json');
  expect(names(files.get('nextbrain.glb'))).toEqual([
    'nextbrain:left:200',
    'aseg:left:4',
    'aseg:left:8',
    'aseg:midline:251',
  ]);
  expect(manifest['detail_levels']).toEqual([
    { id: 'aseg' },
    {
      id: 'nextbrain',
      label: 'NextBrain',
      display_geometry: {},
      file: 'nextbrain.glb',
      region_count: 4,
    },
  ]);
  expect(manifest['regions'].map(({ id, also_drawn_in: levels }: Region) => [id, levels])).toEqual([
    ['aseg:left:4', ['nextbrain']],
    ['aseg:left:8', ['nextbrain']],
    // NextBrain has a thalamus of its own.
    ['aseg:left:10', undefined],
    ['aseg:midline:251', ['nextbrain']],
    ['nextbrain:left:200', undefined],
  ]);
  expect(manifest['cut_atlases'].map(({ id }: { id: string }) => id)).toEqual([
    'aseg',
    'nextbrain',
  ]);
  expect(Object.keys(parsed(files, 'tissue-labels.json')['atlases'])).toEqual([
    'aseg',
    'nextbrain',
  ]);
  expect([...new Uint8Array(files.get('tissues-nextbrain.volume')!)]).toEqual([1, 2, 3]);
  // The build it joined is as it was: the open scan is still served from it.
  expect(contents(before)).toEqual(contents(scan()));
  expect(() => withNextbrain(files, added())).toThrow('already');
});

test('on a scan with lobules the level draws them, not the whole cerebellar cortex', () => {
  const files = withNextbrain(scan(true), added());
  expect(names(files.get('nextbrain.glb'))).toEqual([
    'nextbrain:left:200',
    'aseg:left:4',
    'aseg:midline:251',
    'subregions:left:601',
  ]);
});

test('the level draws an outlined lesion, which NextBrain does not label', () => {
  const lesioned = scan();
  const manifest = parsed(lesioned, 'manifest.json');
  const lesions = ['aseg:left:25', 'aseg:right:57'];
  manifest['regions'].push(...lesions.map((id) => region(id)));
  lesioned.set('manifest.json', json(manifest));
  lesioned.set('structures.glb', glb([...ASEG, ...lesions]));
  const files = withNextbrain(lesioned, added());
  expect(names(files.get('nextbrain.glb'))).toEqual([
    'nextbrain:left:200',
    'aseg:left:4',
    'aseg:left:8',
    'aseg:midline:251',
    ...lesions,
  ]);
  const drawnIn = new Map(
    parsed(files, 'manifest.json')['regions'].map((r: Region) => [r.id, r.also_drawn_in]),
  );
  for (const id of lesions) expect(drawnIn.get(id)).toEqual(['nextbrain']);
  expect(contents(withoutNextbrain(files))).toEqual(contents(lesioned));
});

test('a scan without the level is the scan before it', () => {
  for (const lobules of [false, true]) {
    const before = scan(lobules);
    expect(contents(withoutNextbrain(withNextbrain(before, added())))).toEqual(contents(before));
    expect(withoutNextbrain(before)).toBe(before);
  }
});

test('a later build of the open scan takes the level it holds, over the build’s own structures', () => {
  // Nothing to carry: the build is staged as it is.
  serve(scan());
  const later = scan(true);
  expect(withScanNextbrain(later)).toBe(later);

  serve(withNextbrain(scan(), added()));
  expect(contents(withScanNextbrain(later))).toEqual(contents(withNextbrain(later, added())));

  // A level staged since the scan opened is the one carried.
  stageLocalFiles(withNextbrain(scan(), added('nextbrain:left:300')));
  expect(names(withScanNextbrain(later).get('nextbrain.glb'))[0]).toBe('nextbrain:left:300');
  adoptStagedFiles();
  expect(names(withScanNextbrain(later).get('nextbrain.glb'))[0]).toBe('nextbrain:left:300');
});
