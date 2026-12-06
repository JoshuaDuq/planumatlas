// The lesion report's wording: it says it predicts nothing before it shows any share, and a deficit's
// share reads as overlap with a cited region, not as a chance of the deficit.
import { afterEach, expect, test, vi } from 'vitest';
import { flushSync } from 'svelte';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { loadTractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { EngineLesion, LesionMeasurement } from '../../lib/engine/api.ts';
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
    mapping_note: { en: 'Approximate.', fr: 'Approximatif.' },
    mappings: [{ region: 'destrieux:left:34', source_name: 'G_temp_sup-Lateral' }],
  },
] as never;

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
  { measured = measurement, anatomy }: { measured?: LesionMeasurement; anatomy?: string } = {},
) {
  let settle!: (value: LesionMeasurement) => void;
  // With an anatomy, the lesion crosses one bundle, so its Tracts section counts it.
  const bundles = anatomy ? ['cst-right'] : [];
  const lesion = {
    show() {},
    setPlacing() {},
    measure: () => new Promise((resolve) => (settle = resolve)),
    tractBundles: () => bundles,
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
      associations,
      domains,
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
    bundleName: name,
    functionName: name,
    groupName: name,
    deficitName: () => (lang === 'fr' ? 'Aphasie' : 'Aphasia'),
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

test('the caveat comes before what the lesion reaches, and a deficit’s share is of a cited region', async () => {
  await mount('en');
  const caveat = paragraph(/predicts no deficit/);
  const reaches = [...document.querySelectorAll('h3')].find(
    (heading) => heading.textContent === 'What it reaches',
  )!;
  expect(caveat.compareDocumentPosition(reaches) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // Said once: the note on the shares no longer repeats it.
  expect(
    [...document.querySelectorAll('p')].filter((p) =>
      /predicts no deficit/.test(p.textContent ?? ''),
    ),
  ).toHaveLength(1);
  const row = [...document.querySelectorAll('.lesion-target')].find((button) =>
    button.textContent?.includes('Aphasia'),
  )!;
  expect(row.textContent).toContain('1 finding · up to 40% of a cited region inside');
});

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
    const centre = '\u221250,0\u202f; \u221220,0\u202f; +5,0\u202fmm';
    expect(paragraph(/^Centrée en/).textContent!.trim()).toBe(
      `Centrée en ${centre} sur ce cerveau (RAS de surface)`,
    );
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
