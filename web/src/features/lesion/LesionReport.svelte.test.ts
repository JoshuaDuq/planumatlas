// The lesion report's wording: it says it predicts nothing before it shows any share, and a deficit's
// share reads as overlap with a cited region, not as a chance of the deficit.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { flushSync } from 'svelte';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { deferred } from '../../../test/deferred.ts';
import { loadTractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { EngineLesion, LesionMeasurement } from '../../lib/engine/api.ts';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import type { ClinicalProse } from '../../lib/core/clinical/types.ts';
import { createClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
import { createCortexHold } from '../../lib/state/cortex-hold.svelte.ts';
import { createLesionStore } from '../../lib/state/lesion.svelte.ts';
import type { Language } from '../../lib/types/index.ts';
import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
import LesionReport from './LesionReport.svelte';

const domains = {
  groups: [{ id: 'audition' }, { id: 'language-number' }],
  domains: [
    { id: 'auditory', group: 'audition', name: 'Auditory', name_fr: 'Audition' },
    { id: 'phonology', group: 'language-number', name: 'Phonology', name_fr: 'Phonologie' },
  ],
  regions: {
    'destrieux:left:34': [{ domain: 'phonology' }],
    'destrieux:left:35': [{ domain: 'auditory' }],
  },
} as never;

const associations = [
  {
    id: 'repetition',
    deficit: 'aphasia',
    laterality: 'left',
    title: { en: 'Repetition', fr: 'Répétition' },
    mappings: [{ region: 'destrieux:left:34', source_name: 'G_temp_sup-Lateral' }],
  },
] as never;

const prose = {
  associations: {
    repetition: { mapping_note: { en: 'Approximate.', fr: 'Approximatif.' } },
    anton: { mapping_note: { en: 'Approximate.', fr: 'Approximatif.' } },
  },
  references: {},
} as unknown as ClinicalProse;

const measurement: LesionMeasurement = {
  volume: 120,
  tissue: { cortex: 120, white: 0, deep: 0, fluid: 0, outside: 0 },
  regions: new Map([
    ['destrieux:left:34', { inside: 40, whole: 100 }],
    ['destrieux:left:35', { inside: 80, whole: 100 }],
  ]),
  sizes: new Map([
    ['destrieux:left:34', 100],
    ['destrieux:left:35', 100],
  ]),
  centre: { tissue: 'cortex', region: 'destrieux:left:34' },
  tissueOf: new Map([
    ['destrieux:left:34', 'cortex'],
    ['destrieux:left:35', 'cortex'],
  ]),
};

let stop = () => {};
afterEach(() => {
  stop();
  cleanup();
});

async function mount(
  lang: Language,
  deficitsFirst = false,
  {
    measured = measurement,
    anatomy,
    published = domains,
    readProse = async () => prose,
    findings = associations,
    tracts = anatomy ? ['cst-right'] : [],
  }: {
    measured?: LesionMeasurement;
    anatomy?: string;
    published?: typeof domains;
    readProse?: () => Promise<ClinicalProse>;
    findings?: typeof associations;
    tracts?: string[];
  } = {},
) {
  let settle!: (value: LesionMeasurement) => void;
  // With an anatomy, the lesion crosses one bundle, so its Tracts section counts it.
  const lesion = {
    show() {},
    setPlacing() {},
    measure: () => new Promise((resolve) => (settle = resolve)),
    tractBundles: () => tracts,
    showTract: () => new Promise(() => {}),
    clearTract() {},
    measureTracts: () =>
      anatomy
        ? Promise.resolve([{ id: 'cst-right', crossing: 5, total: 100 }])
        : new Promise(() => {}),
  } as unknown as EngineLesion;
  let store!: ReturnType<typeof createLesionStore>;
  stop = $effect.root(() => {
    store = createLesionStore({
      lesion,
      cortex: { hold: createCortexHold({ opacity: 1, setOpacity() {} }), seeThrough: 0.3 },
      associations: findings,
      structures: new Map(),
      domains: published,
      deficitGroup: () => 'language-number',
    });
  });
  flushSync();
  store.place([-50, -20, 5]);
  settle(measured);
  await expect.poll(() => store.profile).not.toBeNull();
  if (anatomy) {
    store.countTracts();
    await expect.poll(() => store.counted.status).toBe('ready');
  }
  const name = (id: string) => id;
  render(LesionReport, {
    lesion: store,
    anatomy,
    lang,
    deficitsFirst,
    atlases: [{ id: 'destrieux', name: 'Destrieux' }],
    label: name,
    mostlyCsf: (id: string) => id === 'aseg:left:11',
    bundleName: name,
    functionName: name,
    groupName: name,
    deficitName: (id: string) => (id === 'aphasia' ? (lang === 'fr' ? 'Aphasie' : 'Aphasia') : id),
    prose: createClinicalProseStore(readProse),
    mode: 'lesion',
    onMode() {},
    onFunction() {},
    onDeficit() {},
    onFinding() {},
  });
}

const paragraph = (text: RegExp) =>
  [...document.querySelectorAll('p')].find((element) => text.test(element.textContent ?? ''))!;

test.each([
  ['Anatomy', false, ['auditory', 'phonology', 'Aphasia']],
  ['Deficits', true, ['Aphasia', 'auditory', 'phonology']],
] as const)(
  'the %s report puts its primary results first',
  async (_tab, deficitsFirst, expected) => {
    await mount('en', deficitsFirst);
    const resultNames = [...document.querySelectorAll('.lesion-target-name')].map((name) =>
      name.firstChild!.textContent!.trim(),
    );
    expect(resultNames).toEqual(expected);
  },
);

describe('a lesion outlined on the scan', () => {
  const OUTLINED = 'aseg:left:25';
  const CAUDATE = 'aseg:left:11';
  const within = (lesion: number, rest: number): LesionMeasurement => ({
    volume: lesion + rest,
    tissue: { cortex: 0, white: 0, deep: rest, fluid: 0, lesion, outside: 0 },
    regions: new Map([
      [OUTLINED, { inside: lesion, whole: 9000 }],
      ...(rest ? [[CAUDATE, { inside: rest, whole: 4000 }] as const] : []),
    ]),
    sizes: new Map([
      [OUTLINED, 9000],
      [CAUDATE, 4000],
    ]),
    centre: { tissue: 'lesion', region: OUTLINED },
    tissueOf: new Map([
      [OUTLINED, 'lesion'],
      [CAUDATE, 'deep'],
    ]),
  });

  test('is said to belong to no region, in place of "nothing is reached", where it fills the sphere', async () => {
    await mount('en', false, { measured: within(4000, 0) });
    expect(paragraph(/outlined lesion fills this sphere/)).toBeDefined();
    expect(paragraph(/No mapped function/)).toBeUndefined();
    const tissue = [...document.querySelectorAll('.lesion-tissue div')].map((row) =>
      row.textContent!.trim().replace(/\s+/g, ' '),
    );
    expect(tissue).toEqual(['Outlined lesion 4.0']);
  });

  test('is not listed as a deep structure, and a label mostly in CSF has no whole volume or share', async () => {
    await mount('en', false, { measured: within(3000, 1000) });
    expect(paragraph(/outlined lesion fills/).textContent).toContain('fills 3.0');
    expect(paragraph(/No mapped function/)).toBeDefined();
    const rows = [...document.querySelectorAll('.lesion-row')].map((row) =>
      row.textContent!.trim().replace(/\s+/g, ' '),
    );
    expect(rows).toEqual([`${CAUDATE} · left 1 000 mm³ · label mostly in CSF`]);
  });
});

test('the caveat comes before what the lesion reaches, and a deficit’s share is of a cited region', async () => {
  await mount('en');
  const caveat = paragraph(/does not predict deficits/);
  const share = document.querySelector('.lesion-target .network-share')!;
  expect(caveat.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // Said once: the note on the shares no longer repeats it.
  expect(
    [...document.querySelectorAll('p')].filter((p) =>
      /does not predict deficits/.test(p.textContent ?? ''),
    ),
  ).toHaveLength(1);
  const row = [...document.querySelectorAll('.lesion-target')].find((button) =>
    button.textContent?.includes('Aphasia'),
  )!;
  expect(row.textContent).toContain('1 finding · up to 40% of a cited region inside');
});

test('a deficit reported only after injury to both sides says so, below the others, in a lesion on one side', async () => {
  const left = 'destrieux:left:35';
  const right = 'destrieux:right:35';
  const findings = [
    {
      id: 'anton',
      deficit: 'visual-anosognosia',
      laterality: 'bilateral',
      both_sides_injured: true,
      title: { en: 'Anton', fr: 'Anton' },
      mappings: [{ region: left }, { region: right }],
    },
    ...(associations as object[]),
  ] as never;
  const rows = () =>
    [...document.querySelectorAll('.lesion-target:has(.lesion-chevron)')].map((row) =>
      row.textContent!.trim().replace(/\s+/g, ' '),
    );
  const both = 'visual-anosognosia 1 finding · up to 80% of a cited region inside';
  const aphasia = 'Aphasia 1 finding · up to 40% of a cited region inside';
  await mount('en', true, { findings });
  expect(rows()).toEqual([aphasia, `${both} Reported after injury to both sides`]);
  stop();
  cleanup();
  const regions = new Map([...measurement.regions, [right, { inside: 50, whole: 100 }]]);
  await mount('en', true, { findings, measured: { ...measurement, regions } });
  expect(rows()).toEqual([both, aphasia]);
});

describe('a lesion in white matter', () => {
  const note = () => paragraph(/capsular stroke/)?.textContent!.trim();
  const holding = (
    tissue: Partial<LesionMeasurement['tissue']>,
    regions = measurement.regions,
  ) => ({
    measured: { ...measurement, regions, tissue: { ...measurement.tissue, ...tissue } },
    tracts: ['cst-left'],
  });

  test.each([{ white: 5 }, { brainstem: 5 }])(
    'says beside the deficits that its own may be missing (%o)',
    async (tissue) => {
      await mount('en', true, holding(tissue));
      expect(note()).toBe(
        'From findings whose cited regions it reaches. White matter other than the corpus callosum is not mapped, so deficits from its injury, such as hemiparesis after a capsular stroke, may be missing. See Tracts.',
      );
      expect(document.querySelectorAll('.lesion-target:has(.lesion-chevron)')).toHaveLength(1);
    },
  );

  test('says it where no deficit is listed, and sends no one to tracts an anatomy lacks', async () => {
    await mount('en', false, { ...holding({ white: 120, cortex: 0 }, new Map()), tracts: [] });
    expect(document.querySelectorAll('.lesion-target')).toHaveLength(0);
    expect(note()).toMatch(/^White matter other than .+ may be missing\.$/);
  });

  test('is not said of a lesion in cortex alone', async () => {
    await mount('en', true, holding({}));
    expect(note()).toBeUndefined();
  });
});

test('the functions are one list, strongest first, with a bar for the share itself and the rest behind their count', async () => {
  // Seven functions of two groups in turn, each the whole territory of its own area.
  const areas = Array.from({ length: 7 }, (_, index) => `destrieux:left:${index + 1}`);
  const inside = [10, 70, 30, 60, 20, 50, 40];
  await mount('en', false, {
    published: {
      groups: [{ id: 'audition' }, { id: 'language-number' }],
      domains: areas.map((_, index) => ({
        id: `f${inside[index]}`,
        group: ['audition', 'language-number'][index % 2],
      })),
      regions: Object.fromEntries(
        areas.map((area, index) => [area, [{ domain: `f${inside[index]}` }]]),
      ),
    } as never,
    measured: {
      ...measurement,
      regions: new Map(areas.map((area, index) => [area, { inside: inside[index]!, whole: 100 }])),
      sizes: new Map(areas.map((area) => [area, 100])),
      tissueOf: new Map(areas.map((area) => [area, 'cortex'])),
    },
  });
  const listed = () =>
    [...document.querySelectorAll('.lesion-target')]
      .filter((row) => row.checkVisibility())
      .map((row) => row.querySelector('.lesion-target-name')!.textContent!.trim());
  expect(listed()).toEqual(['f70', 'f60', 'f50', 'f40', 'f30']);
  const first = document.querySelector('.lesion-target')!;
  expect(first.querySelector('.lesion-domain')!.textContent).toBe('language-number');
  const bar = first.querySelector<HTMLElement>('.network-bar')!;
  const fill = bar.firstElementChild!.getBoundingClientRect().width;
  expect(fill / bar.getBoundingClientRect().width).toBeCloseTo(0.7, 1);
  await page.getByText('2 more').click();
  await expect.poll(listed).toEqual(['f70', 'f60', 'f50', 'f40', 'f30', 'f20', 'f10']);
});

test.each([
  ['en', 'Loading study details…', 'The study details could not be downloaded.', 'Retry'],
  [
    'fr',
    'Chargement du détail des études…',
    'Le détail des études n’a pas pu être téléchargé.',
    'Réessayer',
  ],
] as const)(
  'the findings’ text says it is loading, then that it failed, and Retry brings it (%s)',
  async (lang, loading, failed, retry) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reads: ReturnType<typeof deferred<ClinicalProse>>[] = [];
    await mount(lang, false, {
      readProse: () => {
        reads.push(deferred());
        return reads.at(-1)!.promise;
      },
    });
    document
      .querySelector('.lesion-first-section')!
      .querySelectorAll('details')
      .forEach((details) => (details.open = true));
    expect(reads).toHaveLength(1);
    await expect.element(page.getByText(loading)).toBeVisible();
    // No finding is shown with its note left out.
    expect(document.querySelector('.lesion-findings')).toBeNull();
    reads[0]!.reject(new AssetError('asset-fetch', 'offline'));
    await expect.element(page.getByText(failed)).toBeVisible();
    await page.getByRole('button', { name: retry }).click();
    await expect.element(page.getByText(loading)).toBeVisible();
    reads[1]!.resolve(prose);
    await expect
      .element(page.getByText(prose.associations.repetition!.mapping_note[lang]))
      .toBeVisible();
  },
);

test('in French, the share is of a cited region in the lesion', async () => {
  await mount('fr');
  const row = [...document.querySelectorAll('.lesion-target')].find((button) =>
    button.textContent?.includes('Aphasie'),
  )!;
  expect(row.textContent).toMatch(/jusqu’à 40\s?% d’une région citée dans la lésion/);
});

test('the centre on this brain is given and copied as shown, in the reader’s notation', async () => {
  const region = document.body.appendChild(document.createElement('div'));
  const detach = attachAnnouncer(region);
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  try {
    await mount('fr');
    const centre = '\u221250,0\u202f; \u221220,0\u202f; +5,0\u202fmm, RAS\u00a0de\u00a0surface';
    expect(paragraph(/^Centre /).textContent!.trim()).toBe(`Centre ${centre}`);
    await page.getByRole('button', { name: `${centre}, Copier`, exact: true }).click();
    expect(write).toHaveBeenCalledExactlyOnceWith(centre);
    await expect.poll(() => region.textContent).toBe('Copié');
  } finally {
    write.mockRestore();
    detach();
    region.remove();
  }
});

test('LESION-2 · overlaps all under 1% are said to be slight, not absent', async () => {
  const slight = (inside: number) => ({ inside, whole: 100 });
  await mount('en', false, {
    measured: {
      ...measurement,
      regions: new Map([
        ['destrieux:left:34', slight(0.5)],
        ['destrieux:left:35', slight(0.5)],
      ]),
    },
  });
  expect(document.querySelectorAll('.lesion-target')).toHaveLength(0);
  expect(paragraph(/No mapped function or finding is reached/)).toBeUndefined();
  expect(paragraph(/All measured overlaps/)?.textContent!.trim()).toBe(
    'All measured overlaps with functional territories or cited regions are under 1%.',
  );
  // The one finding is listed as slight, so Findings does not say there are none.
  expect(paragraph(/No finding cites a region/)).toBeUndefined();
  expect(document.body.textContent).toContain('1 finding with overlaps under 1%');
});

test('LESION-1 · on the MNI template the tract note credits the HCP1065 atlas', async () => {
  await Promise.all([loadTractCatalog('mni152'), loadTemplateCopy('mni152')]);
  await mount('en', false, { anatomy: 'mni152' });
  expect(paragraph(/HCP1065/)?.textContent).toContain('A crossing does not establish');
  expect(paragraph(/this brain’s diffusion scan/)).toBeUndefined();
});
