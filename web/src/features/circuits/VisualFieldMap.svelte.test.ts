// The visual field map's switch for the named visual areas, on a small retinotopy record rather than the
// published manifest: off at first, what it says either way, and the agreement and source it brings.
import { afterEach, expect, test, vi } from 'vitest';
import { flushSync } from 'svelte';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { en as sweepEn } from '../../lib/core/i18n/areas/field-sweep.ts';
import { en as panelEn } from '../../lib/core/i18n/areas/visualFieldPanel.ts';
import { t } from '../../lib/core/i18n/index.ts';
import { parseVisualFieldTerritories } from '../../lib/core/learning/visual-field.ts';
import type { Language } from '../../lib/types/index.ts';
import type { ManifestAnatomy, Retinotopy } from '../../lib/types/manifest.ts';
import { expectAxeClean } from '../../lib/ui/a11y-test-support.ts';
import { createVisualFieldMapStore } from '../../lib/state/visual-field-map.svelte.ts';
import type { ViewStore } from '../../lib/state/view.svelte.ts';
import '../../styles/index.css';
import VisualFieldMap from './VisualFieldMap.svelte';
import { createVisualFieldExplorer } from './visual-field-explorer.svelte.ts';
import LazyPanel from './visual-field-panel-test-support.svelte';

const hemisphere = (wang: [number, number, number]) => ({
  area_mm2: { V1: 2235, V2: 2230, V3: 1745 },
  extrapolated_share: 0.408,
  agreement_dice: {
    V1: { 'hcp-mmp': 0.9, julich: 0.68, wang: wang[0] },
    V2: { 'hcp-mmp': 0.76, julich: 0.56, wang: wang[1] },
    V3: { 'hcp-mmp': 0.78, julich: 0.57, wang: wang[2] },
  },
});

const record: Retinotopy = {
  file: 'retinotopy.json',
  label: 'Predicted retinotopy (Benson template v4.0)',
  citation: 'https://doi.org/10.1167/18.13.23',
  method_citation: 'https://doi.org/10.1371/journal.pcbi.1003538',
  template_citation: 'https://doi.org/10.7554/eLife.40224',
  license: 'AGPL-3.0',
  attributes: { x: '_FIELD_X', y: '_FIELD_Y', sigma: '_PRF_SIGMA', area: '_VISUAL_AREA' },
  areas: [
    { code: 1, name: 'V1' },
    { code: 2, name: 'V2' },
    { code: 3, name: 'V3' },
  ],
  measured_eccentricity_deg: 8,
  maximum_eccentricity_deg: 90,
  hemispheres: { left: hemisphere([0.72, 0.68, 0.57]), right: hemisphere([0.72, 0.66, 0.6]) },
  method: 'Interpolated through the registered spheres.',
  visual_areas: {
    label: 'Visual areas (Wang et al. 2015 maximum-probability atlas)',
    citation: 'https://doi.org/10.1093/cercor/bhu277',
    license: 'CC BY 4.0',
    attribute: '_WANG_AREA',
    areas: [
      { code: 1, name: 'V1v' },
      { code: 15, name: 'LO1' },
    ],
    method: 'Nearest registered template vertex.',
  },
};

const territories = parseVisualFieldTerritories({
  areas: { V1: 1, V2: 2, V3: 3 },
  hemispheres: {
    left: { x: [2], y: [2], area: [1], mm2: [3] },
    right: { x: [-2], y: [2], area: [1], mm2: [4] },
  },
});

afterEach(() => cleanup());

function mount(
  lang: Language = 'en',
  dot = { x: 2, y: 2, radius: 1 },
  load: () => Promise<typeof territories> = async () => territories,
) {
  const current = {
    explorer: 'circuits',
    lang,
    hemisphere: 'both',
    lesson: { circuit: null, step: 0, visited: [], route: false, map: 'visual-field', dot },
  };
  const store = createVisualFieldMapStore({ moveDot: () => undefined });
  const model = createVisualFieldExplorer({
    view: { current } as unknown as Pick<ViewStore, 'current'>,
    excursions: { openMap: async () => undefined, showMapScene: async () => undefined },
    lesson: { moveDot: () => undefined },
    store,
    visualField: { territories: load, follow: () => undefined },
    retinotopy: record,
    tours: [],
    openTour: () => undefined,
  });
  render(VisualFieldMap, { props: { model } });
  flushSync();
  return store;
}

test('the dot announces a nonzero eccentricity close to fixation', () => {
  mount('en', { x: 0.03, y: 0, radius: 0.01 });
  const dot = page.getByRole('slider', { name: 'Dot', exact: true }).element();
  expect(dot.getAttribute('aria-valuenow')).toBe('0.03');
  expect(dot.getAttribute('aria-valuetext')).toContain('0.03° from fixation');
});

test('the dot handles plain and Shift arrows and leaves browser shortcuts and composition available', () => {
  mount();
  const dot = page.getByRole('slider', { name: panelEn.dot }).element();
  const arrow = (modifiers: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
      ...modifiers,
    });
    dot.dispatchEvent(event);
    return event.defaultPrevented;
  };
  for (const modifiers of [
    { altKey: true },
    { ctrlKey: true },
    { metaKey: true },
    { isComposing: true },
  ]) {
    expect(arrow(modifiers)).toBe(false);
  }
  expect(arrow({})).toBe(true);
  expect(arrow({ shiftKey: true })).toBe(true);
});

test('the areas start unnamed; the switch names them and brings their agreement and key', async () => {
  const store = mount();
  const copy = panelEn;
  await expect.element(page.getByRole('table', { name: copy.territory })).toBeVisible();
  const toggle = page.getByRole('switch', { name: copy.nameAreas });
  await expect.element(toggle).toHaveAttribute('aria-checked', 'false');
  await expect.element(page.getByText(copy.areasNote)).toBeVisible();
  expect(document.body.textContent).not.toContain(copy.legendOutlines);

  await userEvent.click(toggle);
  expect(store.areasNamed).toBe(true);
  await expect.element(toggle).toHaveAttribute('aria-checked', 'true');
  await expect
    .element(
      page.getByText(
        'In the left hemisphere, the atlas’s V1, V2 and V3 overlap the predicted ones at Dice 0.72, 0.68 and 0.57.',
      ),
    )
    .toBeVisible();
  await expect.element(page.getByText(copy.legendOutlines)).toBeVisible();
  await expectAxeClean();
});

test('the paper that fitted and tested the template is cited beside its error', () => {
  mount();
  const link = page.getByRole('link', {
    name: `${panelEn.template} ${t('en', 'link').newTab}`,
  });
  expect(link.element().getAttribute('href')).toBe('https://doi.org/10.7554/eLife.40224');
});

test('the atlas is cited among the sources, opening in a new tab', () => {
  mount();
  const copy = panelEn;
  const link = page.getByRole('link', { name: `${copy.areasSource} ${t('en', 'link').newTab}` });
  expect(link.element().getAttribute('href')).toBe('https://doi.org/10.1093/cercor/bhu277');
  expect(link.element().getAttribute('target')).toBe('_blank');
});

test('in French the agreement reads with decimal commas', async () => {
  const store = mount('fr');
  store.nameAreas(true);
  flushSync();
  await expect
    .element(
      page.getByText(
        'Dans l’hémisphère gauche, les V1, V2 et V3 de l’atlas recouvrent ceux prédits avec un Dice de 0,72, 0,68 et 0,57.',
      ),
    )
    .toBeVisible();
});

test('the reading at a clicked point names its visual area, alone beyond V1–V3', () => {
  const store = mount();
  const reading = () => document.querySelector('.note[aria-live="polite"]')!.textContent!.trim();
  store.read(
    { x: 3, y: 2, sigma: 0.6, area: 'V2', hemisphere: 'left' },
    { name: 'V2v', hemisphere: 'left' },
  );
  flushSync();
  expect(reading()).toMatch(/^Left V2: .*The dot now shows it\. Named area: V2v\.$/);
  store.read(null, { name: 'LO1', hemisphere: 'left' });
  flushSync();
  expect(reading()).toBe('Left LO1: the template predicts no visual field position here.');
  store.read(null, null);
  flushSync();
  expect(reading()).toBe(panelEn.readingNone);
});

test('on its first opening the panel is mounted before the map opens, so its title takes focus', async () => {
  const closed = { circuit: null, step: 0, visited: [], route: false };
  const current = $state({ explorer: 'circuits', lang: 'en', hemisphere: 'both', lesson: closed });
  const model = createVisualFieldExplorer({
    view: { current } as unknown as Pick<ViewStore, 'current'>,
    excursions: {
      openMap: async (dot) => {
        current.lesson = { ...closed, map: 'visual-field', dot } as typeof closed;
      },
      showMapScene: async () => undefined,
    },
    lesson: { moveDot: () => undefined },
    store: createVisualFieldMapStore({ moveDot: () => undefined }),
    visualField: { territories: async () => territories, follow: () => undefined },
    retinotopy: record,
    tours: [],
    openTour: () => undefined,
  });
  render(LazyPanel, { props: { model } });
  await model.openMap();
  expect(document.activeElement?.id).toBe('visual-field-title');
});

const coded = (code: string) => Object.assign(new Error(code), { code });

test('a territory download that failed offers Retry, which loads them; a newer deploy offers Reload', async () => {
  let calls = 0;
  mount('en', undefined, async () => {
    if (++calls === 1) throw new Error('offline');
    return territories;
  });
  await expect.element(page.getByRole('alert')).toHaveTextContent(panelEn.loadFailed);
  await userEvent.click(page.getByRole('button', { name: t('en', 'viewport').retry }));
  await expect.element(page.getByRole('table', { name: panelEn.territory })).toBeVisible();
  expect(calls).toBe(2);
  cleanup();
  mount('en', undefined, () => Promise.reject(coded('asset-updated')));
  await expect.element(page.getByRole('alert')).toHaveTextContent(t('en', 'errors').updated);
  await expect.element(page.getByRole('button', { name: t('en', 'errors').reload })).toBeVisible();
});

test('outlines that failed to load are said beside the switch, leave the key, and Retry asks again', async () => {
  const store = mount();
  store.nameAreas(true);
  store.failAreas(new Error('offline'));
  flushSync();
  await expect.element(page.getByRole('alert')).toHaveTextContent(panelEn.areasFailed);
  expect(document.body.textContent).not.toContain(panelEn.legendOutlines);
  await userEvent.click(page.getByRole('button', { name: t('en', 'viewport').retry }));
  expect(store.areasFailure).toBeNull();
  expect(store.areasNamed).toBe(true);
  await expect.element(page.getByText(panelEn.legendOutlines)).toBeVisible();
});

// The map on reactive view state with an anatomy, so it offers the sweep.
function mountSweep() {
  const dot = { x: 2, y: 2, radius: 1 };
  const current = $state({
    explorer: 'circuits',
    lang: 'en',
    hemisphere: 'both',
    lesson: { circuit: null, step: 0, visited: [], route: false, map: 'visual-field', dot },
  });
  const model = createVisualFieldExplorer({
    view: { current } as unknown as Pick<ViewStore, 'current'>,
    excursions: { openMap: async () => undefined, showMapScene: async () => undefined },
    lesson: { moveDot: () => undefined },
    store: createVisualFieldMapStore({ moveDot: () => undefined }),
    visualField: { territories: async () => territories, follow: () => undefined },
    retinotopy: record,
    anatomy: {
      id: 'cdmd',
      display_name: 'CDMD',
      source_url: 'https://example.org',
    } as ManifestAnatomy,
    tours: [],
    openTour: () => undefined,
  });
  render(VisualFieldMap, { props: { model } });
  return current;
}

test('compare dot positions pressed before a hemisphere is hidden stays shut when both return', async () => {
  const current = mountSweep();
  const sweep = page.getByRole('button', { name: panelEn.sweep });
  await expect.element(sweep).toBeVisible();
  (sweep.element() as HTMLElement).click();
  // A hemisphere is hidden while the dialog's chunk downloads.
  current.hemisphere = 'left';
  flushSync();
  await import('./FieldSweep.svelte');
  await new Promise((done) => setTimeout(done));
  current.hemisphere = 'both';
  flushSync();
  expect(document.querySelector('dialog[open]')).toBeNull();
  // A press with both hemispheres shown still opens it.
  await userEvent.click(sweep);
  await expect.poll(() => document.querySelector('dialog[open]')).not.toBeNull();
});

test('the sweep says when the HCP acknowledgement failed to load, and Retry fetches it', async () => {
  const fetches = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(Response.json({ hcpAcknowledgement: 'HCP credit line' }));
  try {
    mountSweep();
    await userEvent.click(page.getByRole('button', { name: panelEn.sweep }));
    await userEvent.click(page.getByText(sweepEn.notes));
    await expect.element(page.getByRole('alert')).toHaveTextContent(sweepEn.creditFailed);
    await userEvent.click(page.getByRole('button', { name: t('en', 'viewport').retry }));
    await expect.element(page.getByText('HCP credit line')).toBeVisible();
    expect(fetches).toHaveBeenCalledTimes(2);
  } finally {
    fetches.mockRestore();
  }
});

test('the sweep cites the paper that fitted and tested the template', async () => {
  mountSweep();
  await userEvent.click(page.getByRole('button', { name: panelEn.sweep }));
  await userEvent.click(page.getByText(sweepEn.notes));
  const link = page.getByRole('link', { name: /^Benson & Winawer \(2018\)/ });
  await expect.element(link).toHaveAttribute('href', record.template_citation);
});

test('the sweep writes its positions and areas in the app’s notation', async () => {
  mountSweep();
  await userEvent.click(page.getByRole('button', { name: panelEn.sweep }));
  await expect.poll(() => document.querySelector('dialog[open] .tick')).not.toBeNull();
  expect(document.querySelector('dialog[open] .tick')!.textContent).toBe('\u22128°');
});
