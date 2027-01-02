// A published coordinate's report: shares are of the sphere, what no region covers is its own share,
// only a deep structure at the landing point is named, and nothing functional or clinical is attached.
import { afterEach, expect, test, vi } from 'vitest';
import { loadTractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { withoutBuild } from '../../lib/core/csv-test-support.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { flushSync } from 'svelte';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import type { EngineLesion, LesionMeasurement } from '../../lib/engine/api.ts';
import { createCortexHold } from '../../lib/state/cortex-hold.svelte.ts';
import { createLesionStore } from '../../lib/state/lesion.svelte.ts';
import type { CoordinateSpaces, JulichProbabilities, Language } from '../../lib/types/index.ts';
import '../../styles/index.css';
import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
import CoordinateReport from './CoordinateReport.svelte';

const spaces = {
  label: 'Published coordinates',
  radius_mm: 5,
  spaces: [
    {
      id: 'mni152nlin2009casym',
      label: 'MNI152NLin2009cAsym',
      description: '',
      citation: 'Fonov et al. 2009',
      doi: 'https://doi.org/10.1016/x',
      license: 'MNI template licence',
      copyright: 'Copyright (C) 1993–2004 Louis Collins',
      field: {} as never,
      registration: { cortex_dice: 0.81, round_trip_mm: { median: 0.2, p95: 0.6 } },
    },
  ],
  unstated: {
    reads_as: 'mni152nlin2009casym',
    alternatives: [
      {
        id: 'mni152nlin6asym',
        label: 'MNI152NLin6Asym',
        description: 'FSL',
        against: {
          mni152nlin2009casym: {
            cortex_offset_mm: { median: 1.56, p95: 3.2, max: 7 },
            subcortical_offset_mm: {},
            sphere_overlap: {},
          },
        },
      },
    ],
  },
  method: 'SynthMorph',
} satisfies CoordinateSpaces;

const measured = (centre: LesionMeasurement['centre']): LesionMeasurement => ({
  volume: 100,
  tissue: { cortex: 40, white: 30, deep: 20, fluid: 5, outside: 5 },
  regions: new Map([
    ['destrieux:left:34', { inside: 40, whole: 1000 }],
    ['schaefer:left:1', { inside: 30, whole: 500 }],
    ['schaefer:left:2', { inside: 10, whole: 400 }],
    ['aseg:left:10', { inside: 20, whole: 800 }],
    ['aseg:left:4', { inside: 5, whole: 600 }],
    ['arterial:left:mca', { inside: 70, whole: 90_000 }],
  ]),
  sizes: new Map(),
  centre,
  tissueOf: new Map([
    ['destrieux:left:34', 'cortex'],
    ['aseg:left:10', 'deep'],
    ['aseg:left:4', 'fluid'],
  ]),
});

let stop = () => {};
afterEach(() => {
  stop();
  cleanup();
  vi.restoreAllMocks();
});

async function mount(
  lang: Language,
  space: string,
  centre: LesionMeasurement['centre'] = { tissue: 'cortex', region: 'destrieux:left:34' },
  edit: (regions: Map<string, { inside: number; whole: number }>) => void = () => {},
  atlases = [
    { id: 'destrieux', name: 'Destrieux' },
    { id: 'schaefer', name: 'Schaefer' },
  ],
  published: CoordinateSpaces = spaces,
  anatomy = 'cdmd',
  julich: JulichProbabilities | null = null,
  map?: string,
) {
  let settle!: (value: LesionMeasurement) => void;
  // On the template, one bundle passes near, so its Tracts section counts it.
  const counts = anatomy === 'mni152';
  const lesion = {
    show() {},
    setPlacing() {},
    measure: () => new Promise((resolve) => (settle = resolve)),
    tractBundles: () => (counts ? ['cst-right'] : []),
    showTract: () => new Promise(() => {}),
    clearTract() {},
    measureTracts: () =>
      counts
        ? Promise.resolve([{ id: 'cst-right', crossing: 5, total: 100 }])
        : new Promise(() => {}),
  } as unknown as EngineLesion;
  let store!: ReturnType<typeof createLesionStore>;
  stop = $effect.root(() => {
    store = createLesionStore({
      lesion,
      cortex: { hold: createCortexHold({ opacity: 1, setOpacity() {} }), seeThrough: 0.3 },
      associations: [],
      structures: new Map(),
      domains: { groups: [], domains: [], regions: {} } as never,
      deficitGroup: () => 'none',
    });
  });
  flushSync();
  store.placeCoordinate(
    { entered: [-42, 22, 6], space, ...(map !== undefined && { map }) },
    [-40.04, 20, 7],
    5,
  );
  const measurement = measured(centre);
  edit(measurement.regions as Map<string, { inside: number; whole: number }>);
  settle(measurement);
  await expect.poll(() => store.measured?.status).toBe('ready');
  if (counts) {
    store.countTracts();
    await expect.poll(() => store.counted.status).toBe('ready');
  }
  const name = (id: string) => id;
  render(CoordinateReport, {
    lesion: store,
    lang,
    spaces: published,
    anatomy,
    atlases,
    networks: { id: 'yeo7', atlas: 'schaefer' },
    territories: 'arterial',
    julich: julich && { record: julich, manifestUrl: '/models/cdmd/manifest.json' },
    label: name,
    bundleName: name,
    networksOf: () => [{ network: 'Default', fraction: 1 }],
  });
}

const text = () => document.querySelector('.coordinate-report')!.textContent!;
const rowOf = (name: string) =>
  [...document.querySelectorAll('.network-row')].find((row) =>
    row.querySelector('.network-row-name')!.textContent!.trim().startsWith(name),
  )!;

test('the caveat comes before any share, and each share is of the sphere, with the rest its own', async () => {
  await mount('en', 'mni152nlin2009casym');
  const caveat = [...document.querySelectorAll('p')].find((p) =>
    p.textContent!.startsWith('A template location registered onto this brain'),
  )!;
  const within = [...document.querySelectorAll('h3')].find(
    (h) => h.textContent === 'Share of the sphere within 5\u202fmm',
  )!;
  expect(caveat.textContent!.trim()).toMatch(/No one region is the coordinate’s label\.$/);
  expect(caveat.compareDocumentPosition(within) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(text()).toContain('−42, 22, 6\u202fmm in MNI152NLin2009cAsym');
  expect(text()).toContain('Lands at −40.0, +20.0, +7.0\u202fmm surface\u00a0RAS');
  // 40 of the sphere's 100 mm³, not 40 of the region's 1,000.
  expect(rowOf('destrieux:left:34').textContent).toContain('40%');
  expect(rowOf('In none of these regions').textContent).toContain('60%');
  expect(rowOf('Default mode').textContent).toContain('40%');
  // The thalamus is listed and the ventricle is in the rest.
  expect(rowOf('aseg:left:10').textContent).toContain('20%');
  expect(rowOf('aseg:left:4')).toBeUndefined();
  expect(rowOf('arterial:left:mca').textContent).toContain('70%');
  expect(text()).toContain('Tracts passing within 5\u202fmm');
  expect(text()).not.toMatch(/What it reaches|Functions|Deficits|finding/);
  expect(text()).not.toContain('Template not stated');
});

test('on the MNI template a landing in its own space or SPM12 is a location on an average brain', async () => {
  const { field: _field, registration: _registration, ...record } = spaces.spaces[0];
  const native: CoordinateSpaces = {
    ...spaces,
    spaces: [
      {
        ...record,
        native: {
          scale: 0.9,
          template_to_surface_ras_mm: [
            [0.9, 0, 0, -0.45],
            [0, 0.9, 0, 15.75],
            [0, 0, 0.9, -16.65],
            [0, 0, 0, 1],
          ],
          bounds_ras_mm: [
            [-71, -87, -91],
            [70, 89, 66],
          ],
        },
      },
      { ...spaces.spaces[0], id: 'spm12', label: 'SPM12 (TPM)' },
    ],
    unstated: {
      reads_as: 'mni152nlin2009casym',
      alternatives: [
        {
          id: 'spm12',
          label: 'SPM12 (TPM)',
          description: 'IXI549',
          against: {
            mni152nlin2009casym: {
              cortex_offset_mm: { median: 2.5307, p95: 4.5437, max: 7.1737 },
              subcortical_offset_mm: {},
              sphere_overlap: {},
            },
          },
        },
      ],
    },
  };
  await loadTemplateCopy('mni152');
  await mount('en', 'unstated', undefined, undefined, undefined, native);
  expect(text()).toContain('A location on an average brain: not anyone’s own peak');
  expect(text()).not.toContain('A template location registered onto this brain');
  expect(text()).toContain('Template not stated: read as MNI152NLin2009cAsym.');
  // An offset is in the template's own millimetres, unlike the sphere's radius.
  expect(text()).toContain('In another template, up to a median 2.5\u202fMNI mm away');
  expect(text()).toContain(
    'SPM12 (TPM) lands a median 2.5\u202fMNI mm (95%: 4.5\u202fMNI mm) away on this brain',
  );
  // The landing, (−40, +20, +7) mm surface\u00a0RAS to a millimetre, in the template's own millimetres.
  expect(text()).toContain('Lands at −44.0, +4.7, +26.3\u202fmm in MNI152NLin2009cAsym');
  expect(text()).not.toContain('surface RAS');
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:coordinate';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV')!.click();
  expect(withoutBuild(await files[0]!.text()).split('\r\n')).toEqual(
    expect.arrayContaining([
      'landing_mni152nlin2009casym_mm,,,,"-44, 4.7, 26.3"',
      'landing_surface_ras_mm,,,,"-40, 20, 7"',
      // 0.9 and its cube: the sphere is measured on the drawn brain.
      "size_note,,,,Radius and volume at the drawn size: 0.90 and 0.73 of the template's own",
    ]),
  );
  cleanup();
  stop();
  await mount('en', 'spm12', undefined, undefined, undefined, native);
  expect(text()).toContain('SPM12 (TPM)');
  expect(text()).toContain('A location on an average brain: not anyone’s own peak');
  expect(text()).not.toContain('A template location registered onto this brain');
});

test('LESION-1 · on the MNI template the tract note credits the HCP1065 atlas', async () => {
  await Promise.all([loadTractCatalog('mni152'), loadTemplateCopy('mni152')]);
  await mount('en', 'mni152nlin2009casym', undefined, undefined, undefined, spaces, 'mni152');
  expect(text()).toContain(
    'come from the HCP1065 population atlas. A nearby streamline does not establish',
  );
  expect(text()).not.toContain('this brain’s diffusion scan');
});

test('a section whose atlas the sphere does not reach is left out', async () => {
  await mount('en', 'mni152nlin2009casym');
  expect(text()).toContain('Deep grey, brainstem, cerebellum');
  cleanup();
  stop();
  await mount('en', 'mni152nlin2009casym', undefined, (regions) => regions.delete('aseg:left:10'));
  expect(text()).not.toContain('Deep grey, brainstem, cerebellum');
  expect(text()).toContain('Arterial territories');
});

test('the report of a peak in the reader’s map is titled by that map', async () => {
  const title = () => document.querySelector('.coordinate-report h2')!.textContent!.trim();
  await mount('en', 'unstated');
  expect(title()).toBe('Published coordinate');
  cleanup();
  stop();
  await mount(
    'en',
    'unstated',
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    null,
    'zstat1',
  );
  expect(title()).toBe('Peak in zstat1');
});

test('a cortical landing point names only its tissue; a deep one names its structure', async () => {
  await mount('en', 'mni152nlin2009casym');
  expect(text()).toContain('At that point: Cortex');
  expect(text()).not.toContain('At that point: Cortex · ');
  cleanup();
  stop();
  await mount('en', 'mni152nlin2009casym', { tissue: 'deep', region: 'aseg:left:10' });
  expect(text()).toContain('At that point: Deep grey · aseg:left:10');
  cleanup();
  stop();
  await mount('fr', 'mni152nlin2009casym');
  expect(text()).toContain('À ce point\u202f: Cortex');
});

test('a coordinate in no stated template reads as reads_as, beside each alternative’s measured offset', async () => {
  await mount('en', 'unstated');
  expect(text()).toContain('−42, 22, 6\u202fmm in MNI, template not stated');
  expect(text()).toContain('Template not stated: read as MNI152NLin2009cAsym.');
  expect(text()).toContain(
    'MNI152NLin6Asym lands a median 1.6\u202fmm (95%: 3.2\u202fmm) away on this brain',
  );
  // Folded, but its size is said before the shares.
  const away = page.getByText('In another template, up to a median 1.6\u202fmm away');
  await expect.element(away).toBeVisible();
  expect(document.querySelector('.coordinate-alternatives')!.checkVisibility()).toBe(false);
  await away.click();
  // Each alternative's description is printed under it, never a hover-only native title.
  const alternative = document.querySelector<HTMLElement>('.coordinate-alternatives li')!;
  expect(alternative.hasAttribute('title')).toBe(false);
  const description = alternative.querySelector<HTMLElement>('.alternative-description')!;
  expect(description.textContent).toBe('FSL');
  await expect.poll(() => description.checkVisibility()).toBe(true);
  expect(description.hasAttribute('lang')).toBe(false);
  cleanup();
  stop();
  await mount('fr', 'unstated');
  expect(document.querySelector('.alternative-description')!.getAttribute('lang')).toBe('en');
});

test('the CSV leads with how it was placed, then every atlas’s shares of the sphere', async () => {
  await mount('en', 'unstated');
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:coordinate';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV')!.click();
  const csv = withoutBuild(await files[0]!.text());
  const lines = csv.split('\r\n');
  expect(lines[0]).toBe('item,atlas,region_id,region,value');
  expect(lines).toEqual(
    expect.arrayContaining([
      'entered_mni_mm,,,,"-42, 22, 6"',
      'space,,,,unstated',
      'read_as,,,,mni152nlin2009casym',
      'landing_surface_ras_mm,,,,"-40, 20, 7"',
      'radius_mm,,,,5',
      'template_doi,,,,https://doi.org/10.1016/x',
      'registration.round_trip_mm.p95,,,,0.6',
      'unstated.mni152nlin6asym.cortex_offset_mm.median,,,,1.56',
      'anatomy,,,,cdmd',
      'share_of_sphere,destrieux,destrieux:left:34,destrieux:left:34,0.4',
      'share_of_sphere,destrieux,,(in none of these regions),0.6',
      'share_of_sphere,yeo7,Default,Default mode,0.4',
      'share_of_sphere,aseg,aseg:left:10,aseg:left:10,0.2',
      'share_of_sphere,arterial,arterial:left:mca,arterial:left:mca,0.7',
    ]),
  );
  expect(lines.some((line) => line.startsWith('size_note'))).toBe(false);
  const firstShare = lines.findIndex((line) => line.startsWith('share_of_sphere'));
  expect(lines.slice(0, firstShare).every((line) => !line.startsWith('share_of_sphere'))).toBe(
    true,
  );
  expect(lines.slice(firstShare, -1).every((line) => line.startsWith('share_of_sphere'))).toBe(
    true,
  );
});

test('in French, the caveat and the offsets are said in French', async () => {
  await mount('fr', 'unstated');
  expect(text()).toContain(
    'Une position du gabarit recalée sur ce cerveau\u202f: ni le pic propre à cette personne, ni ce que fait ce cerveau ici.',
  );
  expect(text()).toMatch(/MNI152NLin6Asym se place à une médiane de 1,6\s?mm/);
});

test('the landing point is copied as shown, in the reader’s notation', async () => {
  const region = document.body.appendChild(document.createElement('div'));
  const detach = attachAnnouncer(region);
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  try {
    await mount('fr', 'mni152nlin2009casym');
    const landed = '\u221240,0\u202f; +20,0\u202f; +7,0\u202fmm, RAS\u00a0de\u00a0surface';
    expect(text()).toContain(`Placée en ${landed}`);
    await page.getByRole('button', { name: `${landed}, Copier`, exact: true }).click();
    expect(write).toHaveBeenCalledExactlyOnceWith(landed);
    await expect.poll(() => region.textContent).toBe('Copié');
  } finally {
    detach();
    region.remove();
  }
});

const summaries = () =>
  [...document.querySelectorAll('.coordinate-report details.section > summary')].map((summary) =>
    summary.textContent!.replace(/\s+/g, ' ').trim(),
  );

test('closed, each atlas gives its largest region with its share, under the share in none', async () => {
  await mount('en', 'mni152nlin2009casym');
  expect(summaries()).toEqual([
    'Destrieux, destrieux:left:34 · left 40%',
    'Schaefer, schaefer:left:1 · left 30%',
    'Deep grey, brainstem, cerebellum, aseg:left:10 · left 20%',
    'Yeo 7 networks, Default mode 40%',
    'Arterial territories, arterial:left:mca · left 70%',
    'Tracts passing within 5 mm',
  ]);
  expect(text()).toContain('60% of the sphere is in no cortical region.');
  const [destrieux, schaefer] = document.querySelectorAll<HTMLDetailsElement>('details.section');
  await userEvent.click(schaefer!.querySelector('summary')!);
  expect([destrieux!.open, schaefer!.open]).toEqual([false, true]);
  cleanup();
  stop();
  // An atlas the sphere reaches no region of says so.
  await mount('en', 'mni152nlin2009casym', undefined, (regions) => {
    regions.delete('schaefer:left:1');
    regions.delete('schaefer:left:2');
  });
  expect(summaries()[1]).toBe('Schaefer, In none of these regions');
  expect(text()).toContain('60% to 100% of the sphere is in no cortical region.');
  cleanup();
  stop();
  // Deep in the brain, no atlas has a row.
  await mount('en', 'mni152nlin2009casym', undefined, (regions) => {
    for (const id of regions.keys()) if (/destrieux|schaefer/.test(id)) regions.delete(id);
  });
  expect(summaries()[0]).toBe('Deep grey, brainstem, cerebellum, aseg:left:10 · left 20%');
  expect(text()).toContain('100% of the sphere is in no cortical region.');
  expect(text()).not.toContain('largest region');
});

test('in a 280 px panel each atlas row stays inside the panel', async () => {
  await mount('en', 'mni152nlin2009casym', undefined, undefined, [
    { id: 'destrieux', name: 'Destrieux' },
    { id: 'hcp-mmp', name: 'HCP-MMP' },
    { id: 'julich', name: 'Julich-Brain' },
    { id: 'schaefer', name: 'Schaefer' },
  ]);
  const report = document.querySelector<HTMLElement>('.coordinate-report')!;
  report.style.width = '280px';
  expect(report.scrollWidth).toBeLessThanOrEqual(report.clientWidth);
});

/** The published record, so the report reads the real shared table and field the test server serves. */
async function published(): Promise<JulichProbabilities> {
  const response = await fetch('/models/cdmd/manifest.json');
  return ((await response.json()) as { julich_probabilities: JulichProbabilities })
    .julich_probabilities;
}
const withSpm12: CoordinateSpaces = {
  ...spaces,
  spaces: [...spaces.spaces, { ...spaces.spaces[0], id: 'spm12', label: 'SPM12 (TPM)' }],
};
const listed = () => document.querySelectorAll('.coordinate-report .network-row').length;

test('a coordinate’s Julich-Brain probabilities follow the sphere’s shares, most probable first', async () => {
  const record = await published();
  await mount('en', 'unstated', undefined, undefined, undefined, spaces, 'cdmd', record);
  await expect.poll(() => text()).toContain('Julich-Brain 3.1 (Amunts et al. 2020)');
  const headings = [...document.querySelectorAll('h3')].map((h) => h.textContent);
  expect(headings.indexOf('At the coordinate itself')).toBeGreaterThan(
    headings.indexOf('Share of the sphere within 5\u202fmm'),
  );
  // The atlases first, then the probabilities, then what else the sphere reaches.
  expect(headings.indexOf('Also within 5\u202fmm')).toBeGreaterThan(
    headings.indexOf('At the coordinate itself'),
  );
  // −42, 22, 6 in MNI152NLin2009cAsym (julich-probabilities-reference.json): Op8 138/255, Op9 58/255.
  const op8 = rowOf('Area Op8 (Frontal Operculum)');
  const op9 = rowOf('Area Op9 (Frontal Operculum)');
  expect(op8.textContent).toMatch(/left\s*54%/);
  expect(op9.textContent).toMatch(/left\s*23%/);
  expect(op8.compareDocumentPosition(op9) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  cleanup();
  stop();
  await mount('fr', 'mni152nlin2009casym', undefined, undefined, undefined, spaces, 'cdmd', record);
  await expect.poll(() => text()).toContain('Probabilités Julich-Brain');
  expect(rowOf('Aire Op8 (Frontal Operculum)').textContent).toMatch(/gauche\s*54\s?%/);
});

test('a coordinate given in SPM12 is not read in the template Julich-Brain’s maps are in', async () => {
  const record = await published();
  const fetched = vi.spyOn(globalThis, 'fetch');
  await mount('en', 'spm12', undefined, undefined, undefined, withSpm12, 'cdmd', record);
  expect(text()).toContain(
    'Julich-Brain’s maps are in MNI152NLin2009cAsym; a coordinate given in SPM12 (TPM) has none here.',
  );
  expect(fetched.mock.calls.some(([url]) => String(url).includes('julich-probabilities'))).toBe(
    false,
  );
});

test('the CSV adds each listed probability and the maps it was read from', async () => {
  const record = await published();
  await mount('en', 'mni152nlin2009casym', undefined, undefined, undefined, spaces, 'cdmd', record);
  await expect.poll(() => text()).toContain('Area Op8 (Frontal Operculum)');
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:coordinate';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent!.trim() === 'Download CSV')!
    .click();
  const lines = withoutBuild(await files[0]!.text()).split('\r\n');
  expect(lines).toEqual(
    expect.arrayContaining([
      'julich_version,,,,3.1',
      'julich_display_floor,,,,0.1',
      `probability_at_coordinate,julich-brain,,"Area Op8 (Frontal Operculum), left",${138 / 255}`,
      `probability_at_coordinate,julich-brain,,"Area Op9 (Frontal Operculum), left",${58 / 255}`,
    ]),
  );
  const first = lines.findIndex((line) => line.startsWith('probability_at_coordinate'));
  expect(lines.slice(first, -1).every((line) => line.startsWith('probability_at_coordinate'))).toBe(
    true,
  );
});

test('a failed read of the maps says so, and Retry reads them again', async () => {
  // Its own address, so no other test's read of the table stands in for this one.
  const record = { ...(await published()) };
  record.table_file += '?retry';
  const fetch = globalThis.fetch.bind(globalThis);
  let refused = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (String(input).includes('julich-probabilities.json?retry') && !refused++) {
      return Promise.reject(new TypeError('offline'));
    }
    return fetch(input, init);
  });
  await mount('en', 'mni152nlin2009casym', undefined, undefined, undefined, spaces, 'cdmd', record);
  await expect.poll(() => text()).toContain('Julich-Brain’s probabilities could not be read.');
  const rows = listed();
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect.poll(() => text()).toContain('Area Op8 (Frontal Operculum)');
  expect(listed()).toBe(rows + 2);
});

test('on the reader’s scan the report is of a point in the scan’s own space, in its words and its CSV', async () => {
  const { field: _field, registration: _registration, ...record } = spaces.spaces[0];
  const own: CoordinateSpaces = {
    ...spaces,
    spaces: [
      {
        ...record,
        id: 'scanner',
        label: 'This scan’s space',
        native: {
          scale: 1,
          template_to_surface_ras_mm: [
            [1, 0, 0, -3],
            [0, 1, 0, 4],
            [0, 0, 1, -5],
            [0, 0, 0, 1],
          ],
          bounds_ras_mm: [
            [-80, -110, -70],
            [80, 80, 90],
          ],
          scanner: true,
        },
      },
    ],
    unstated: { reads_as: 'scanner', alternatives: [] },
  };
  await loadTemplateCopy(SCAN_ANATOMY);
  await mount('en', 'unstated', undefined, undefined, undefined, own, SCAN_ANATOMY);
  expect(document.querySelector('.region-name')!.textContent).toBe('Coordinate');
  expect(text()).toContain('−42, 22, 6\u202fmm in this scan’s space');
  expect(text()).toContain('A point of this scan’s own space, placed with no registration.');
  expect(text()).not.toContain('A template location registered onto this brain');
  expect(text()).not.toContain('Template not stated');
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:coordinate';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV')!.click();
  const lines = withoutBuild(await files[0]!.text()).split('\r\n');
  expect(lines).toEqual(
    expect.arrayContaining([
      'entered_scanner_mm,,,,"-42, 22, 6"',
      'space,,,,scanner',
      'space_label,,,,This scan’s space',
      'native.scanner,,,,true',
    ]),
  );
  expect(lines.some((line) => line.startsWith('read_as') || line.startsWith('entered_mni'))).toBe(
    false,
  );
});

test('on a FreeSurfer folder a coordinate in MNI is placed by the folder’s own registration, in its words and its CSV', async () => {
  const { field: _field, registration: _registration, ...record } = spaces.spaces[0];
  const folder: CoordinateSpaces = {
    ...spaces,
    spaces: [
      {
        ...record,
        id: 'scanner',
        label: 'This scan’s space',
        native: {
          scale: 1,
          template_to_surface_ras_mm: [
            [1, 0, 0, -3],
            [0, 1, 0, 4],
            [0, 0, 1, -5],
            [0, 0, 0, 1],
          ],
          bounds_ras_mm: [
            [-80, -110, -70],
            [80, 80, 90],
          ],
          scanner: true,
        },
      },
      {
        ...spaces.spaces[0],
        registration: { hemisphere_agreement: 0.9995, jacobian_min: 0.037 },
      },
    ],
    unstated: { reads_as: 'scanner', alternatives: [] },
  };
  await loadTemplateCopy(SCAN_ANATOMY);
  await mount('en', 'mni152nlin2009casym', undefined, undefined, undefined, folder, SCAN_ANATOMY);
  expect(text()).toContain('−42, 22, 6 mm in MNI152NLin2009cAsym');
  expect(text()).toContain(
    'A template location placed on this brain by the folder’s own SynthMorph registration, which Planum reads and does not run',
  );
  expect(text()).not.toContain('placed with no registration');
  const files: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:coordinate';
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV')!.click();
  const lines = withoutBuild(await files[0]!.text()).split('\r\n');
  expect(lines).toEqual(
    expect.arrayContaining([
      'entered_mni_mm,,,,"-42, 22, 6"',
      'space,,,,mni152nlin2009casym',
      'registration.hemisphere_agreement,,,,0.9995',
      'registration.jacobian_min,,,,0.037',
    ]),
  );
  expect(lines.some((line) => line.startsWith('entered_scanner'))).toBe(false);
});

test('the CSV is named by its template, so one coordinate read in two templates gives two files', async () => {
  const names: string[] = [];
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:coordinate');
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  for (const space of ['mni152nlin2009casym', 'unstated']) {
    await mount('en', space);
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV')!.click();
    cleanup();
    stop();
  }
  expect(names).toEqual([
    'planum-coordinate-cdmd-mni152nlin2009casym--42_22_6.csv',
    'planum-coordinate-cdmd-unstated--42_22_6.csv',
  ]);
});
