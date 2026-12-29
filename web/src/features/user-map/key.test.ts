import assert from 'node:assert/strict';
import { test } from 'vitest';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { render } from 'svelte/server';
import OverlayMap from './OverlayMap.svelte';
import type { MapDisplay, Statistic } from '../../lib/core/user-map/display.ts';
import type { MapLayer, UserMapStore } from '../../lib/state/user-map.svelte.ts';
import type { CoordinateSpaces, Manifest } from '../../lib/types/index.ts';
import { readRepoJson } from '../../../test/repo.ts';
import { snapshotCaption } from '../snapshot/snapshot.ts';
import { mapCaptions, mapKey, mapKeys, mapSaid } from './key.ts';

const spaces = readRepoJson<Manifest>('public/models/cdmd/manifest.json')
  .coordinate_spaces as CoordinateSpaces;

function store({
  slot = 0,
  name = 'zstat1.nii.gz',
  range = [-5.2, 7.81] as [number, number],
  settings = { threshold: 3.1, max: 7.81, opacity: 1, colours: 'red-yellow' } as MapDisplay,
  space = 'unstated',
  drawn = true,
  title = 'zstat1',
  statistic = 'z' as Statistic | null,
  minVoxels = 0,
  volumes = 1,
  secondsPerVolume = null as number | null,
  volume = 0,
  image = null as number | null,
  byViewer = false,
} = {}) {
  return {
    slot,
    image,
    fileName: name,
    state: {
      status: 'ready',
      name,
      summary: {
        shape: [2, 2, 2],
        voxelMm: [2, 2, 2],
        range,
        binary: false,
        volumes,
        secondsPerVolume,
        cortexCovered: 1,
      },
    },
    volume,
    settings,
    space,
    drawn,
    title,
    statistic,
    minVoxels,
    byViewer,
  } as unknown as MapLayer;
}

/** The maps as the stage draws them: `drawnMaps` holds those given, the one on top first. */
const maps = (drawn: MapLayer[], surface = 'pial') =>
  ({ drawnMaps: drawn, surface }) as unknown as UserMapStore;
const mapCaption = (map: MapLayer, surface = 'pial') =>
  mapCaptions(maps([map], surface), spaces, 'en')[0]!;

test('the key is titled by the map and has a scale, named by its statistic, for each sign beyond the threshold', () => {
  const both = mapKey(store({ title: 'Faces > Houses' }), 'en')!;
  assert.equal(both.title, 'Faces > Houses');
  assert.deepEqual(
    both.rows.map(({ id, label, ramp }) => [id, label, ramp]),
    [
      ['positive', 'z 3.1 to 7.81', ['rgb(255 0 0)', 'rgb(255 255 0)']],
      ['negative', 'z −3.1 to −7.81', ['rgb(0 0 255)', 'rgb(0 255 255)']],
    ],
  );
  // Its negative values never pass −6, so they draw nothing and have no scale.
  const positive = mapKey(
    store({
      settings: { threshold: 6, max: 7.81, opacity: 1, colours: 'red-yellow' },
      statistic: null,
    }),
    'fr',
  )!;
  assert.deepEqual(
    positive.rows.map(({ label }) => label),
    ['de 6 à 7,81'],
  );
  assert.equal(mapKey(store({ drawn: false }), 'en'), null);
});

test('the key omits a sign whose float32 extreme equals the decimal threshold', () => {
  const settings = { threshold: 2.2, max: 3, opacity: 1, colours: 'red-yellow' } as const;
  const at = Math.fround(2.2);
  assert.deepEqual(mapKey(store({ range: [-at, at], settings }), 'en')!.rows, []);
});

const narrow = { threshold: 0.9999, max: 1.0001, opacity: 1, colours: 'red-yellow' } as const;

test('distinct limits remain distinct on both colour ramps and in the exported scale', () => {
  const layer = store({ settings: narrow });
  assert.deepEqual(
    mapKey(layer, 'en')!.rows.map((row) => row.label),
    ['z 0.9999 to 1.0001', 'z −0.9999 to −1.0001'],
  );
  assert.equal(mapKey(layer, 'fr')!.rows[1]!.label, 'z de −0,9999 à −1,0001');
  assert.ok(mapCaption(layer).details.includes('|z| > 0.9999, colours to 1.0001'));
});

test('the key rounds long limits, and the caption keeps the scale as it is drawn', () => {
  const labels = (threshold: number, max: number) => {
    const settings = { threshold, max, opacity: 1, colours: 'red-yellow' } as const;
    const layer = store({ range: [0, 1e6], statistic: null, settings });
    return [mapKey(layer, 'en')!.rows[0]!.label, mapCaption(layer).details.at(-1)];
  };
  // NeuroVault's display range of image 647350.
  assert.deepEqual(labels(0.0777945, 0.233383), [
    '0.07779 to 0.2334',
    '|value| > 0.0777945, colours to 0.233383',
  ]);
  // z at P = 0.05, 0.01 and 0.001, two-sided.
  assert.equal(labels(1.96, 8)[0], '1.96 to 8');
  assert.equal(labels(2.576, 8)[0], '2.576 to 8');
  assert.equal(labels(3.290527, 8)[0], '3.291 to 8');
  // Whole numbers stay whole, and limits closer than four digits stay apart.
  assert.equal(labels(95740, 287200)[0], '95740 to 287200');
  assert.equal(labels(100.001, 100.00256)[0], '100.001 to 100.00256');
});

test('NVLT-27 · a scale nobody chose is said to be NeuroVault’s, in the key and in the caption', () => {
  const layer = store({ byViewer: true });
  assert.match(mapKey(layer, 'en')!.note!, /NeuroVault.*not a significance threshold/);
  assert.match(mapKey(layer, 'fr')!.note!, /NeuroVault.*non un seuil de significativité/);
  assert.match(mapCaption(layer).details.at(-1)!, /NeuroVault.*not a significance threshold/);
  assert.equal(mapKey(store(), 'en')!.note, '');
  assert.ok(!mapCaption(store()).details.some((detail) => detail.includes('NeuroVault')));
});

test('NVLT-28 · the key says when the cortex on screen shows nothing in range, with the largest value there', () => {
  const settings = { threshold: 7, max: 20, opacity: 1, colours: 'red-yellow' } as const;
  const note = (largest: number | null, minVoxels = 0, byViewer = false) =>
    mapKey(store({ range: [-9, 26], settings, minVoxels, byViewer }), 'en', { largest })!.note!;
  assert.match(
    note(3.21),
    /^No value .* reaches this range\. The largest there is 3\.21 in magnitude\.$/,
  );
  // A value at the threshold is not drawn, and one just beyond it is.
  assert.match(note(7), /largest there is 7 /);
  assert.equal(note(7.001), '');
  assert.match(note(null), /no value on the cerebral cortex shown/);
  assert.match(note(3.21, 20), /No cluster of 20 voxels or more/);
  assert.equal(note(8, 20), '');
  assert.match(note(3.21, 0, true), /not a significance threshold\. No value/);
  assert.equal(mapKey(store({ settings }), 'en')!.note, '');
});

test('NVLT-29 · a screen reader hears the map’s title, both scales and what they are', () => {
  assert.equal(
    mapSaid(store({ title: 'Faces', byViewer: true }), 'en', { largest: 5 }),
    'Faces. z 3.1 to 7.81, z −3.1 to −7.81. NeuroVault’s display range, not a significance threshold.',
  );
  const settings = { threshold: 9, max: 12, opacity: 1, colours: 'red-yellow' } as const;
  assert.match(
    mapSaid(store({ title: 'Faces', settings }), 'fr', { largest: 5 }),
    /^Faces\. Aucune valeur sur le cortex cérébral affiché n’atteint cette plage\./,
  );
});

test('the reported range and peak both clear the threshold that drew the cluster', () => {
  const value = 3.0009765625;
  const settings = { ...narrow, threshold: 3.0005, max: 3.01 };
  const layer = store({ range: [0, value], settings });
  const ready = layer.state;
  assert.equal(ready.status, 'ready');
  const { body } = render(OverlayMap, {
    props: {
      ready,
      layer: {
        ...layer,
        shown: true,
        clusters: {
          status: 'ready',
          threshold: settings.threshold,
          volume: 0,
          minVoxels: 0,
          data: [{ id: 1, sign: 1, voxels: 1, sizeMm3: 12, peaks: [{ mm: [-42, 22, 6], value }] }],
        },
      },
      map: { surface: 'pial', listed: [layer] } as unknown as UserMapStore,
      spaces,
      lang: 'en',
      onPlace() {},
      askThreshold: false,
    },
  });
  assert.ok(body.includes('values 0 to 3.001'));
  assert.ok(body.includes('z 3.001 at'));
});

test('reopening a valid narrow scale restores both editable limits', () => {
  const layer = store({ settings: narrow });
  const ready = layer.state;
  assert.equal(ready.status, 'ready');
  const { body } = render(OverlayMap, {
    props: {
      ready,
      layer: { ...layer, shown: true, clusters: { status: 'idle' } },
      map: { surface: 'pial', listed: [layer] } as unknown as UserMapStore,
      spaces,
      lang: 'en',
      onPlace() {},
      askThreshold: false,
    },
  });
  assert.ok(body.includes('value="0.9999"'));
  assert.ok(body.includes('value="1.0001"'));
  assert.ok(!body.includes('aria-invalid="true"'));
});

test('the caption gives the title, never the file it renames, the template, the scale by its statistic, a partial opacity and a deeper surface', () => {
  const caption = (overlay: ReturnType<typeof mapCaption>) => {
    const [, , , line] = snapshotCaption('en', {
      subject: 'MGH CDMD sub_013',
      atlas: 'destrieux',
      surfaceColor: 'tissue',
      view: 'left',
      overlays: [overlay],
    });
    return line!.map((runs) => runs.map((run) => run.text).join(''));
  };
  assert.deepEqual(
    caption(
      mapCaption(
        store({
          title: 'Faces > Houses',
          space: 'spm12',
          settings: { threshold: 3.1, max: 7.81, opacity: 0.6, colours: 'red-yellow' },
          minVoxels: 20,
        }),
        'mid',
      ),
    ),
    [
      'Faces > Houses',
      'from SPM12 (TPM)',
      '|z| > 3.1, colours to 7.81',
      'clusters of 20 voxels or more',
      'opacity 60%',
      'on the mid-thickness surface',
    ],
  );
  // A NeuroVault image keeps its number, which is public, under its own name and the reader's.
  for (const title of ['Faces 3155', 'Faces > Houses']) {
    const image = store({ name: 'NeuroVault 3155', image: 3155, title });
    assert.deepEqual(caption(mapCaption(image)).slice(0, 2), [title, 'NeuroVault 3155']);
  }
  // Until it is renamed, the file's name is the title; without a statistic the value is meant.
  assert.deepEqual(caption(mapCaption(store({ statistic: null }))), [
    'zstat1',
    'from MNI, template not stated, read as MNI152NLin2009cAsym',
    '|value| > 3.1, colours to 7.81',
  ]);
  const [, , , line] = snapshotCaption('en', {
    subject: 'MGH CDMD sub_013',
    atlas: 'destrieux',
    surfaceColor: 'tissue',
    view: 'left',
    overlays: [mapCaption(store())],
  });
  assert.equal(line![0]![0]!.strong, true);
});

test('the tract reference shown alone carries no map line', () => {
  const lines = snapshotCaption('en', {
    reference: 'HCP tract reference',
    overlays: [mapCaption(store())],
  });
  assert.equal(lines.length, 1);
});

test('a series names its volume by its time when the header gives one, by its place when not', () => {
  const timed = store({ volumes: 20, secondsPerVolume: 1.5, volume: 4 });
  assert.equal(mapKey(timed, 'en')!.title, 'zstat1 · 6\u202fs');
  assert.equal(mapKey(timed, 'fr')!.title, 'zstat1 · 6\u202fs');
  const untimed = store({ volumes: 20, volume: 4 });
  assert.equal(mapKey(untimed, 'en')!.title, 'zstat1 · 5/20');
  const details = (map: MapLayer) => mapCaption(map).details;
  assert.ok(details(timed).includes('volume 5 of 20 at 6\u202fs'));
  assert.ok(details(untimed).includes('volume 5 of 20'));
  assert.ok(!details(store()).some((detail) => detail.startsWith('volume')));
});

test('FUNC-61 · two drawn maps each have a key in their own colours, and the caption says which is drawn over the other', () => {
  const under = store({ title: 'Faces > Houses' });
  const over = store({
    slot: 1,
    name: 'mask.nii.gz',
    title: 'Mask',
    range: [0, 1],
    settings: { threshold: 0.5, max: 1, opacity: 1, colours: 'green-magenta' },
    statistic: null,
  });
  const drawn = maps([over, under]);
  assert.deepEqual(
    mapKeys(drawn, 'en', { of: () => null })!.map(({ slot, title, rows }) => [
      slot,
      title,
      rows.map((row) => row.ramp),
    ]),
    [
      [1, 'Mask', [['rgb(0 153 0)', 'rgb(0 255 0)']]],
      [
        0,
        'Faces > Houses',
        [
          ['rgb(255 0 0)', 'rgb(255 255 0)'],
          ['rgb(0 0 255)', 'rgb(0 255 255)'],
        ],
      ],
    ],
  );
  const lines = snapshotCaption('en', {
    subject: 'MGH CDMD sub_013',
    view: 'left',
    overlays: mapCaptions(drawn, spaces, 'en'),
  }).map((line) => line.map((runs) => runs.map((run) => run.text).join('')));
  assert.deepEqual(lines.slice(-2), [
    [
      'Mask',
      'from MNI, template not stated, read as MNI152NLin2009cAsym',
      '|value| > 0.5, colours to 1',
      'drawn over Faces > Houses',
    ],
    [
      'Faces > Houses',
      'from MNI, template not stated, read as MNI152NLin2009cAsym',
      '|z| > 3.1, colours to 7.81',
    ],
  ]);
});

test('on the reader’s scan the caption says the map is in the scan’s own space, not from a template', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const own = {
    spaces: [{ id: 'scanner', label: 'This scan’s space', native: { scanner: true } }],
    unstated: { reads_as: 'scanner', alternatives: [] },
  } as unknown as CoordinateSpaces;
  const details = (lang: 'en' | 'fr') => mapCaptions(maps([store()]), own, lang)[0]!.details;
  assert.deepEqual(details('en'), ['in the scan’s own space', '|z| > 3.1, colours to 7.81']);
  assert.equal(details('fr')[0], 'dans l’espace de l’IRM');
  // A FreeSurfer folder adds the template its warp reaches: a map read in it is from that template.
  const folder = {
    spaces: [...own.spaces, { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym' }],
    unstated: own.unstated,
  } as unknown as CoordinateSpaces;
  const caption = (space: string) =>
    mapCaptions(maps([store({ space })]), folder, 'en')[0]!.details[0];
  assert.equal(caption('unstated'), 'in the scan’s own space');
  assert.equal(caption('mni152nlin2009casym'), 'from MNI152NLin2009cAsym');
});
