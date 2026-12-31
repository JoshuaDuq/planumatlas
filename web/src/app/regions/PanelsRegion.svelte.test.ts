// The panel region as the app mounts it, over the fake engine: the ports it hands the controllers and
// the keymap, the workspace in the sheet, and the wiring between the explorers and the controllers.
import '../../styles/index.css'; // The page's styles: a hidden panel takes no focus, as in the app.
import axe from 'axe-core';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import manifestFile from '../../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import strokeFile from '../../../../public/models/cdmd/stroke-cases.json' with { type: 'json' };
import {
  domainName,
  domainRecord,
  validateNeuropsychDomains,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { t } from '../../lib/core/i18n/index.ts';
import { methodsHref } from '../../lib/core/methods.ts';
import { createFakeEngine } from '../../lib/engine/fake.ts';
import type { FakeEngine } from '../../lib/engine/fake.ts';
import type { Manifest } from '../../lib/types/index.ts';
import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
import { createApp } from '../application.svelte.ts';
import type { App } from '../application.svelte.ts';
import AppShell from '../App.svelte';
import { shellOptions, startApp } from '../boot.ts';
import { expectAxeCleanFitted } from './shell-test-support.ts';

const quality = vi.hoisted(() => ({ reads: 0 }));
// The index of published brains is a file of the site, which the test page does not serve.
vi.mock('../../lib/engine/render/quality.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/engine/render/quality.ts')>()),
  qualityProfile: () => {
    quality.reads += 1;
    return { prefetchLayers: true, prefetchCut: false };
  },
}));
vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const manifest = manifestFile as unknown as Manifest;
const domains = validateNeuropsychDomains(
  domainsFile as unknown as NeuropsychDomains,
  new Map(manifest.regions.map((region) => [region.id, region])),
);
const REGION = 'destrieux:left:30';

let engine: FakeEngine;
let app: App;
let shell: Record<string, unknown> | null;
let target: HTMLElement;
let announcer: HTMLElement;
let detach: () => void;

/** Mounts the shell and starts the app on a link, as main.ts does. */
async function boot(hash = '') {
  history.replaceState(null, '', `${location.pathname}${hash}`);
  app = createApp();
  shell = mount(AppShell, { target, ...shellOptions(app) });
  // As the real engine does: its canvas is the stage's first child, which axe reads as an image.
  await startApp(app, async ({ host }) => {
    host.prepend(engine.canvas);
    return engine;
  });
  flushSync();
  return app.world!;
}

const press = (key: string, at: Element = document.body) =>
  at.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const list = () => document.getElementById('navigator')!;
const detail = () => document.getElementById('inspector')!;
const sheet = () => document.getElementById('sheet')!;
const detailOrList = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const cameraCalls = (method: string) =>
  engine.calls.filter((call) => call.domain === 'camera' && call.method === method);
const nameOf = (id: string) => app.world!.catalog.label(id).name;

/** Starts again on a link that needs what the first boot knew (a lesson's landmark). */
async function reboot(hash: string) {
  app.dispose();
  unmount(shell!);
  shell = null;
  engine = createFakeEngine({ manifest, domains: domains as never });
  return boot(hash);
}

beforeEach(async () => {
  await page.viewport(1280, 800);
  engine = createFakeEngine({ manifest, domains: domains as never });
  target = document.body.appendChild(document.createElement('div'));
  target.id = 'app';
  announcer = document.body.appendChild(document.createElement('p'));
  detach = attachAnnouncer(announcer);
  localStorage.clear();
  // The guided tour opens on a first visit; these cases are not one (ShellRegions.svelte.test.ts).
  localStorage.setItem('planum.guide', 'seen');
  localStorage.setItem('planum.detail-tip', 'dismissed');
});
afterEach(() => {
  app.dispose();
  if (shell) unmount(shell);
  shell = null;
  detach();
  announcer.remove();
  target.remove();
  history.replaceState(null, '', location.pathname);
  vi.restoreAllMocks();
});

test('opening the Functions tab fetches ahead the atlas its maps are drawn on', async () => {
  await boot();
  const layers = () =>
    engine.calls.filter((call) => call.method === 'prefetchLayer').map((call) => call.args);
  expect(layers()).toEqual([]);
  app.session.setExplorer('functions');
  flushSync();
  expect(layers()).toEqual([['hcp-mmp']]);
});

test('a selection in the Functions tab does not read the GPU’s name again, which opens a WebGL context', async () => {
  const world = await boot();
  app.session.setExplorer('functions');
  flushSync();
  const opened = quality.reads;
  world.anatomy.selectRegion(REGION);
  flushSync();
  world.anatomy.selectRegion(null);
  flushSync();
  expect(quality.reads).toBe(opened);
});

describe('before the engine', () => {
  test('the landmark holds only the list’s skeleton, hidden from assistive technology', async () => {
    app = createApp();
    shell = mount(AppShell, { target, ...shellOptions(app) });
    flushSync();
    const aside = target.querySelector('aside')!;
    expect(aside.getAttribute('aria-label')).toBe(t('en', 'workspace').panelAria);
    expect(aside.children).toHaveLength(1);
    expect(aside.querySelector('#tree')!.getAttribute('aria-hidden')).toBe('true');
  });
});

test('Deficits returns to the exact finding and resumes its map from search results', async () => {
  const world = await boot();
  await userEvent.click(page.getByRole('tab', { name: 'Deficits' }));
  const search = page.getByRole('searchbox', { name: /search deficits/i });
  await search.fill('aphasia');
  const result = () => list().querySelector<HTMLButtonElement>('[data-deficit="aphasia"] .row')!;
  await userEvent.click(result());

  const finding = world.clinical
    .forDeficit('aphasia')
    .find(({ title }) => title.en === 'Naming pictures')!;
  const association = detail().querySelector(`[data-association="${finding.id}"]`)!;
  const evidence = association.querySelector('details')!;
  await userEvent.click(evidence.querySelector('summary')!);
  const trigger = association.querySelector<HTMLButtonElement>('button.region')!;
  const scroller = detail().querySelector<HTMLElement>('.detail-body')!;
  trigger.scrollIntoView({ block: 'center' });
  const readingPosition = scroller.scrollTop;
  expect(readingPosition).toBeGreaterThan(0);
  await userEvent.click(trigger);
  await expect.poll(() => world.view.current.selectedRegion?.id).toBe(finding.mappings[0]!.region);

  const back = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', {
    name: 'Back to finding',
  });
  await expect.element(back).toBeVisible();
  expect(association.closest<HTMLElement>('.clinical-profile')?.hidden).toBe(true);
  expect(scroller.scrollTop).toBe(0);

  const restored = cameraCalls('restore').length;
  await userEvent.click(back);
  await expect.poll(() => document.activeElement).toBe(trigger);
  expect(evidence.open).toBe(true);
  expect(scroller.scrollTop).toBeCloseTo(readingPosition, 0);
  expect(world.view.current.selectedRegion).toBeNull();
  expect(cameraCalls('restore')).toHaveLength(restored + 1);

  await userEvent.keyboard('{Enter}');
  await expect.element(back).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => document.activeElement).toBe(trigger);
  expect(detail().hidden).toBe(false);

  const paint = `deficit:aphasia:${finding.id}`;
  await userEvent.click(page.getByRole('button', { name: 'Back to results' }));
  await expect.element(search).toHaveValue('aphasia');
  expect(list().querySelector('.active-map .map-name')?.textContent).toMatch(
    /Aphasia\s*· Naming pictures/,
  );
  expect(world.view.current.paint?.id).toBe(paint);
  await userEvent.click(page.getByRole('button', { name: 'Resume', exact: true }));
  expect(detail().hidden).toBe(false);
  expect(world.view.current.paint?.id).toBe(paint);
  await userEvent.click(page.getByRole('button', { name: 'Back to results' }));
  await userEvent.click(result());
  expect(world.view.current.paint?.id).toBe(paint);
  await userEvent.click(page.getByRole('button', { name: 'Back to results' }));
  await userEvent.click(page.getByRole('button', { name: 'Restore previous view' }));
  await expect.poll(() => world.view.current.selectedDeficit).toBeNull();
  expect(world.view.current.paint).toBeNull();
  await expect.element(search).toHaveValue('aphasia');
});

describe('selection', () => {
  test('a region picked on the model opens its detail, named in the strip of another mode', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(list().hidden).toBe(true);
    await expect
      .element(page.getByRole('heading', { level: 2, name: nameOf(REGION) }))
      .toBeVisible();

    // With a region selected, Functions opens on its list.
    await userEvent.click(page.getByRole('tab', { name: 'Functions' }));
    await expect
      .element(page.getByRole('button', { name: `${nameOf(REGION)} L, left` }))
      .toBeVisible();
  });

  test('the tab title names the selected region and its side, and only Planum once it is cleared', async () => {
    const world = await boot();
    expect(document.title).toBe('Planum · Interactive 3D Human Brain Atlas');
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(document.title).toBe(`${nameOf(REGION)}, left · Planum`);
    world.anatomy.selectRegion(null);
    flushSync();
    expect(document.title).toBe('Planum · Interactive 3D Human Brain Atlas');
    app.chooseLanguage('fr');
    flushSync();
    expect(document.title).toBe('Planum · Atlas 3D interactif du cerveau humain');
  });

  test('the inspector’s Hide hands focus to the dissection’s Undo in the list', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    // Isolate and Hide wait behind More.
    await userEvent.click(page.getByRole('button', { name: 'More', exact: true }));
    await userEvent.click(page.getByRole('button', { name: 'Hide', exact: true }));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(page.getByRole('button', { name: 'Undo' }).element()),
    );
    expect(list().hidden).toBe(false);
    expect(engine.model.state.hiddenRegions.has(REGION)).toBe(true);
  });

  test('a side hidden from its key in the tree says the part with the count it changed', async () => {
    const world = await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    app.ports.back();
    flushSync();
    // A neighbour in the selected region's open group: hiding the selection would also clear it.
    const rows = world.catalog.groups.find((group) =>
      group.rows.some((row) => row.region.id === REGION),
    )!.rows;
    const other = rows.find((row) => row.region.id !== REGION && row.region.hemisphere === 'left')!;
    const name = nameOf(other.region.id);
    page
      .getByRole('button', { name: `${name} L, left`, exact: true })
      .element()
      .focus();
    await userEvent.keyboard('v');
    await vi.waitFor(() =>
      expect(announcer.textContent).toBe(`Hidden: ${name}, left. 1 part hidden`),
    );
    expect(engine.model.state.hiddenRegions.has(other.region.id)).toBe(true);
  });
});

describe('a brain without retinotopy (the MNI template)', () => {
  const asked = () =>
    engine.calls.filter((call) => call.domain === 'visualField' && call.method === 'territories');

  test('where retinotopy is published, opening the visual-field map asks for its territories', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    // The panel and its territories are fetched on the map's first showing, not with the page.
    expect(asked()).toEqual([]);
    await userEvent.click(document.querySelector<HTMLElement>('[data-map="visual-field"]')!);
    await expect.poll(() => asked().length).toBeGreaterThan(0);
  });

  test('where it is not, the map never asks and the Circuits list offers no map', async () => {
    const { retinotopy: _retinotopy, ...without } = manifest as Manifest;
    engine = createFakeEngine({ manifest: without as Manifest, domains: domains as never });
    await boot();
    expect(asked()).toEqual([]);
    expect(document.querySelector('[data-map="visual-field"]')).toBeNull();
  });
});

describe('the Functions tab', () => {
  test('entered from the opening picture, shows its list and leaves the brain as it was', async () => {
    const world = await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Functions' }));
    await expect.element(page.getByRole('button', { name: /^All functions/ })).toBeVisible();
    expect(world.view.current.selectedFunction).toBeNull();
    expect(engine.model.settings.atlas).toBe('destrieux');
  });
});

describe('what each tab shows (1.4)', () => {
  test.each([
    ['Anatomy', 'anatomy'],
    ['Functions', 'functions'],
    ['Deficits', 'deficits'],
    ['Circuits', 'circuits'],
    ['Tracts', 'tracts'],
  ] as const)('the %s list ends with About this data', async (name, place) => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name }));
    flushSync();
    const { en: copy } = await import('../../lib/core/i18n/areas/info.ts');
    await expect
      .poll(() => list().querySelector<HTMLElement>(`[data-about="${place}"]`))
      .not.toBeNull();
    const about = list().querySelector<HTMLElement>(`[data-about="${place}"]`)!;
    const details = about.querySelector('details')!;
    expect(details.open).toBe(false);
    await userEvent.click(about.querySelector<HTMLElement>('summary')!);
    expect(details.open).toBe(true);
    await expect
      .poll(() => [...about.querySelectorAll('dt')].map((dt) => dt.textContent))
      .toEqual([copy.shows, copy.source, copy.caution]);
    const links = [...about.querySelectorAll('a')];
    expect(links.at(-1)!.getAttribute('href')).toBe(methodsHref(place));
  });
});

test('finding filters stay in sync between the deficit profile and stage key', async () => {
  const world = await boot('#tab=deficits&deficit=aphasia');
  const findings = world.clinical.forDeficit('aphasia');
  const first = findings.find(({ id }) => id === 'aphasia-comprehension')!;
  const second = findings.find(({ id }) => id === 'aphasia-naming')!;
  const region = second.mappings[0]!.region;
  const profile = (id: string) =>
    document.querySelector<HTMLDetailsElement>(`[data-association="${id}"] details`)!;
  const press = (id: string) => userEvent.click(profile(id).querySelector('summary')!);
  const legend = page.getByRole('toolbar', { name: 'Aphasia' });
  const firstKey = () => legend.getByRole('button', { name: first.title.en });
  const secondKey = () => legend.getByRole('button', { name: second.title.en });

  await expect
    .element(legend.getByRole('button', { name: /Naming pictures.*Shared regions/ }))
    .toBeVisible();
  const combinedColor = world.view.current.paint?.colors.get(region);
  expect(combinedColor).toBeDefined();
  await press(first.id);
  await expect.element(firstKey()).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => world.view.current.paint?.id).toBe(`deficit:aphasia:${first.id}`);

  await secondKey().click();
  await expect.poll(() => profile(second.id).open).toBe(true);
  expect(profile(first.id).open).toBe(false);
  await expect.poll(() => world.view.current.paint?.id).toBe(`deficit:aphasia:${second.id}`);
  expect(world.view.current.paint?.colors.get(region)).not.toEqual(combinedColor);

  const clear = page.getByRole('button', { name: 'All findings', exact: true });
  await press(second.id);
  await expect.poll(() => world.view.current.selectedFinding).toBeNull();
  expect(world.view.current.paint?.colors.get(region)).toEqual(combinedColor);
  expect(clear.elements()).toHaveLength(0);

  await firstKey().click();
  await userEvent.click(document.querySelector<HTMLButtonElement>('#paint-key .all-findings')!);
  await expect.poll(() => world.view.current.paint?.id).toBe('deficit:aphasia');
  expect(profile(first.id).open).toBe(false);
  expect(document.activeElement).toBe(firstKey().element());
});

describe('clinical material in the Deficits list (4.2)', () => {
  const links = () => [...list().querySelectorAll<HTMLElement>('.simulate')];
  const deficits = async () => {
    await userEvent.click(page.getByRole('tab', { name: 'Deficits' }));
    flushSync();
  };

  test('DEF-37 · Simulate a lesion stands under the search and opens the Lesion tool', async () => {
    await boot();
    await deficits();
    expect(links().map((row) => row.textContent!.trim())).toEqual(['Simulate a lesion']);
    await userEvent.click(links()[0]!);
    // Add opens on Lesion, whatever it last held.
    const add = document.querySelector<HTMLElement>('.stage-tool[data-tool="place"]')!;
    await expect.poll(() => add.getAttribute('aria-expanded')).toBe('true');
    await expect
      .poll(() => page.getByRole('radio', { name: 'Lesion', exact: true }).element().ariaChecked)
      .toBe('true');
    // Simulating asks to place one: the next click on the brain places it.
    await expect
      .poll(() => page.getByRole('radio', { name: 'Places the lesion' }).element().ariaChecked)
      .toBe('true');
    // A search shows the list alone.
    await userEvent.click(page.getByRole('searchbox', { name: /search deficits/i }));
    await userEvent.keyboard('aphasia');
    await expect.poll(() => links().length).toBe(0);
  });

  test('DEF-39 · a lesion simulated from Deficits shows its report there, until a deficit is opened over it', async () => {
    const world = await boot();
    await deficits();
    await userEvent.click(links()[0]!);
    engine.emit('lesionPoint', { point: [-40, 10, 20] });
    flushSync();
    expect(world.view.current.explorer).toBe('deficits');
    await expect.poll(() => detail().querySelector('h2.region-name')?.textContent).toBe('Lesion');
    expect(detail().hidden).toBe(false);
    // In front, the report's own Remove serves: the popover offers no second way to it.
    expect(page.getByRole('button', { name: 'Show the report' }).elements()).toEqual([]);
    await userEvent.click(page.getByRole('button', { name: 'Back to Deficits' }));
    expect(list().hidden).toBe(false);
    expect(world.lesion.sphere?.centre).toEqual([-40, 10, 20]);
    await userEvent.click(page.getByRole('button', { name: 'Show the report' }));
    expect(detail().hidden).toBe(false);
    // A deficit opened over it takes the detail.
    const deficit = world.clinical.grouped('', 'en')[0]!.deficits[0]!;
    await app.ports.openDeficit(deficit.id);
    flushSync();
    expect(detail().querySelector('.clinical-profile')).not.toBeNull();
  });

  test('simulating from the Deficits index closes the previously viewed profile', async () => {
    const world = await boot();
    await deficits();
    const deficit = world.clinical.grouped('', 'en')[0]!.deficits[0]!;
    await app.ports.openDeficit(deficit.id);
    app.ports.back();
    flushSync();
    expect(list().hidden).toBe(false);
    expect(world.view.current.selectedDeficit).toBe(deficit.id);
    await userEvent.click(links()[0]!);
    await expect.poll(() => world.lesion.placing).toBe(true);
    engine.emit('lesionPoint', { point: [-40, 10, 20] });
    flushSync();
    expect(world.view.current.explorer).toBe('deficits');
    expect(world.view.current.selectedDeficit).toBeNull();
    // The report is a chunk of its own.
    await expect.poll(() => detail().querySelector('h2.region-name')?.textContent).toBe('Lesion');
    expect(detail().hidden).toBe(false);
  });

  test('a coordinate typed in the Anatomy search opens Add on Coordinate with it, placed by the reader', async () => {
    await boot();
    await userEvent.click(page.getByRole('combobox', { name: /search/i }));
    await userEvent.keyboard('-44, 22, 18{Enter}');
    const field = () => document.querySelector<HTMLInputElement>('.stage-popover form input');
    await expect.poll(() => field()?.value).toBe('-44, 22, 18');
    expect(page.getByRole('radio', { name: 'Coordinate', exact: true }).element().ariaChecked).toBe(
      'true',
    );
    // Nothing is placed until the reader presses Place.
    expect(document.querySelector('.stage-popover .centre')).toBeNull();
  });

  test('DEF-38 · with a cohort published, the list still offers Simulate a lesion alone', async () => {
    engine = createFakeEngine({
      manifest,
      domains: domains as never,
      strokeCases: strokeFile as never,
    });
    const world = await boot();
    expect(world.strokeCases.available).toBe(true);
    await deficits();
    expect(links().map((row) => row.textContent!.trim())).toEqual(['Simulate a lesion']);
  });

  test('DEF-39 · Aphasia opens the stroke cases of the superior temporal gyrus, counted by type', async () => {
    engine = createFakeEngine({
      manifest,
      domains: domains as never,
      strokeCases: strokeFile as never,
    });
    const world = await boot();
    await deficits();
    await app.ports.openDeficit('aphasia');
    const row = () => detail().querySelector<HTMLButtonElement>('[data-stroke-cases] button');
    await expect.poll(row).not.toBeNull();
    await userEvent.click(row()!);
    await expect.poll(() => world.view.current.selectedRegion?.id).toBe('destrieux:left:34');
    const section = () => detail().querySelector<HTMLDetailsElement>('.stroke-cases details');
    await expect.poll(() => section()?.open).toBe(true);
    await expect.poll(() => document.activeElement).toBe(section()!.querySelector('summary'));
    const wernicke = strokeFile.cases.filter(
      ({ type, scan_day, test_day }) => type === 'Wernicke' && Math.abs(test_day - scan_day) <= 90,
    );
    const covered = wernicke.filter(
      ({ regions }) => ((regions as Record<string, number>)['destrieux:left:34'] ?? 0) >= 0.5,
    );
    expect(detail().querySelector('.type-list')!.textContent).toMatch(
      new RegExp(`Wernicke’s aphasia\\s*${covered.length} of ${wernicke.length}`),
    );
    // A lesion takes the deficit's colours off, which would cover part of it.
    expect(world.view.current.paint?.id).toBe('deficit:aphasia');
    detail()
      .querySelector('[data-case="M2057"]')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await expect.poll(() => world.view.current.paint).toBeNull();
    expect(world.strokeCases.chosen).toEqual(['M2057']);
    // The way back leaves the case and returns the colours.
    await userEvent.click(page.getByRole('button', { name: 'Back to finding' }));
    await expect.poll(() => world.view.current.paint?.id).toBe('deficit:aphasia');
    expect(world.strokeCases.chosen).toEqual([]);
    expect(world.view.current.selectedRegion).toBeNull();
    await expect.poll(() => document.activeElement).toBe(row());
  });
});

describe('a function on the reader’s own atlas (3.1)', () => {
  test('FUNC-48 · on Julich-Brain a function opened from Reported here paints there and keeps the area selected', async () => {
    const area = manifest.regions.find(
      (entry) =>
        entry.atlas === 'julich' &&
        entry.source_name === 'Area 44 (IFG)' &&
        entry.hemisphere === 'left',
    )!;
    const world = await boot('#atlas=julich&lang=en');
    engine.emit('pick', { id: area.id, point: null });
    flushSync();
    await userEvent.click(page.getByRole('tab', { name: 'Functions' }));
    flushSync();
    // Back to the list, where the area's functions lead.
    world.anatomy.selectRegion(area.id);
    app.ports.showList();
    flushSync();
    const row = list().querySelector<HTMLElement>(
      '[data-region-functions] [data-function="language"]',
    )!;
    await userEvent.click(row);
    await expect.poll(() => world.view.current.selectedFunction).toBe('language');
    await expect.poll(() => world.view.current.paint?.id).toBe('function:language@julich');
    expect(world.view.current.atlas).toBe('julich');
    expect(world.view.current.selectedRegion?.id).toBe(area.id);
    expect(
      [...world.view.current.paint!.colors.keys()].every((id) =>
        /^(julich|aseg|learning):/.test(id),
      ),
    ).toBe(true);
    // Not borrowed: the masthead shows no "via Functions".
    expect(document.querySelector('#masthead')!.textContent).not.toContain('via Functions');
  });

  test('FUNC-46 · choosing Julich-Brain while a function is painted paints it on Julich-Brain’s own areas', async () => {
    const world = await boot('#atlas=hcp-mmp&tab=functions&function=language&lang=en');
    await expect.poll(() => world.view.current.paint?.id).toBe('function:language');
    await world.excursions.chooseAtlas('julich');
    await expect.poll(() => world.view.current.atlas).toBe('julich');
    const painted = () => [...world.view.current.paint!.colors.keys()];
    await expect.poll(() => painted().some((id) => id.startsWith('julich:'))).toBe(true);
    expect(painted().every((id) => /^(julich|aseg|learning):/.test(id))).toBe(true);
    // The stage replaces a paint only under a new id: the atlas is part of it.
    expect(world.view.current.paint!.id).toBe('function:language@julich');
  });
});

describe('a tract’s profile (4.3)', () => {
  const profile = () => detail().querySelector<HTMLElement>('.tract-profile');
  // A profile opens once its bundles load, so the fake must know the catalogue's bundles.
  beforeEach(() => {
    engine = createFakeEngine({
      manifest,
      domains: domains as never,
      tractBundles: tractCatalog('cdmd').bundles.map(({ id, name, initial }) => ({
        id,
        name,
        initial,
      })),
    });
  });

  test('TRACT-50 · a tract’s name opens its profile under ‹ Tracts: data first, the method last', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Tracts' }));
    flushSync();
    const name = list().querySelector<HTMLButtonElement>('button.drill#native-tract-row-cst')!;
    expect(name.textContent!.trim()).toBe('Corticospinal tract');
    // The keys still toggle what is drawn: they are not inside the name.
    expect(name.querySelector('input')).toBeNull();
    await userEvent.click(name);
    await expect.poll(profile).not.toBeNull();
    expect(list().hidden).toBe(true);
    expect(document.activeElement).toBe(profile()!.querySelector('h2'));
    expect(profile()!.querySelector('h2')!.textContent).toBe('Corticospinal tract');
    const runs = [...profile()!.querySelectorAll('.runs li')].map((li) => li.textContent!.trim());
    // The profile opens with both sides loaded, so each run carries its lengths.
    const lengths = ' · mean [\\d.]+\\smm \\(range [\\d.]+–[\\d.]+\\)$';
    expect(runs).toEqual([
      expect.stringMatching(new RegExp(`^Left: 731 streamlines in this tracking run${lengths}`)),
      expect.stringMatching(
        new RegExp(`^Right: [\\d,]+ streamlines in this tracking run${lengths}`),
      ),
    ]);
    const first = profile()!.querySelector('.end-list li')!;
    expect(first.querySelector('.end-name')!.textContent).toBe(
      `${nameOf('destrieux:left:29')} · left`,
    );
    expect(first.querySelector('.end-share')!.textContent).toBe('18%');
    // Data first, then the command, then how it was counted.
    const children = [...profile()!.children].map((child) => child.className.split(' ')[0]);
    expect(children.slice(-3)).toEqual(['ends', 'primary', 'note']);
    // Back returns to the list, with the tract's row marked as the one opened.
    await userEvent.click(page.getByRole('button', { name: /Tracts/ }).first());
    await expect.poll(() => list().hidden).toBe(false);
    expect(name.getAttribute('aria-current')).toBe('true');
  });

  test('a segment opens in place from the keyboard with its lengths and first region in view', async () => {
    await boot('#tab=diffusion');
    const field = page.getByRole('searchbox', { name: 'Search tracts' });
    await field.fill('splenium');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect.poll(profile).not.toBeNull();
    const panel = profile()!;
    expect(panel.querySelector('.runs')!.textContent).toContain(
      'Per segment: 2\u202f000 streamlines in this tracking run',
    );
    const sections = [...panel.querySelectorAll('details')];
    expect(sections).toHaveLength(7);
    const last = sections[6]!;
    const summary = last.querySelector('summary')!;
    expect(summary.textContent).toMatch(/7 · splenium.*mean .*mm.*range/);
    expect(summary.textContent).not.toContain('Corpus callosum');
    for (const section of sections) {
      await userEvent.tab();
      expect(document.activeElement).toBe(section.querySelector('summary'));
    }
    await userEvent.keyboard('{Enter}');
    expect(sections.filter((section) => section.open)).toEqual([last]);
    const first = last.querySelector('li')!;
    expect(first.textContent).toContain(nameOf('destrieux:left:45'));
    expect(first.querySelector('.end-share')!.textContent).toBe('18%');
    const frame = detail().querySelector('.detail-body')!.getBoundingClientRect();
    await expect.poll(() => first.getBoundingClientRect().bottom).toBeLessThanOrEqual(frame.bottom);
    expect(summary.getBoundingClientRect().top).toBeGreaterThanOrEqual(frame.top);
    await userEvent.keyboard(' ');
    expect(last.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    await userEvent.keyboard('{Enter}');
    await userEvent.click(page.getByRole('button', { name: 'Back to Tracts', exact: true }));
    await expect.poll(() => list().hidden).toBe(false);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(panel.querySelector('h2'));
    expect(detail().querySelector('.detail-body')!.scrollTop).toBe(0);
    expect(last.open).toBe(true);
  });

  test('reopening a tract after a length change refreshes measurements and keeps the region shares', async () => {
    await boot('#tab=diffusion');
    const name = page.getByRole('button', {
      name: 'Corpus callosum · TractSeg segment',
      exact: true,
    });
    await userEvent.click(name);
    await expect.poll(profile).not.toBeNull();
    const segment = profile()!.querySelector('summary')!;
    await userEvent.click(segment);
    expect(segment.textContent).toContain('mean 50.0');
    const share = profile()!.querySelector('.end-share')!.textContent;
    expect(profile()!.querySelector('.scope')).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Back to Tracts', exact: true }));
    await userEvent.click(page.getByText('Tract display'));
    page.getByRole('slider', { name: 'Minimum length (mm)' }).element().focus();
    await userEvent.keyboard('{PageUp}{PageUp}');
    await userEvent.click(name);
    await expect.poll(() => segment.textContent).toContain('mean 70.0');
    expect(profile()!.querySelector('.end-share')!.textContent).toBe(share);
    expect(profile()!.querySelector('.scope')!.textContent).toContain('include all streamlines');
  });

  test('TRACT-51 · a region picked on the stage takes the detail from the profile', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Tracts' }));
    await userEvent.click(list().querySelector<HTMLButtonElement>('#native-tract-row-af')!);
    await expect.poll(profile).not.toBeNull();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(profile()).toBeNull();
    await expect
      .element(page.getByRole('heading', { level: 2, name: nameOf(REGION) }))
      .toBeVisible();
  });

  describe('opened with a region selected', () => {
    const selected = () => app.world!.view.current.selectedRegion?.id ?? null;
    const regionTitle = () => page.getByRole('heading', { level: 2, name: nameOf(REGION) });
    const back = () => page.getByRole('button', { name: 'Back to Tracts', exact: true });
    const openArcuate = async () => {
      await userEvent.click(list().querySelector<HTMLButtonElement>('#native-tract-row-af')!);
      await expect.poll(profile).not.toBeNull();
    };
    beforeEach(async () => {
      await boot(`#region=${REGION}&tab=diffusion`);
      if (!list().checkVisibility()) await userEvent.click(back());
    });

    test('the tract takes the detail and the region stays selected in every tab', async () => {
      await openArcuate();
      expect(selected()).toBe(REGION);
      await userEvent.click(back());
      const strip = list().parentElement!.querySelector<HTMLElement>('.workspace-selection')!;
      expect(strip.checkVisibility()).toBe(true);
      expect(strip.textContent).toContain(nameOf(REGION));
      // The strip leads to the region it names, not to the tract just left.
      await userEvent.click(strip);
      await expect.element(regionTitle()).toBeVisible();
      expect(profile()).toBeNull();
      await userEvent.click(page.getByRole('tab', { name: 'Anatomy' }));
      expect(selected()).toBe(REGION);
    });

    test('the same region picked again takes the detail back', async () => {
      await openArcuate();
      engine.emit('pick', { id: REGION, point: null });
      flushSync();
      expect(profile()).toBeNull();
      await expect.element(regionTitle()).toBeVisible();
    });

    test('clearing the region leaves the tract’s profile open', async () => {
      await openArcuate();
      app.world!.anatomy.selectRegion(null);
      flushSync();
      expect(detail().checkVisibility()).toBe(true);
      expect(profile()).not.toBeNull();
    });

    test('a pick from a scrolled profile offers no Undo: no region was being read', async () => {
      await openArcuate();
      const body = detail().querySelector<HTMLElement>('.detail-body')!;
      body.scrollTop = body.scrollHeight;
      expect(body.scrollTop).toBeGreaterThan(60);
      engine.emit('pick', { id: 'destrieux:left:12', point: null });
      flushSync();
      expect(selected()).toBe('destrieux:left:12');
      expect(document.querySelector('.notice')).toBeNull();
    });

    test('on a phone the name in the grip opens the region', async () => {
      await page.viewport(390, 844);
      await expect.poll(() => app.media.phone).toBe(true);
      app.ports.showList();
      await expect.poll(() => sheet().dataset.panel).toBe('shown');
      await openArcuate();
      app.ports.lowerSheet();
      await expect.poll(() => sheet().dataset.panel).toBe('hidden');
      const name = document.querySelector<HTMLElement>('.sheet-selection')!;
      await expect.poll(() => name.checkVisibility()).toBe(true);
      await userEvent.click(name);
      await expect.element(regionTitle()).toBeVisible();
      expect(profile()).toBeNull();
    });
  });
});

test('a different region opened from the anatomy list starts at its heading', async () => {
  const world = await boot();
  world.anatomy.selectRegion(REGION);
  flushSync();
  const body = detail().querySelector<HTMLElement>('.detail-body')!;
  const section = body.querySelector('details > summary') as HTMLElement;
  section.click();
  flushSync();
  body.scrollTop = 160;
  const place = body.scrollTop;
  expect(place).toBeGreaterThan(0);

  const back = page.getByRole('button', { name: 'Back to Anatomy', exact: true });
  await userEvent.click(back);
  world.anatomy.selectRegion(REGION);
  flushSync();
  expect(body.scrollTop).toBe(place);
  await userEvent.click(back);
  world.anatomy.selectRegion('destrieux:left:12');
  flushSync();
  expect(body.scrollTop).toBe(0);
});

describe('a stage pick that replaces a region being read', () => {
  const OTHER = 'destrieux:left:12';
  const selected = () => app.world!.view.current.selectedRegion?.id ?? null;
  const body = () => detail().querySelector<HTMLElement>('.detail-body')!;
  const sections = () => [
    ...detail().querySelectorAll<HTMLDetailsElement>('.region-detail details'),
  ];
  const notice = () => document.querySelector<HTMLElement>('.notice');

  test('STAGE-56 · with a section open, a pick says what it replaced, and Undo puts that region back where it was read', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    const section = sections().find((element) => !element.open)!;
    section.querySelector('summary')!.click();
    flushSync();
    body().scrollTop = 160;
    const scrolled = body().scrollTop;
    expect(scrolled).toBeGreaterThan(0);

    engine.emit('pick', { id: OTHER, point: null });
    flushSync();
    expect(selected()).toBe(OTHER);
    expect(notice()!.querySelector('.notice-text')!.textContent).toBe(
      `A click on the brain replaced ${nameOf(REGION)}.`,
    );
    const undo = notice()!.querySelector<HTMLElement>('.notice-action')!;
    expect(undo.textContent!.trim()).toBe('Undo');

    await userEvent.click(undo);
    expect(selected()).toBe(REGION);
    expect(section.open).toBe(true);
    await expect.poll(() => body().scrollTop).toBe(scrolled);
    expect(notice()).toBeNull();
  });

  test('STAGE-56 · another choice takes the offer away for good; an Undo no longer in reach does nothing', async () => {
    const THIRD = 'destrieux:left:38';
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    sections()[0]!.querySelector('summary')!.click();
    flushSync();
    engine.emit('pick', { id: OTHER, point: null });
    flushSync();
    expect(notice()!.querySelector('.notice-action')).not.toBeNull();
    // The tree's choice is not the stage's: the offer goes.
    app.world!.anatomy.selectRegion(THIRD);
    flushSync();
    expect(notice()?.querySelector('.notice-action') ?? null).toBeNull();
    // Coming back to the click's region does not bring an old offer back.
    app.world!.anatomy.selectRegion(OTHER);
    flushSync();
    expect(app.world!.anatomy.pickUndoable).toBe(false);
    expect(notice()?.querySelector('.notice-action') ?? null).toBeNull();
    app.world!.anatomy.selectRegion(THIRD);
    app.world!.anatomy.undoPick();
    expect(selected()).toBe(THIRD);
  });

  test('STAGE-57 · a section left open from an earlier region is not the reader’s place in this one', async () => {
    const THIRD = 'destrieux:left:38';
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    sections()[0]!.querySelector('summary')!.click();
    flushSync();
    engine.emit('pick', { id: OTHER, point: null });
    flushSync();
    expect(notice()).not.toBeNull();
    // At the new region the section is still open, as sections are, but the reader opened nothing here.
    engine.emit('pick', { id: THIRD, point: null });
    flushSync();
    expect(selected()).toBe(THIRD);
    expect(notice()).toBeNull();
  });

  test('STAGE-57 · nothing opened or scrolled: a pick replaces the region and says nothing', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(sections().every((element) => !element.open)).toBe(true);
    expect(body().scrollTop).toBe(0);
    engine.emit('pick', { id: OTHER, point: null });
    flushSync();
    expect(selected()).toBe(OTHER);
    expect(notice()).toBeNull();
    // The same region again is a request to read it, not a replacement.
    sections()[0]!.querySelector('summary')!.click();
    flushSync();
    engine.emit('pick', { id: OTHER, point: null });
    flushSync();
    expect(notice()).toBeNull();
  });
});

describe('accessibility', () => {
  // Two tests, not one: each state is four whole-panel axe runs (two themes, two widths).
  test('the composed panel passes axe on a region’s detail', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    await expectAxeCleanFitted();
  });

  test('every mode’s list keeps its headings in order under the page’s', async () => {
    await boot();
    for (const name of ['Anatomy', 'Functions', 'Deficits', 'Circuits', 'Tracts']) {
      await userEvent.click(page.getByRole('tab', { name }));
      flushSync();
      // Best practice, so outside the WCAG tags `expectAxeCleanFitted` runs.
      const { violations } = await axe.run(document.body, { runOnly: ['heading-order'] });
      expect(
        violations.flatMap((v) => v.nodes.map((n) => n.html)),
        name,
      ).toEqual([]);
    }
  });

  test('the composed panel passes axe on the list it goes back to', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    app.ports.back();
    flushSync();
    await expectAxeCleanFitted();
  });
});

describe('the keymap’s ports', () => {
  test('/ from the detail shows the list and focuses the search in front', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(detail().hidden).toBe(false);
    press('/');
    expect(document.activeElement).toBe(
      page.getByRole('combobox', { name: 'Search regions' }).element(),
    );
  });

  test('Enter on a result puts focus on the region’s title, and / starts another search from there', async () => {
    await boot();
    const field = page.getByRole('combobox', { name: 'Search regions' });
    await userEvent.fill(field, nameOf(REGION));
    await userEvent.keyboard('{Enter}');
    await expect
      .poll(() => document.activeElement)
      .toBe(document.querySelector('#inspector h2.region-name'));
    await userEvent.keyboard('/motor');
    await expect.element(field).toHaveFocus();
    await expect.element(field).toHaveValue('motor');
  });

  test('Escape inside the detail is Back to the list', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    const focus = page.getByRole('button', { name: 'Focus', exact: true }).element() as HTMLElement;
    focus.focus();
    press('Escape', focus);
    flushSync();
    expect(detail().hidden).toBe(true);
    expect(engine.model.state.selectedRegion?.id).toBe(REGION);
  });
});

describe('the anatomy search', () => {
  test('a region only NextBrain puts on a cut is found, and revealed by that internal anatomy and a cut', async () => {
    const cutOnly = 'nextbrain:left:7';
    await boot();
    await userEvent.fill(page.getByRole('combobox', { name: 'Search regions' }), nameOf(cutOnly));
    // No cut-labels switch is offered: the region is listed, with the anatomy that draws it.
    expect(page.getByRole('button', { name: /cut labels/i }).elements()).toEqual([]);
    // One option for both sides, under NextBrain's own heading; its press chooses the left.
    const nextbrain = page.getByRole('group', { name: 'Also in NextBrain' });
    await userEvent.click(nextbrain.getByRole('option', { name: /right: In NextBrain\./ }).first());
    await vi.waitFor(() => expect(engine.model.state.selectedRegion?.id).toBe(cutOnly));
    expect(engine.model.settings.detail).toBe('nextbrain');
    expect(engine.sections.state.cutAtlas).toBe('nextbrain');
    expect(engine.sections.active).toBe(true);
  });

  test('a region of a subcortical map is found, and revealed by that map’s colour and a cut', async () => {
    const cutOnly = 'nettekoven:left:m3';
    await boot();
    await userEvent.fill(page.getByRole('combobox', { name: 'Search regions' }), nameOf(cutOnly));
    await userEvent.click(
      page.getByRole('option', { name: /right: Under Cerebellar functions\./ }).first(),
    );
    await vi.waitFor(() => expect(engine.model.state.selectedRegion?.id).toBe(cutOnly));
    expect(engine.model.settings.surfaceColor).toBe('cerebellar');
    expect(engine.sections.state.cutAtlas).toBe('nettekoven');
    expect(engine.sections.active).toBe(true);
  });
});

describe('the explorers’ entry points', () => {
  test('a link to a function opens its profile through the Functions panel, which focuses its name', async () => {
    const id = domains.domains[0]!.id;
    await boot(`#tab=functions&function=${id}`);
    const title = detail().querySelector<HTMLElement>('[data-function-title]')!;
    await vi.waitFor(() => expect(document.activeElement).toBe(title));
    expect(detail().hidden).toBe(false);
  });

  test('a lesson opened from the Circuits list puts its stepper and its circuit in the location bar', async () => {
    const world = await boot();
    const circuit = world.circuits.all[0]!;
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    await userEvent.click(detailOrList('[data-circuit]'));
    await expect.element(page.getByRole('group', { name: 'Landmarks' })).toBeVisible();
    await expect
      .element(page.getByRole('navigation', { name: 'Breadcrumb' }))
      .toHaveTextContent(`Circuits ${circuit.name.en}`);
    // The whole route selects nothing until the reader opens the first landmark.
    expect(detail().querySelector('.region-detail')).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Start route' }));
    await expect
      .poll(() => detail().querySelector('.region-detail')?.getAttribute('data-landmark-selected'))
      .toBe('true');
  });

  test('a deficit’s profile sits above the selected region, which reads as a second subject', async () => {
    await boot();
    // Mapped on cortex as well, so the cortical region stays selectable.
    await app.ports.openDeficit('anosognosia');
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    const profile = detail().querySelector('.clinical-profile')!;
    const region = detail().querySelector('.region-detail')!;
    expect(profile.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.hasAttribute('data-under-profile')).toBe(true);
  });
});

describe('the Tracts panel’s MRI', () => {
  test('opens the Linked MRI from a pointer and from Enter, and Escape in it gives focus back', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Tracts' }));
    const opener = page.getByRole('button', { name: t('en', 'diffusion').mriOpen });

    await userEvent.click(opener);
    await vi.waitFor(() => expect(app.ports.mriOpen()).toBe(true));
    // Close takes focus on opening, so Escape is inside the docked MRI.
    await vi.waitFor(() => expect(document.activeElement?.closest('.mpr-dock')).not.toBeNull());
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(app.ports.mriOpen()).toBe(false));
    expect(document.activeElement).toBe(opener.element());

    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(app.ports.mriOpen()).toBe(true));
  });
});

describe('the phone sheet’s strip and its clear', () => {
  // The rails show the strip only for what their list is not showing, and a function, deficit or
  // lesson is held only in its own mode; the sheet's grip names it in front of every panel.
  beforeEach(() => page.viewport(390, 844));
  // A function's or deficit's list row has the same name; the strip is the first, in the sheet's grip.
  const strip = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const clear = () => page.getByRole('button', { name: t('en', 'inspector').clearSelection });

  test('an open function is named in the strip, and its clear closes it', async () => {
    const world = await boot();
    const id = domains.domains[0]!.id;
    await expect.element(clear()).not.toBeInTheDocument();
    await app.ports.openFunction(id);
    app.ports.back(); // the raised detail covers the grip's title
    flushSync();
    await expect.element(strip(domainName(domainRecord(domains, id)!, 'en'))).toBeVisible();
    await userEvent.click(clear());
    expect(world.view.current.selectedFunction).toBeNull();
    await expect.element(clear()).not.toBeInTheDocument();
  });

  test('an open deficit is named in the strip, and its clear closes it', async () => {
    const world = await boot();
    const deficit = world.clinical.grouped('', 'en')[0]!.deficits[0]!;
    await app.ports.openDeficit(deficit.id);
    app.ports.back();
    flushSync();
    await expect.element(strip(deficit.name.en)).toBeVisible();
    await userEvent.click(clear());
    expect(world.view.current.selectedDeficit).toBeNull();
    await expect.element(clear()).not.toBeInTheDocument();
  });

  test('a lesson is named in the strip, which offers no clear', async () => {
    const circuit = (await boot()).circuits.all[0]!;
    const world = await reboot(`#tab=circuits&circuit=${circuit.id}`);
    // A landmark names its region; with none selected the strip names the lesson.
    world.anatomy.selectRegion(null);
    flushSync();
    await expect.element(strip(circuit.name.en)).toBeVisible();
    await expect.element(clear()).not.toBeInTheDocument();
  });
});

describe('the location bar and the notice', () => {
  test('Back opens the collapsed group of the selected row, and keeps a search in front of the tree', async () => {
    const world = await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    const group = world.catalog.groups.find((entry) =>
      entry.rows.some((row) => row.region.id === REGION),
    )!;
    if (world.view.current.expanded.has(group.key)) app.session.toggleGroup(group.key);
    app.session.setQuery('gyrus');
    flushSync();
    const back = page.getByRole('button', { name: 'Back to Anatomy' });
    await userEvent.click(back);
    expect(world.view.current.query).toBe('gyrus');
    expect(world.view.current.expanded.has(group.key)).toBe(false);
    app.session.setQuery('');
    world.anatomy.selectRegion(null);
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    await userEvent.click(back);
    expect(world.view.current.expanded.has(group.key)).toBe(true);
    await expect
      .poll(() => document.activeElement?.closest('[role="row"]')?.getAttribute('aria-selected'))
      .toBe('true');
  });

  test('a deficit painting deep structures keeps its cortex opaque, and its profile hides it to show them', async () => {
    const world = await boot();
    await world.excursions.openDeficit('anosognosia');
    flushSync();
    expect(engine.model.settings.cortexOpacity).toBe(1);
    const { count } = world.excursions.beneath!;
    const copy = t('en', 'inspector');
    await userEvent.click(page.getByRole('button', { name: copy.showDeep(count) }));
    expect(engine.model.settings.cortexVisible).toBe(false);
    await userEvent.click(page.getByRole('button', { name: copy.showCortex }));
    expect(engine.model.settings.cortexVisible).toBe(true);
  });

  test('Restore previous view is offered once a function is opened from a scene, and not before', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    const restore = page.getByRole('button', { name: t('en', 'clinical').restore });
    await expect.element(restore).not.toBeInTheDocument();
    await app.ports.openFunction(domains.domains[0]!.id);
    await expect.element(restore).toBeVisible();
  });
});

describe('the keymap’s tree walk', () => {
  test('ArrowDown from outside the tree moves focus onto one of its rows', async () => {
    await boot();
    expect(document.activeElement).toBe(document.body);
    press('ArrowDown');
    expect(document.activeElement!.closest('[role="row"]')).not.toBeNull();
    expect(list().contains(document.activeElement)).toBe(true);
  });
});

describe('the phone sheet', () => {
  beforeEach(() => page.viewport(390, 844));
  const grip = () => page.getByRole('button', { name: `${nameOf(REGION)} L, left`, exact: true });
  const pressHandle = () =>
    userEvent.click(page.getByRole('button', { name: t('en', 'sheet').expand }));

  test('showing the list or the detail raises the sheet from peek, and the stage is told the room it has', async () => {
    const world = await boot();
    expect(sheet().dataset.detent).toBe('peek');
    app.ports.showList();
    expect(sheet().dataset.detent).toBe('half');
    const { visibleRect, hostSize } = app.stage;
    expect(visibleRect!.height).toBeLessThan(hostSize!.height);
    expect(visibleRect).toEqual(world.engine.camera.visibleRect);
  });

  test('at rest the sheet offers the search of the tab in front: a tap opens its list full, field in focus', async () => {
    await boot();
    const atRest = () => document.querySelector<HTMLButtonElement>('.sheet-search');
    await expect
      .element(page.getByRole('button', { name: 'Search regions', exact: true }))
      .toBeVisible();
    await userEvent.click(atRest()!);
    expect(sheet().dataset.detent).toBe('full');
    expect(list().hidden).toBe(false);
    expect(document.activeElement).toBe(
      page.getByRole('combobox', { name: 'Search regions' }).element(),
    );
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    app.ports.lowerSheet();
    flushSync();
    await expect
      .element(page.getByRole('button', { name: 'Search circuits and maps', exact: true }))
      .toBeVisible();
    await userEvent.click(atRest()!);
    expect(sheet().dataset.detent).toBe('full');
    expect(document.activeElement).toBe(
      page.getByRole('searchbox', { name: 'Search circuits and maps' }).element(),
    );
  });

  test.each(['fr', 'en'] as const)(
    'the empty Deficits prompt fits at 320 px in %s',
    async (lang) => {
      await page.viewport(320, 568);
      await boot(`#tab=deficits&lang=${lang}`);
      const { search } = t(lang, 'clinical');
      const button = page.getByRole('button', { name: search, exact: true });
      await expect.element(button).toBeVisible();
      const prompt = button.element().querySelector('.sheet-search-label')!;
      expect(prompt.textContent).toBe(search);
      expect(prompt.scrollWidth).toBeLessThanOrEqual(prompt.clientWidth);
      await userEvent.click(button);
      const field = page.getByRole('searchbox', { name: search, exact: true });
      await expect.element(field).toHaveFocus();
      await field.fill('aphasi');
      app.ports.lowerSheet();
      flushSync();
      await expect
        .element(page.getByRole('button', { name: `${search} (aphasi)`, exact: true }))
        .toHaveTextContent('aphasi');
    },
  );

  test('a region chosen from the search settles at half, where the model shows', async () => {
    await boot();
    await userEvent.click(document.querySelector('.sheet-search')!);
    const field = page.getByRole('combobox', { name: 'Search regions' });
    await field.fill(nameOf(REGION));
    await userEvent.click(page.getByRole('option').first());
    await vi.waitFor(() => expect(sheet().dataset.view).toBe('detail'));
    expect(sheet().dataset.detent).toBe('half');
  });

  test('a detail opened in a sheet the reader raised to full leaves it there', async () => {
    await boot();
    await userEvent.click(document.querySelector('.sheet-search')!);
    // Down to peek and up again by hand: the search no longer holds the sheet.
    for (const rest of ['peek', 'half', 'full']) {
      await userEvent.click(document.querySelector('.sheet-handle')!);
      expect(sheet().dataset.detent).toBe(rest);
    }
    app.ports.showDetail();
    expect(sheet().dataset.detent).toBe('full');
  });

  test('tapping the search field at half gives results the full sheet', async () => {
    await page.viewport(320, 568);
    await boot();
    await pressHandle();
    const field = page.getByRole('combobox', { name: 'Search regions' });
    expect(sheet().dataset.detent).toBe('half');
    await userEvent.click(field);
    expect(sheet().dataset.detent).toBe('full');
    expect(document.activeElement).toBe(field.element());
  });

  test('keyboard search expands on input, not while passing through the field', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    const field = page.getByRole('searchbox', { name: 'Search circuits and maps' });
    field.element().focus();
    expect(sheet().dataset.detent).toBe('half');
    await userEvent.keyboard('motor');
    expect(sheet().dataset.detent).toBe('full');
    await expect.element(field).toHaveValue('motor');
    expect(document.activeElement).toBe(field.element());
  });

  test('at 320×256 a slash search leaves a full row below the pinned field', async () => {
    await page.viewport(320, 256);
    await boot();
    await userEvent.keyboard('/');
    const field = page.getByRole('combobox', { name: 'Search regions' });
    await expect.element(field).toHaveFocus();
    expect(sheet().dataset.detent).toBe('full');
    expect(sheet().offsetWidth).toBe(276);
    await field.fill(nameOf(REGION));
    const option = () =>
      detailOrList('[role="option"][aria-selected="true"]').getBoundingClientRect();
    await expect.poll(() => option().bottom).toBeLessThanOrEqual(innerHeight);
    expect(option().top).toBeGreaterThanOrEqual(field.element().getBoundingClientRect().bottom);
    expect(document.activeElement).toBe(field.element());
  });

  test('a short Functions panel scrolls the field away to show a whole bilingual match', async () => {
    await page.viewport(320, 256);
    await boot('#tab=functions&lang=fr');
    await userEvent.keyboard('/');
    const field = page.getByRole('searchbox', { name: 'Rechercher une fonction' });
    await field.fill('working');
    const picker = detailOrList('.function-picker');
    const row = detailOrList('[data-function="working-memory"]');
    expect(picker.scrollTop).toBe(0);
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(row).toHaveFocus();
    const box = picker.getBoundingClientRect();
    expect(picker.scrollTop).toBeGreaterThan(0);
    expect(row.getBoundingClientRect().top).toBeGreaterThanOrEqual(box.top);
    expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 1);
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(field).toHaveFocus();
    await field.fill('langage');
    expect(picker.scrollTop).toBe(0);
  });

  test('a landscape search shows the French correction before any scrolling', async () => {
    await page.viewport(568, 320);
    await boot('#tab=functions&lang=fr');
    await userEvent.keyboard('/');
    const field = page.getByRole('searchbox', { name: 'Rechercher une fonction' });
    await field.fill('langauge');
    const suggestion = page.getByRole('button', { name: /Vouliez-vous dire/ });
    await expect.element(suggestion).toBeVisible();
    const picker = detailOrList('.function-picker');
    expect(picker.scrollTop).toBe(0);
    const box = suggestion.element().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(field.element().getBoundingClientRect().bottom);
    expect(box.bottom).toBeLessThanOrEqual(picker.getBoundingClientRect().bottom + 1);
  });

  test('the narrow rail keeps Anatomy search in view after clearing scrolled results', async () => {
    await page.viewport(568, 320);
    await boot('#lang=fr');
    app.ports.lowerSheet();
    const field = page.getByRole('combobox', { name: 'Rechercher des régions' });
    const input = field.element() as HTMLInputElement;
    const explorer = detailOrList('.explorer');
    for (const clear of ['escape', 'button', 'delete']) {
      await field.fill('a');
      await userEvent.keyboard('{ArrowDown>4/}');
      await expect.poll(() => explorer.scrollTop).toBeGreaterThan(0);
      if (clear === 'escape') await userEvent.keyboard('{Escape}');
      else if (clear === 'button') {
        await userEvent.click(page.getByRole('button', { name: 'Effacer la recherche' }));
      } else await field.fill('');
      await expect.element(field).toHaveFocus();
      await expect.poll(() => explorer.scrollTop).toBe(0);
      const box = input.getBoundingClientRect();
      const panel = explorer.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(panel.top);
      expect(box.bottom).toBeLessThanOrEqual(panel.bottom);
    }
  });

  test('a regular landscape search keeps the model controls in reach', async () => {
    await page.viewport(568, 320);
    await boot();
    await userEvent.keyboard('/');
    const field = page.getByRole('combobox', { name: 'Search regions' });
    await field.fill(nameOf(REGION));
    expect(sheet().dataset.detent).not.toBe('full');
    expect(document.activeElement).toBe(field.element());
  });

  test('the search shortcut opens the full portrait sheet and focuses the field', async () => {
    await boot();
    expect(sheet().dataset.detent).toBe('peek');
    await userEvent.keyboard('/');
    expect(sheet().dataset.detent).toBe('full');
    expect(document.activeElement).toBe(
      page.getByRole('combobox', { name: 'Search regions' }).element(),
    );
  });

  test('a short Tracts panel shows the first match below the input even with display settings open', async () => {
    await page.viewport(568, 320);
    await boot('#tab=diffusion');
    const field = page.getByRole('searchbox', { name: 'Search tracts' });
    await userEvent.click(page.getByText('Tract display'));
    const panel = detailOrList('.tracts');
    const settings = detailOrList('.tracts .settings');
    expect(settings.hasAttribute('open')).toBe(true);
    field.element().focus();
    panel.scrollTop = 0;
    await field.fill('cingul');
    const first = page.getByRole('button', { name: 'Cingulum', exact: true });
    await expect.element(first).toBeVisible();
    const frame = panel.getBoundingClientRect();
    const input = field.element().getBoundingClientRect();
    const row = first.element().getBoundingClientRect();
    expect(input.top).toBeGreaterThanOrEqual(frame.top);
    expect(row.top).toBeGreaterThanOrEqual(input.bottom);
    expect(row.bottom).toBeLessThanOrEqual(frame.bottom + 1);
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(first).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Escape}');
    await expect.element(field).toHaveFocus();
    expect(panel.scrollTop).toBe(0);
    expect(settings.hasAttribute('open')).toBe(true);
  });

  test('the seventh segment fits beside the first in a narrow fine-pointer rail', async () => {
    await page.viewport(568, 320);
    await boot('#tab=diffusion');
    app.ports.lowerSheet();
    const field = page.getByRole('searchbox', { name: 'Search tracts' });
    await field.fill('splenium');
    await userEvent.keyboard('{ArrowDown}');
    const keys = page.getByRole('checkbox', { name: /TractSeg segment/ }).elements();
    expect(keys).toHaveLength(7);
    const last = keys[6]!.getBoundingClientRect();
    expect(last.top).toBe(keys[0]!.getBoundingClientRect().top);
    expect(last.width).toBeGreaterThanOrEqual(28);
    expect(last.right).toBeLessThanOrEqual(detailOrList('.tracts').getBoundingClientRect().right);
    expect(last.bottom).toBeLessThanOrEqual(detailOrList('.tracts').getBoundingClientRect().bottom);
  });

  test('a collapsed tract search shows its filter and reopens it for editing', async () => {
    await boot();
    await userEvent.click(page.getByRole('tab', { name: 'Tracts' }));
    const field = page.getByRole('searchbox', { name: t('en', 'diffusion').search });
    await field.fill('cingulum');
    app.ports.lowerSheet();
    const resume = page.getByRole('button', { name: `${t('en', 'diffusion').search} (cingulum)` });
    await expect.element(resume).toBeVisible();
    await userEvent.click(resume);
    expect(document.activeElement).toBe(field.element());
    expect(sheet().dataset.detent).toBe('full');
    await field.fill('');
    app.ports.lowerSheet();
    expect(document.querySelector('.sheet-search')).toBeNull();
  });

  test('a held view is reframed where the sheet comes to rest', async () => {
    await boot();
    expect(app.world!.engine.camera.viewHeld).toBe(true);
    const before = cameraCalls('frameCurrent').length;
    await pressHandle();
    expect(cameraCalls('frameCurrent')).toHaveLength(before + 1);
  });

  test('the sheet’s first report, before the start has framed the camera, keeps no framing', async () => {
    // The real camera starts released, which the fake's held opening view stands in for here.
    engine.camera.orbitBy({ azimuth: 0.1 });
    await boot();
    expect(cameraCalls('setChromeInsets').length).toBeGreaterThan(0);
    expect(cameraCalls('keepFraming')).toEqual([]);
  });

  test('a framing of the reader’s own keeps the size the room had before the sheet moved', async () => {
    const world = await boot();
    const { camera } = world.engine;
    camera.orbitBy({ azimuth: 0.1 });
    // The fit depends on the room, as the real camera's does, so before and after differ.
    vi.spyOn(camera, 'fittedDistance').mockImplementation(() => camera.visibleRect.height);
    const before = camera.fittedDistance();
    app.ports.showDetail();
    expect(camera.fittedDistance()).not.toBe(before);
    expect(cameraCalls('keepFraming').map(({ args }) => args[0])).toEqual([before]);
  });

  test('leaving the phone layout clears the sheet’s inset from the stage and the camera', async () => {
    await boot();
    await pressHandle();
    const stage = () => document.getElementById('viewport')!;
    await expect.poll(() => stage().style.getPropertyValue('--vis-bottom')).not.toBe('0px');
    await page.viewport(1280, 800);
    await expect.poll(() => stage().style.getPropertyValue('--vis-bottom')).toBe('0px');
    const insets = cameraCalls('setChromeInsets').at(-1)!.args[0];
    expect({ top: 0, right: 0, bottom: 0, left: 0, ...(insets as object) }).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
  });

  test('REGION-25 · a pick at peek names the region in the grip; picking it again raises the sheet', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(sheet().dataset.detent).toBe('peek');
    await expect.element(grip()).toBeVisible();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(sheet().dataset.detent).toBe('half');
    await expect
      .element(page.getByRole('heading', { level: 2, name: nameOf(REGION) }))
      .toBeVisible();
  });

  test('REGION-25 · a tap on the grip’s name raises the sheet to the region a pick named', async () => {
    await boot();
    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(sheet().dataset.detent).toBe('peek');
    await userEvent.click(grip());
    expect(sheet().dataset.detent).toBe('half');
    await expect
      .element(page.getByRole('heading', { level: 2, name: nameOf(REGION) }))
      .toBeVisible();
  });

  test('a function link and a lesson link keep the sheet at peek, as a pick does', async () => {
    const circuit = (await boot()).circuits.all[0]!;
    const landmark = circuit.steps[1]!.region;
    const atlas = landmark.split(':')[0];
    const functionId = domains.domains[0]!.id;

    await reboot(`#atlas=hcp-mmp&tab=functions&function=${functionId}`);
    expect(detail().hidden).toBe(false);
    expect(sheet().dataset.detent).toBe('peek');

    await reboot(`#atlas=${atlas}&region=${landmark}&tab=circuits&circuit=${circuit.id}&step=1`);
    expect(detail().hidden).toBe(false);
    expect(sheet().dataset.detent).toBe('peek');

    engine.emit('pick', { id: REGION, point: null });
    flushSync();
    expect(sheet().dataset.detent).toBe('peek');
  });

  test('two long French comparison choices fit above the bottom inset on a narrow rail', async () => {
    await page.viewport(568, 320);
    await boot('#tab=functions&lang=fr');
    await userEvent.click(detailOrList('.compare-toggle'));
    for (const id of ['language-comprehension', 'long-term-memory']) {
      await userEvent.click(detailOrList(`[data-function="${id}"]`));
    }
    const choices = detailOrList('.compare-choices');
    expect(choices.querySelectorAll('button')).toHaveLength(2);
    expect(choices.scrollHeight).toBe(choices.clientHeight);
    expect(choices.scrollWidth).toBe(choices.clientWidth);
    const footer = detailOrList('.compare-bar');
    const bar = footer.getBoundingClientRect();
    const picks = choices.getBoundingClientRect();
    expect(picks.top).toBeGreaterThanOrEqual(bar.top);
    expect(picks.bottom).toBeLessThanOrEqual(bar.bottom);
    for (const button of footer.querySelectorAll(':scope > button')) {
      const action = button.getBoundingClientRect();
      expect(action.left).toBeGreaterThanOrEqual(picks.right);
      expect(action.right).toBeLessThanOrEqual(bar.right);
      expect(action.top).toBeGreaterThanOrEqual(bar.top);
      expect(action.bottom).toBeLessThanOrEqual(bar.bottom);
    }
    expect(detailOrList('.function-picker').clientHeight).toBeGreaterThanOrEqual(44);
    expect(bar.bottom).toBeLessThanOrEqual(innerHeight);
  });

  test('the sheet’s containers carry the home-indicator padding once, not the panels inside them', async () => {
    await boot();
    const bottom = (element: Element) => parseFloat(getComputedStyle(element).paddingBottom);
    // A selection from the panel raises the sheet, which a pick at peek does not.
    app.world!.anatomy.selectRegion(REGION);
    flushSync();
    expect(bottom(detail())).toBeGreaterThan(0);
    expect(bottom(detailOrList('.detail-body'))).toBe(0);
    app.ports.back();
    flushSync();
    await userEvent.click(page.getByRole('tab', { name: 'Functions' }));
    expect(bottom(list())).toBeGreaterThan(0);
    expect(bottom(detailOrList('.functions > .function-picker > .browser'))).toBe(0);
  });
});
