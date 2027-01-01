// Which plates the stage shows, how crowded a stage folds them and where they take their band.
import { describe, expect, test } from 'vitest';
import { LOBE_COLORS, lobeRows } from '../../lib/core/catalog/lobes.ts';
import { anatomies, readModel } from '../../lib/core/catalog/test-support.ts';
import type { Legend } from '../../lib/core/state/paint.ts';
import type { Region, Rgb } from '../../lib/types/index.ts';
import {
  defaultOpen,
  fitsBesideDock,
  highlightCaption,
  keyBand,
  keyedSurface,
  keyHeight,
  keyPlates,
} from './stage-keys.ts';
import type { ColoredNetworks, KeySources, StageRoom } from './stage-keys.ts';

const regions = readModel<{ regions: Region[] }>(`${anatomies.default}/manifest.json`).regions;

const networks: ColoredNetworks = {
  networks: ['Vis', 'Default'],
  colors: { Vis: [120, 18, 134], Default: [205, 62, 78] },
};
const cabNp: ColoredNetworks = {
  networks: ['Visual1', 'Language'],
  colors: { Visual1: [1, 2, 3], Language: [4, 5, 6] },
};
const legend: Legend = {
  map: 'deficit',
  title: 'Aphasia',
  note: 'A note.',
  rows: [
    { id: 'f1', color: [1, 2, 3], label: 'One', pressed: true },
    { id: 'f2', color: [4, 5, 6], label: 'Two', pressed: false, absent: true },
  ],
};

const sources = (extra: Partial<KeySources> = {}): KeySources => ({
  lang: 'en',
  status: 'ready',
  surfaceColor: 'atlas',
  networks,
  cabNp,
  legend: null,
  directionShown: false,
  ...extra,
});

const names = (plates: ReturnType<typeof keyPlates>) => plates.map((plate) => plate.name);

describe('keyPlates', () => {
  test('NVLT-27 an overlay’s plate carries what its key says under the scale', () => {
    const map = { slot: 0, title: 'Faces', rows: [], note: 'NeuroVault’s display range.' };
    expect(keyPlates(sources({ maps: [map] }))[0]!.note).toBe('NeuroVault’s display range.');
  });

  test('a network colour keys its networks under the masthead name of the map', () => {
    const [plate] = keyPlates(sources({ surfaceColor: 'network' }));
    expect(plate).toMatchObject({ name: 'network', map: 'network', title: 'Yeo 7 networks' });
    expect(plate!.rows.map((row) => row.label)).toEqual(['Visual', 'Default mode']);
    expect(plate!.rows[0]!.color).toEqual([120, 18, 134]);
  });

  test('Yeo’s 17 networks key each under its name, in their published order, and say they are not the seven’s parts', () => {
    const networks17: ColoredNetworks = {
      networks: ['VisCent', 'ContC', 'TempPar', 'DefaultA'],
      colors: {
        VisCent: [120, 18, 134],
        ContC: [119, 140, 176],
        TempPar: [12, 48, 255],
        DefaultA: [255, 255, 0],
      },
    };
    const [plate] = keyPlates(sources({ surfaceColor: 'network-17', networks17 }));
    expect(plate).toMatchObject({
      name: 'network',
      map: 'network-17',
      title: 'Yeo 17 networks',
      note: 'A second clustering of the same data, not a subdivision of the 7 networks.',
      pickable: false,
    });
    expect(plate!.rows.map((row) => row.label)).toEqual([
      'Visual central',
      'Frontoparietal control C',
      'Temporal parietal',
      'Default mode A',
    ]);
    expect(plate!.rows[2]!.color).toEqual([12, 48, 255]);
    const [french] = keyPlates(sources({ surfaceColor: 'network-17', networks17, lang: 'fr' }));
    expect(french!.title).toBe('Réseaux Yeo 17');
    expect(french!.rows.map((row) => row.label).slice(1, 3)).toEqual([
      'Contrôle frontopariétal C',
      'Temporo-pariétal',
    ]);
    // The correlation matrix is sorted by the seven, so only their key opens it.
    expect(
      keyPlates(sources({ surfaceColor: 'network-17', networks17, networkMatrix: true }))[0]!
        .action,
    ).toBeUndefined();
    // No key where the build publishes none, and a paint covers it.
    expect(keyPlates(sources({ surfaceColor: 'network-17' }))).toEqual([]);
    expect(names(keyPlates(sources({ surfaceColor: 'network-17', networks17, legend })))).toEqual([
      'paint',
    ]);
  });

  test('the cerebellar map offers lobule comparison only on its own key', () => {
    const cerebellar = [
      {
        id: 'm3',
        domain: 'motor',
        name: 'M3 · hand',
        name_fr: 'M3 · main',
        description: '',
        description_fr: '',
        color: [101, 182, 249] as const,
      },
    ];
    const config = sources({ surfaceColor: 'cerebellar', cerebellar, lang: 'fr' });
    expect(keyPlates(config)[0]).toMatchObject({
      action: { id: 'lobules', label: 'Comparer les lobules cérébelleux' },
      rows: [{ id: 'm3', label: 'M3 · main' }],
    });
    expect(keyPlates({ ...config, cerebellar: null })).toEqual([]);
    expect(keyPlates({ ...config, legend }).some((p) => p.action?.id === 'lobules')).toBe(false);
  });

  test('territories key every branch in its hue, in the atlas order, named in the reader’s language', () => {
    const territories = [
      {
        id: 'aca',
        major: 'aca',
        name: 'Anterior cerebral artery',
        name_fr: 'Artère cérébrale antérieure',
        color: [59, 111, 182] as const,
      },
      {
        id: 'basilar',
        major: 'vb',
        name: 'Basilar',
        name_fr: 'Basilaire',
        color: [126, 87, 166] as const,
      },
    ];
    const [plate] = keyPlates(sources({ surfaceColor: 'territory', territories, lang: 'fr' }));
    expect(plate).toMatchObject({
      name: 'network',
      map: 'territory',
      title: 'Territoires artériels',
      action: { id: 'territory-browser', label: 'Régions par territoire' },
    });
    expect(plate!.rows.map((row) => [row.id, row.label, row.color])).toEqual([
      ['aca', 'Artère cérébrale antérieure', [59, 111, 182]],
      ['basilar', 'Basilaire', [126, 87, 166]],
    ]);
    expect(keyPlates(sources({ surfaceColor: 'territory' }))).toEqual([]);
  });

  test('CAB-NP names its own networks, and French words them', () => {
    const [plate] = keyPlates(sources({ surfaceColor: 'cab-np', lang: 'fr' }));
    expect(plate).toMatchObject({ name: 'network', map: 'cab-np' });
    expect(plate!.rows.map((row) => row.label)).toEqual(['Visuel primaire', 'Langage']);
  });

  test('THICK-04 thickness keys its ramp over the published range, says what it measures, and gives way to a paint', () => {
    const [plate] = keyPlates(sources({ surfaceColor: 'thickness', thickness: [1, 4] }));
    expect(plate).toMatchObject({ name: 'network', map: 'thickness', title: 'Cortical thickness' });
    expect(plate!.rows.map((row) => row.label)).toEqual(['1.0 to 4.0\u202fmm']);
    expect(plate!.rows[0]!.ramp).toEqual([
      'rgb(65 68 135)',
      'rgb(52 95 141)',
      'rgb(42 120 142)',
      'rgb(33 144 140)',
      'rgb(34 168 132)',
      'rgb(67 191 113)',
      'rgb(122 209 81)',
      'rgb(188 223 39)',
      'rgb(253 231 37)',
    ]);
    expect(plate!.rows[0]!.ticks).toEqual([
      { at: 0, label: '1' },
      { at: 1 / 3, label: '2' },
      { at: 2 / 3, label: '3' },
      { at: 1, label: '4\u202fmm' },
    ]);
    // Ends between whole millimetres: only the whole ones are named, where they fall.
    const [between] = keyPlates(sources({ surfaceColor: 'thickness', thickness: [1.5, 4] }));
    expect(between!.rows[0]!.ticks!.map(({ at }) => at)).toEqual([0.2, 0.6, 1]);
    expect(plate!.note).toMatch(/^Measured on this scan by FreeSurfer\./);
    // On the reader's own scan the surfaces are TopoFit's.
    const fitted = sources({ surfaceColor: 'thickness', thickness: [1, 4], thicknessFitted: true });
    expect(keyPlates(fitted)[0]!.note).toMatch(
      /^Measured between the white and pial surfaces TopoFit fitted/,
    );
    const near = 'No thickness is given within 10\u202fmm of the outlined lesion.';
    expect(keyPlates(fitted)[0]!.note).not.toContain(near);
    expect(keyPlates({ ...fitted, thicknessLesion: true })[0]!.note).toMatch(
      new RegExp(`microscope\\. ${near}$`),
    );
    expect(
      keyPlates(sources({ surfaceColor: 'thickness', thickness: [1, 4], lang: 'fr' }))[0]!.rows[0]!
        .label,
    ).toBe('1,0 à 4,0\u202fmm');
    expect(
      names(keyPlates(sources({ surfaceColor: 'thickness', thickness: [1, 4], legend }))),
    ).toEqual(['paint']);
    expect(keyPlates(sources({ surfaceColor: 'thickness' }))).toEqual([]);
  });

  test('each network key offers the map comparison as a second command, where it is published', () => {
    const plate = (extra: Partial<KeySources>) => keyPlates(sources(extra))[0]!;
    const networks17 = { networks: ['Default'], colors: { Default: [1, 2, 3] as Rgb } };
    for (const surfaceColor of ['network', 'network-17', 'cab-np'] as const) {
      expect(plate({ surfaceColor, networks17, networkMaps: true }).also).toEqual({
        id: 'network-maps',
        label: 'Compare network maps',
      });
      expect(plate({ surfaceColor, networks17 }).also).toBeUndefined();
    }
    // The matrix stays the first command under Yeo 7, and the striatal map compares nothing.
    expect(
      plate({ surfaceColor: 'network', networkMatrix: true, networkMaps: true }).action!.id,
    ).toBe('network-matrix');
    expect(plate({ surfaceColor: 'striatal', networkMaps: true }).also).toBeUndefined();
  });

  test('NETM-03 Yeo’s networks’ key alone offers the correlation matrix, where it is published', () => {
    const plate = (extra: Partial<KeySources>) => keyPlates(sources(extra))[0];
    expect(plate({ surfaceColor: 'network', networkMatrix: true })!.action).toEqual({
      id: 'network-matrix',
      label: 'Correlation matrix',
    });
    expect(plate({ surfaceColor: 'network', networkMatrix: true, lang: 'fr' })!.action!.label).toBe(
      'Matrice de corrélation',
    );
    // Not where it is unpublished, nor under the striatal map, which keys the same networks.
    expect(plate({ surfaceColor: 'network', networkMatrix: false })!.action).toBeUndefined();
    expect(plate({ surfaceColor: 'striatal', networkMatrix: true })!.action).toBeUndefined();
  });

  test('SULC-02 sulcal depth keys its ramp around 0, says what the depth is, and gives way to a paint', () => {
    const [plate] = keyPlates(sources({ surfaceColor: 'sulc', sulc: 18 }));
    expect(plate).toMatchObject({ name: 'network', map: 'sulc', title: 'Sulcal depth' });
    expect(plate!.rows.map((row) => row.label)).toEqual(['\u221218 to +18\u202fmm']);
    const ramp = plate!.rows[0]!.ramp!;
    // matplotlib's coolwarm: blue, its neutral centre, red.
    expect([ramp[0], ramp[16], ramp.at(-1), ramp.length]).toEqual([
      'rgb(59 76 192)',
      'rgb(221 221 221)',
      'rgb(180 4 38)',
      33,
    ]);
    expect(plate!.rows[0]!.ticks).toEqual([
      { at: 0, label: '\u221218' },
      { at: 0.5, label: '0' },
      { at: 1, label: '+18\u202fmm' },
    ]);
    expect(plate!.note).toMatch(/outward in sulci \(red\), inward on gyral crowns \(blue\)/);
    expect(
      keyPlates(sources({ surfaceColor: 'sulc', sulc: 18, lang: 'fr' }))[0]!.rows[0]!.label,
    ).toBe('\u221218 à +18\u202fmm');
    expect(names(keyPlates(sources({ surfaceColor: 'sulc', sulc: 18, legend })))).toEqual([
      'paint',
    ]);
    expect(keyPlates(sources({ surfaceColor: 'sulc' }))).toEqual([]);
  });

  test('a paint covers the colour under it: its plate stands alone and carries the legend', () => {
    const plates = keyPlates(sources({ surfaceColor: 'network', legend }));
    expect(names(plates)).toEqual(['paint']);
    expect(plates[0]).toMatchObject({ map: 'deficit', title: 'Aphasia', note: 'A note.' });
    expect(plates[0]!.rows.map(({ id, pressed, absent }) => [id, pressed, absent])).toEqual([
      ['f1', true, false],
      ['f2', false, true],
    ]);
  });

  test('the lobe colour keys its lobes under "Lobes"; a paint covers it, and HCP-MMP has none (STAGE-66)', () => {
    const rowsOf = (atlas: string) => lobeRows(regions, atlas, 'en');
    const plates = keyPlates(sources({ surfaceColor: 'lobe', lobes: rowsOf('destrieux') }));
    expect(plates).toHaveLength(1);
    expect(plates[0]).toMatchObject({ name: 'network', title: 'Lobes', note: '', pickable: false });
    expect(plates[0]!.rows.map((row) => [row.id, row.color])).toEqual(Object.entries(LOBE_COLORS));
    expect(
      names(keyPlates(sources({ surfaceColor: 'lobe', lobes: rowsOf('destrieux'), legend }))),
    ).toEqual(['paint']);
    expect(keyPlates(sources({ surfaceColor: 'lobe', lobes: rowsOf('hcp-mmp') }))).toEqual([]);
  });

  test('a ghost that keeps no region in colour leaves the surface colour nothing to key', () => {
    const state = { surfaceColor: 'lobe', ghostedAround: null, selectedRegion: null } as const;
    expect(keyedSurface(state)).toBe('lobe');
    // The tracts held: every region grey.
    expect(keyedSurface({ ...state, ghostedAround: new Set() })).toBeUndefined();
    expect(
      keyedSurface({ ...state, surfaceColor: 'sulc', ghostedAround: new Set() }),
    ).toBeUndefined();
    // T1 is sampled in the scan shader even on greyed surfaces.
    expect(keyedSurface({ ...state, surfaceColor: 'mri', ghostedAround: new Set() })).toBe('mri');
    // The selection, or a route's regions, keep the colour the key explains.
    expect(keyedSurface({ ...state, ghostedAround: new Set(), selectedRegion: regions[0]! })).toBe(
      'lobe',
    );
    expect(keyedSurface({ ...state, ghostedAround: new Set([regions[0]!.id]) })).toBe('lobe');
  });

  test('rows are toggles only for a pickable legend with more than one row', () => {
    const picked = (extra: Partial<Legend>) =>
      keyPlates(sources({ legend: { ...legend, ...extra } }))[0]!.pickable;
    expect(picked({})).toBe(true);
    expect(picked({ pickable: false })).toBe(false);
    expect(picked({ rows: legend.rows.slice(0, 1) })).toBe(false);
  });

  test('BORDER-05 drawn borders key their atlas as a line, over any colour and paint, in both languages', () => {
    const [comparison] = keyPlates(sources({ atlas: 'destrieux', borders: 'hcp-mmp' }));
    expect(comparison).toMatchObject({
      title: 'Atlas comparison',
      rows: [
        { id: 'fill', label: 'Fill · Destrieux', color: null },
        { id: 'line', label: 'Lines · HCP-MMP', line: true },
      ],
      action: { id: 'remove-borders', label: 'Remove borders' },
    });
    const plates = keyPlates(
      sources({ surfaceColor: 'thickness', thickness: [1, 4], legend, borders: 'hcp-mmp' }),
    );
    expect(names(plates)).toEqual(['paint', 'borders']);
    expect(plates[1]).toMatchObject({
      title: 'HCP-MMP borders',
      rows: [{ id: 'line', label: 'Where each area ends', line: true }],
      pickable: false,
    });
    const french = keyPlates(sources({ borders: 'julich', lang: 'fr' }))[0]!;
    expect([french.title, french.rows[0]!.label]).toEqual([
      'Limites de Julich-Brain',
      'Là où chaque aire s’arrête',
    ]);
    expect(keyPlates(sources({ borders: null }))).toEqual([]);
    expect(keyPlates(sources({ borders: 'hcp-mmp', status: 'loading' }))).toEqual([]);
  });

  test('direction follows the streamlines, after the others, with its three fixed rows', () => {
    const plates = keyPlates(sources({ surfaceColor: 'network', directionShown: true }));
    expect(names(plates)).toEqual(['network', 'direction']);
    expect(plates[1]!.rows.map((row) => row.label)).toEqual([
      'Left–right (red)',
      'Anterior–posterior (green)',
      'Superior–inferior (blue)',
    ]);
  });

  test('no plate while the anatomy is not ready, and none for a colour that has no key', () => {
    for (const status of ['loading', 'error', 'context-lost'] as const) {
      expect(
        keyPlates(sources({ status, surfaceColor: 'network', legend, directionShown: true })),
      ).toEqual([]);
    }
    expect(keyPlates(sources({ status: 'switching', surfaceColor: 'network' }))).toHaveLength(1);
    expect(keyPlates(sources({ surfaceColor: 'atlas' }))).toEqual([]);
    expect(keyPlates(sources({ surfaceColor: 'network', networks: null }))).toEqual([]);
  });
});

describe('defaultOpen', () => {
  const room = (extra: Partial<StageRoom> = {}): StageRoom => ({
    width: 1200,
    height: 800,
    gutter: 20,
    dockHeight: 40,
    ...extra,
  });
  const plate = (count: number, extra = {}) => ({
    name: 'paint' as const,
    map: 'function',
    pickable: false,
    count,
    ...extra,
  });
  const desktop = { phone: false, coarse: false };

  test('a key of eight rows or fewer is open however crowded the stage is', () => {
    expect(defaultOpen(plate(8), desktop, room({ width: 500, height: 200 }))).toBe(true);
  });

  test('a longer key is open on a wide, tall stage and folded on a narrow one', () => {
    expect(defaultOpen(plate(9), desktop, room())).toBe(true);
    expect(defaultOpen(plate(9), desktop, room({ width: 899 }))).toBe(false);
    expect(defaultOpen(plate(9), desktop, room({ width: 920 }))).toBe(true);
  });

  test('a longer key is folded where its rows would not fit above the dock', () => {
    // 42 + 9 rows of 24 px = 258 px against 300 - 60 - 40 = 200 px.
    expect(defaultOpen(plate(9), desktop, room({ height: 300 }))).toBe(false);
    expect(defaultOpen(plate(9), desktop, room({ height: 358 }))).toBe(true);
  });

  test('before the stage has a size nothing folds', () => {
    expect(defaultOpen(plate(30), { phone: true, coarse: true }, null)).toBe(true);
  });

  test('on a phone the legend leaves 240 px above the dock when the room allows', () => {
    const phone = { phone: true, coarse: false };
    // Four entries take 90 px. A 430 px stage has 330 px above the dock and gutters.
    expect(defaultOpen(plate(4), phone, room({ width: 390, height: 430 }))).toBe(true);
    expect(defaultOpen(plate(4), phone, room({ width: 390, height: 429 }))).toBe(false);
    expect(defaultOpen(plate(4), phone, room({ width: 390, height: 500 }))).toBe(true);
    expect(defaultOpen(plate(10), phone, room({ width: 390, height: 320 }))).toBe(false);
  });

  test('touch toggles are 44 px rows, a deficit runs one column and the direction key never two', () => {
    const phone = { phone: true, coarse: true };
    const wide = room({ width: 390, height: 500 });
    // 500 - 60 - 40 - 240 = 160 px for keys. Eight toggle rows in two columns take 218 px.
    expect(defaultOpen(plate(8, { pickable: true }), phone, wide)).toBe(false);
    // The same rows as plain 24 px rows: 42 + 4 * 24 = 138 px.
    expect(defaultOpen(plate(8), phone, wide)).toBe(true);
    // Six plain rows in two columns: 114 px. In one column, as a deficit's: 186 px.
    expect(defaultOpen(plate(6, { map: 'deficit' }), phone, wide)).toBe(false);
    expect(defaultOpen(plate(6), phone, wide)).toBe(true);
    expect(defaultOpen(plate(6, { name: 'direction', map: 'direction' }), phone, wide)).toBe(false);
  });

  test('a key is weighed under the keys stacked above it', () => {
    const phone = { phone: true, coarse: false };
    const direction = plate(3, { name: 'direction', map: 'direction' });
    // Room for keys (500 - 60 - 40 - 240) = 160 px; the direction key takes 114 px,
    // and 164 px under a key folded to its 42 px title and the 8 px gap.
    expect(defaultOpen(direction, phone, room({ width: 390, height: 500 }))).toBe(true);
    expect(defaultOpen(direction, phone, room({ width: 390, height: 500 }), 50)).toBe(false);
    // A long key's 258 px fit the 300 px above the dock alone, not under 50 px of keys.
    expect(defaultOpen(plate(9), desktop, room({ height: 400 }))).toBe(true);
    expect(defaultOpen(plate(9), desktop, room({ height: 400 }), 50)).toBe(false);
  });
});

describe('keyHeight', () => {
  test('an open key is its title and its rows, a folded one its title alone', () => {
    const phone = { phone: true, coarse: false };
    const lobes = { name: 'network' as const, map: 'lobe', pickable: false, count: 9 };
    // A phone runs two rows to a line: 42 + 5 rows of 24.
    expect(keyHeight(lobes, phone, true)).toBe(162);
    expect(keyHeight(lobes, { phone: false, coarse: false }, true)).toBe(42 + 9 * 24);
    expect(keyHeight(lobes, phone, false)).toBe(42);
    // Network names run one to a line, whole.
    expect(keyHeight({ ...lobes, map: 'network', count: 7 }, phone, true)).toBe(42 + 7 * 24);
  });
});

describe('NVLT-32 the height of a map’s key', () => {
  const map = (scales: number, note = '') => ({
    name: 'map' as const,
    map: 'user-map',
    pickable: false,
    count: scales,
    note,
  });
  const phone = { phone: true, coarse: true };
  const desktop = { phone: false, coarse: false };

  const upright = (plate: ReturnType<typeof map>, width = 390) =>
    keyHeight(plate, phone, true, width);

  test('a scale is 38 px, and a phone sets two on a line where both fit', () => {
    expect(keyHeight(map(2), desktop, true)).toBe(42 + 2 * 38);
    expect(upright(map(2))).toBe(42 + 38);
    expect(upright(map(1))).toBe(42 + 38);
    expect(upright(map(2), 360)).toBe(42 + 38);
    expect(upright(map(2), 320)).toBe(42 + 2 * 38);
    expect(keyHeight(map(2, 'A note.'), phone, false, 390)).toBe(42);
  });

  test('the note takes the lines its width gives it, 18 px each over 8 px', () => {
    // 57 characters: 359 px of text, on lines of 190 px beside the orientation marks, or of 120 px.
    const note = 'NeuroVault’s display range, not a significance threshold.';
    expect(upright(map(2, note))).toBe(42 + 38 + 2 * 18 + 8);
    expect(upright(map(2, note), 320)).toBe(42 + 2 * 38 + 3 * 18 + 8);
  });
});

describe('fitsBesideDock', () => {
  // 390 - 2 x 16 gutters - 206 dock - 8 gap - 40 edges leaves a title 104 px; 54 - 10 leaves two 18 px lines.
  const dock = { width: 206, height: 54 };
  const edges = { width: 40, height: 10 };
  const fits = (words: number[], width = 390, tall = dock) =>
    fitsBesideDock({ words, space: 4, line: 18, edges }, width, tall, 16);

  test('a title fits on one line or two, broken between words', () => {
    expect(fits([50, 50])).toBe(true);
    expect(fits([60, 60])).toBe(true);
    expect(fits([104, 104])).toBe(true);
  });

  test('a third line or a word wider than the room does not fit', () => {
    expect(fits([60, 60, 60])).toBe(false);
    expect(fits([105])).toBe(false);
    expect(fits([104], 389)).toBe(false);
  });

  test('nothing fits beside a dock that is not measured, or one the section bar has widened', () => {
    expect(fits([10], 390, { width: 206, height: 0 })).toBe(false);
    expect(fits([10], 390, { width: 358, height: 54 })).toBe(false);
  });
});

describe('keyBand', () => {
  const visible = { width: 1000, height: 600 };

  test('keys that have no size, or a stage that has none, take nothing', () => {
    expect(keyBand({ width: 0, height: 0 }, visible, 20)).toEqual({ top: 0, right: 0 });
    expect(keyBand({ width: 200, height: 100 }, null, 20)).toEqual({ top: 0, right: 0 });
    expect(keyBand({ width: 200, height: 100 }, { width: 0, height: 0 }, 20)).toEqual({
      top: 0,
      right: 0,
    });
  });

  test('a stage too narrow for a column gives the keys a strip along the top', () => {
    // Strip: min(390, 500 - 120) = 380. Column: min(390 - 370, 500) = 20.
    expect(keyBand({ width: 350, height: 100 }, { width: 390, height: 500 }, 20)).toEqual({
      top: 120,
      right: 0,
    });
  });

  test('keys taller than the stage is wide get a column on the right', () => {
    // Strip: min(1000, 600 - 520) = 80. Column: min(1000 - 120, 600) = 600.
    expect(keyBand({ width: 100, height: 500 }, visible, 20)).toEqual({ top: 0, right: 120 });
  });

  test('a tie in the larger square goes to the strip', () => {
    const square = { width: 600, height: 600 };
    // Strip: min(600, 600 - 100) = 500. Column: min(600 - 100, 600) = 500.
    expect(keyBand({ width: 80, height: 80 }, square, 20)).toEqual({ top: 100, right: 0 });
    // One pixel taller: the strip leaves 499, the column 500.
    expect(keyBand({ width: 80, height: 81 }, square, 20)).toEqual({ top: 0, right: 100 });
  });

  test('a stage wider than tall is weighed above its dock, and an upright one whole', () => {
    // A folded Yeo 7 key on a 480 × 270 window, its dock and gutter 54 + 8 px.
    // Strip: min(284, 270 - 62 - 62) = 146. Column: min(284 - 140, 208) = 144.
    const window = { width: 284, height: 270 };
    expect(keyBand({ width: 132, height: 54 }, window, 8, 62)).toEqual({ top: 62, right: 0 });
    // Three pixels narrower, the key leaves the column more. Over the whole height the strip won.
    expect(keyBand({ width: 129, height: 54 }, window, 8, 62)).toEqual({ top: 0, right: 137 });
    expect(keyBand({ width: 129, height: 54 }, window, 8)).toEqual({ top: 62, right: 0 });
    // Upright, 390 × 400: strip 338 against column 290, though above a dock it would be 276 to 290.
    const phone = { width: 390, height: 400 };
    expect(keyBand({ width: 92, height: 54 }, phone, 8, 62)).toEqual({ top: 62, right: 0 });
  });

  test('the band is whole pixels', () => {
    const phone = { width: 390, height: 500 };
    expect(keyBand({ width: 350.4, height: 100.6 }, phone, 20)).toEqual({ top: 121, right: 0 });
    expect(keyBand({ width: 100.4, height: 500.6 }, visible, 20)).toEqual({ top: 0, right: 120 });
  });
});

describe('the reader’s highlights', () => {
  const highlights: Legend = {
    map: 'highlight',
    title: 'Your highlights',
    note: 'A note.',
    pickable: false,
    rows: [
      { id: 'a', color: [57, 135, 229], label: 'Precentral gyrus, left', pressed: false },
      { id: 'b', color: [98, 80, 214], label: 'Cuneus, right', pressed: false, absent: true },
    ],
  };

  test('STAGE-72 a phone keys a highlighted region to a line, its whole name with its side', () => {
    const phone = { phone: true, coarse: false };
    const sized = { name: 'paint' as const, map: 'highlight', pickable: false, count: 4 };
    expect(keyHeight(sized, phone, true)).toBe(42 + 4 * 24);
    expect(keyHeight({ ...sized, map: 'function' }, phone, true)).toBe(42 + 2 * 24);
  });

  test('SNAP-22 the image’s caption takes the key’s title, says they are the reader’s marks and names the regions drawn', () => {
    const plates = keyPlates(sources({ surfaceColor: 'lobe', legend: highlights }));
    expect(highlightCaption(plates, 'en')).toEqual({
      title: 'Your highlights',
      details: ['the reader’s own marks, not data', 'Precentral gyrus, left'],
    });
    expect(highlightCaption(plates, 'fr')!.details[0]).toBe(
      'marques personnelles, pas des données',
    );
    expect(highlightCaption(keyPlates(sources({ legend })), 'en')).toBeNull();
  });
});
