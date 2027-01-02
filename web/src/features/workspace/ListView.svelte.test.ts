// The workspace's lists composed as the app mounts them, over the fake engine and the published
// catalogues: a search in one tab offers the other tabs that find the same words and carries the
// words there.
import '../../styles/index.css'; // The page's styles: a hidden panel takes no focus, as in the app.
import { flushSync } from 'svelte';
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import circuitRecords from '../../../../data/circuits.yaml';
import { createShell, manifest } from '../../app/regions/shell-test-support.ts';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { CircuitData } from '../../lib/core/learning/catalog.ts';
import { sharedGroupNames } from '../../lib/core/panels/navigator.ts';
import { systemOptions } from '../anatomy/system-options.ts';
import type { Manifest } from '../../lib/types/index.ts';

// The index of published brains is a file of the site, which the test page does not serve.
vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));
// The system picker's walk of the regions, watched.
vi.mock('../anatomy/system-options.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../anatomy/system-options.ts')>();
  return { ...actual, systemOptions: vi.fn(actual.systemOptions) };
});

const shell = createShell();
afterEach(() => shell.close());

const state = () => shell.app.world!.view.current;
const focused = () => document.activeElement as HTMLInputElement;
const regionsField = () =>
  page.getByRole('combobox', { name: /^(Search regions|Rechercher des régions)$/ });

/** Types into a field the reader clicked. */
async function type(field: { element(): Element }, words: string) {
  (field.element() as HTMLElement).focus();
  await userEvent.keyboard(words);
}

test('the region table is offered for a subject folder, and not for a T1, whose figures are estimates', async () => {
  const scan = (cortex: NonNullable<Manifest['scan_statistics']>['cortex']): Manifest => ({
    ...manifest,
    // The fake regions carry no measurements, which the table requires.
    regions: manifest.regions.map((region) => ({
      ...region,
      centroid_ras_mm: [0, 0, 0],
      anchor_ras_mm: [0, 0, 0],
      surface_area_mm2: 1,
    })),
    scan_statistics: {
      file: 'scan.json',
      sha256: '',
      outside_tested: false,
      cortex,
      input_file: 'bert',
    },
  });
  const table = page.getByRole('button', { name: 'Download table as CSV' });
  /** Opens the tree's own About this data, where the table is offered. */
  const about = async () => {
    await page.getByText('About this data').first().click();
    await expect.element(page.getByText('Method and limits').first()).toBeVisible();
  };
  await loadTemplateCopy(SCAN_ANATOMY);
  await shell.open({ manifest: scan('subject') });
  await about();
  await expect.element(table).toBeVisible();
  const saved: string[] = [];
  const press = vi.spyOn(HTMLAnchorElement.prototype, 'click');
  onTestFinished(() => press.mockRestore());
  press.mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
  await table.click();
  await expect.poll(() => shell.announcer.textContent).toBe('Region table CSV downloaded.');
  expect(saved).toEqual([expect.stringMatching(/^planum-regions-cdmd-destrieux-.+\.csv$/)]);
  shell.close();
  await shell.open({ manifest: scan('fitted') });
  await about();
  await expect.element(table).not.toBeInTheDocument();
});

test('the MNI template’s region table gives its positions in MNI millimetres too', async () => {
  await loadTemplateCopy('mni152');
  const {
    field: _field,
    registration: _registration,
    ...space
  } = manifest.coordinate_spaces!.spaces[0]!;
  const template: Manifest = {
    ...manifest,
    regions: manifest.regions.map((region) => ({
      ...region,
      centroid_ras_mm: [-21.9, 11.3, -34.2],
      anchor_ras_mm: [-21.9, 11.3, -34.2],
      surface_area_mm2: 1,
      segmentation_volume_mm3: 1,
    })),
    coordinate_spaces: {
      ...manifest.coordinate_spaces!,
      spaces: [
        {
          ...space,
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
      ],
    },
  };
  await shell.open({ manifest: template });
  await page.getByText('About this data').first().click();
  const files: Blob[] = [];
  const url = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:regions';
  });
  const press = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  onTestFinished(() => {
    url.mockRestore();
    press.mockRestore();
  });
  await page.getByRole('button', { name: 'Download table as CSV' }).click();
  await expect.poll(() => files.length).toBe(1);
  const [header, row] = (await files[0]!.text()).split('\r\n');
  expect(header).toContain('centroid_mni152nlin2009casym_x_mm');
  expect(row).toContain(',-21.9,11.3,-34.2,');
});

test('an HCP-MMP region table carries the acknowledgement; while it cannot be downloaded none is saved, and Retry saves one', async () => {
  const measured: Manifest = {
    ...manifest,
    regions: manifest.regions.map((region) => ({
      ...region,
      centroid_ras_mm: [0, 0, 0],
      anchor_ras_mm: [0, 0, 0],
      surface_area_mm2: 1,
      segmentation_volume_mm3: 1,
    })),
  };
  await shell.open({ manifest: measured, hash: '#atlas=hcp-mmp' });
  expect(state().atlas).toBe('hcp-mmp');
  const files: Blob[] = [];
  const url = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    files.push(blob as Blob);
    return 'blob:regions';
  });
  const press = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  let served = false;
  const real = window.fetch;
  const fetch = vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
    if (!String(input).endsWith('references.json')) return real(input, init);
    return Promise.resolve(
      served
        ? Response.json({ hcpAcknowledgement: 'Data were provided by the HCP.' })
        : new Response(null, { status: 503 }),
    );
  });
  onTestFinished(() => {
    url.mockRestore();
    press.mockRestore();
    fetch.mockRestore();
  });
  await page.getByText('About this data').first().click();
  await page.getByRole('button', { name: 'Download table as CSV' }).click();
  const retry = page.getByRole('button', { name: 'Retry' });
  await expect.element(retry).toBeVisible();
  expect(shell.announcer.textContent).toMatch(/^Could not download the region table\./);
  expect(files).toEqual([]);
  served = true;
  await retry.click();
  await expect.poll(() => files.length).toBe(1);
  expect(await files[0]!.text()).toContain('Data were provided by the HCP.');
  await expect.element(retry).not.toBeInTheDocument();
});

test('with a classic scrollbar the rows and the search fields of every list end on one edge', async () => {
  // Headless Chromium draws no classic scrollbar: a border takes its 11 px from the scroller's content.
  const bar = document.head.appendChild(document.createElement('style'));
  bar.textContent =
    '#navigator :is(.tree-pane, .browser, .deficit-body, .body, .explorer[data-searching]) { border-right: 11px solid; }';
  onTestFinished(() => bar.remove());
  await shell.open();
  const right = (element: Element) => {
    const style = getComputedStyle(element);
    return element.getBoundingClientRect().right - parseFloat(style.paddingRight);
  };
  const shown = (selector: string) =>
    [...document.querySelectorAll('#navigator ' + selector)].find((e) => e.checkVisibility())!;
  for (const [tab, scroller, row] of [
    ['anatomy', '.tree-pane', '.anatomy-tree .group-count'],
    ['functions', '.browser', '.rows .function-row'],
    ['deficits', '.deficit-body', '.rows .row'],
    ['circuits', '.browser', '.circuit-choice'],
    ['diffusion', '.body', '.bundle'],
  ] as const) {
    await shell.app.world!.excursions.chooseMode(tab);
    flushSync();
    await expect.poll(() => shown(row), { message: tab }).toBeDefined();
    expect(getComputedStyle(shown(scroller)).borderRightWidth, tab).toBe('11px');
    const field = shown('input[type="search"]').getBoundingClientRect().right;
    expect(right(shown(row)), tab).toBeCloseTo(field, 0);
  }
  // Typing makes the whole explorer the scroller, and the field keeps its width.
  await shell.app.world!.excursions.chooseMode('anatomy');
  const before = regionsField().element().getBoundingClientRect().right;
  await type(regionsField(), 'gyrus');
  await expect.element(page.getByRole('option').first()).toBeVisible();
  expect(regionsField().element().getBoundingClientRect().right).toBe(before);
});

describe('from Anatomy', () => {
  test('a symptom is no region: Deficits is offered, said, and the words land in its search', async () => {
    await shell.open();
    await type(regionsField(), 'aphasia');
    const count = shell.app.world!.clinical.search('aphasia', 'en').length;
    await expect.element(page.getByText('No region matches “aphasia” in Destrieux')).toBeVisible();
    const deficits = page.getByRole('button', { name: `Show in Deficits, ${count} matches` });
    await expect.element(deficits).toBeVisible();
    expect(page.getByText(/Try another spelling/).elements()).toEqual([]);
    await expect
      .poll(() => shell.announcer.textContent)
      .toBe(`No region matches “aphasia” in Destrieux. ${count} matches in Deficits.`);

    await deficits.click();
    await expect.poll(() => state().explorer).toBe('deficits');
    expect(state().clinicalQuery).toBe('aphasia');
    expect(focused()).toBe(page.getByRole('searchbox', { name: 'Search deficits' }).element());
    expect(focused().value).toBe('aphasia');
    await expect.element(page.getByRole('button', { name: /^Aphasia/ }).first()).toBeVisible();
  });

  test('the arcuate nucleus is listed, and the arcuate fasciculus is offered in Tracts', async () => {
    await shell.open();
    await type(regionsField(), 'arcuate');
    await expect
      .element(page.getByRole('option', { name: /^Arcuate nucleus of hypothalamus, left/ }))
      .toBeVisible();
    const tracts = page.getByRole('button', { name: 'Show in Tracts, 2 matches' });
    await expect.element(tracts).toBeVisible();
    await tracts.click();
    await expect.poll(() => state().explorer).toBe('diffusion');
    expect(focused()).toBe(page.getByRole('searchbox', { name: 'Search tracts' }).element());
    expect(focused().value).toBe('arcuate');
    const shown = [...document.querySelectorAll('#native-tract-bundles section.bundle')]
      .filter((row) => row.checkVisibility())
      .map((row) => row.querySelector('.name')!.id);
    expect(shown).toEqual(['native-tract-row-af']);
  });

  test('SEARCH-3 · a cord region revealed from the search empties it once selected', async () => {
    await shell.open();
    await type(regionsField(), 'gracile');
    const option = page.getByRole('option', { name: /^Gracile fasciculus, left.*reveal/ });
    await expect.element(option).toBeVisible();
    await option.click();
    await expect
      .poll(() => shell.engine.model.state.selectedRegion?.id)
      .toBe('pam50:left:gracile-fasciculus');
    expect(state().query).toBe('');
  });

  test('SEARCH-3 · a cord region on screen leaves the query to its selection, which empties it', async () => {
    await shell.open();
    await shell.engine.model.setSpinalCordVisible(true);
    await type(regionsField(), 'gracile');
    const option = page.getByRole('option', { name: /^Gracile fasciculus, left and right/ });
    await expect.element(option).toBeVisible();
    await option.click();
    await expect
      .poll(() => shell.engine.model.state.selectedRegion?.id)
      .toBe('pam50:left:gracile-fasciculus');
    expect(state().query).toBe('');
  });

  test('in French, the French name finds the French catalogue', async () => {
    await shell.open({ hash: '#lang=fr' });
    await type(regionsField(), 'aphasie');
    const deficits = page.getByRole('button', {
      name: /^Afficher dans l’onglet Déficits, \d+ correspondances$/,
    });
    await expect.element(deficits).toBeVisible();
    await deficits.click();
    await expect.poll(() => state().explorer).toBe('deficits');
    expect(state().clinicalQuery).toBe('aphasie');
  });
});

describe('groups and other names', () => {
  test('“spinal cord” opens the hidden cord’s group in the tree and leaves it hidden', async () => {
    await shell.open();
    await type(regionsField(), 'spinal cord');
    await expect
      .element(page.getByRole('option', { name: 'Spinal cord, 34 regions' }))
      .toBeVisible();
    await userEvent.keyboard('{Enter}');
    const row = page.getByRole('row', { name: 'Spinal cord, 34 regions', exact: true });
    await expect.element(row).toHaveFocus();
    expect(row.element().getAttribute('aria-expanded')).toBe('true');
    expect(state().query).toBe('');
    expect(state().spinalCordVisible).toBe(false);
    expect(state().selectedRegion).toBeNull();
  });

  test('a group of the tree is counted for the other tabs, and said as a group', async () => {
    await shell.open({ hash: '#tab=diffusion' });
    await type(page.getByRole('searchbox', { name: 'Search tracts' }), 'frontal lobe');
    await expect
      .poll(() => shell.announcer.textContent)
      .toContain('Anatomy: 1 group matches “frontal lobe”.');
    // The empty list speaks for its own tab, under the line that offers another.
    await expect.element(page.getByText('No match for “frontal lobe” in Tracts')).toBeVisible();
    await page.getByRole('button', { name: 'Show in Anatomy, 1 match' }).click();
    await expect.element(page.getByRole('option', { name: 'Frontal, 38 regions' })).toBeVisible();
  });

  test('“retinotopy” is offered in Circuits, where the map says why it is listed', async () => {
    await shell.open();
    await type(regionsField(), 'retinotopy');
    await page.getByRole('button', { name: 'Show in Circuits, 1 match' }).click();
    await expect
      .element(page.getByRole('button', { name: /^Visual field map Retinotopy/ }))
      .toBeVisible();
  });

  test('“default mode network” offers Schaefer’s parcels from another atlas', async () => {
    await shell.open();
    await type(regionsField(), 'default mode network');
    await expect
      .element(page.getByRole('option', { name: /^Striatum · Default mode/ }))
      .toBeVisible();
    await expect.element(page.getByRole('button', { name: /^Switch to Schaefer/ })).toBeVisible();
  });
});

describe('from the other lists', () => {
  test('Tracts offers the regions of the same name, and the words land in the region search', async () => {
    await shell.open({ hash: '#tab=diffusion' });
    await type(page.getByRole('searchbox', { name: 'Search tracts' }), 'arcuate');
    const bridge = page.getByRole('button', { name: 'Show in Anatomy, 2 matches' });
    await expect.element(bridge).toBeVisible();
    await expect
      .poll(() => shell.announcer.textContent)
      .toBe(
        '2 tract bundles. Anatomy: 2 regions match “arcuate”. Circuits: 1 guided circuit matches “arcuate”.',
      );
    await bridge.click();
    await expect.poll(() => state().explorer).toBe('anatomy');
    expect(focused()).toBe(regionsField().element());
    expect(focused().value).toBe('arcuate');
    await expect
      .element(page.getByRole('option', { name: /^Arcuate nucleus of hypothalamus, left/ }))
      .toBeVisible();
  });

  test('names in Anatomy that are only spelt like the words are not counted as matches', async () => {
    await shell.open({ hash: '#tab=diffusion' });
    const field = page.getByRole('searchbox', { name: 'Search tracts' });
    const anatomy = page.getByRole('button', { name: /^Show in Anatomy/ });
    await type(field, 'thalamus');
    await expect.element(anatomy).toBeVisible();
    await field.fill('thalamsu');
    await expect.element(page.getByText(/^No match for “thalamsu”/).first()).toBeVisible();
    await expect.element(anatomy).not.toBeInTheDocument();
  });

  test('Deficits lists every other tab that finds the words, in tab order', async () => {
    await shell.open({ hash: '#tab=deficits' });
    await type(page.getByRole('searchbox', { name: 'Search deficits' }), 'corticospinal');
    await expect
      .element(page.getByRole('button', { name: 'Show in Anatomy, 4 matches' }))
      .toBeVisible();
    const offered = [...document.querySelectorAll('#navigator .other-tabs button')]
      .filter((button) => button.checkVisibility())
      .map((button) => button.getAttribute('aria-label'));
    expect(offered).toEqual([
      'Show in Anatomy, 4 matches',
      'Show in Circuits, 1 match',
      'Show in Tracts, 2 matches',
    ]);
  });

  test('Circuits receives the bridged search and offers the named circuit', async () => {
    // Each circuit under a heading with the words, or with them in its name, route or a landmark.
    const { groups, circuits } = circuitRecords as unknown as CircuitData;
    const named = (text: { en: string }) => /basal ganglia/i.test(text.en);
    const headed = groups.filter(({ name }) => named(name)).map(({ id }) => id);
    const count = circuits.filter(
      ({ group, name, route, steps }) =>
        headed.includes(group) || [name, route, ...steps.map((step) => step.name)].some(named),
    ).length;
    await shell.open({ hash: '#tab=deficits' });
    await type(page.getByRole('searchbox', { name: 'Search deficits' }), 'basal ganglia');
    await page.getByRole('button', { name: `Show in Circuits, ${count} matches` }).click();
    await expect.poll(() => state().explorer).toBe('circuits');
    const search = page.getByRole('searchbox', { name: 'Search circuits and maps' });
    expect(focused()).toBe(search.element());
    expect(focused().value).toBe('basal ganglia');
    await expect
      .element(page.getByRole('button', { name: /^Basal ganglia motor loops/ }))
      .toBeVisible();
    expect(state().lesson.circuit).toBeNull();
  });

  test('a map found from Functions is counted as a map and still present on arrival', async () => {
    await shell.open({ hash: '#tab=functions' });
    await type(page.getByRole('searchbox', { name: 'Search functions' }), 'visual field map');
    await expect
      .poll(() => shell.announcer.textContent)
      .toContain('Circuits: 1 map matches “visual field map”');
    await page.getByRole('button', { name: 'Show in Circuits, 1 match' }).click();
    const field = page.getByRole('searchbox', { name: 'Search circuits and maps' });
    await expect.element(field).toHaveFocus();
    expect(focused().value).toBe('visual field map');
    await expect
      .element(page.getByRole('button', { name: /^Visual field map Visual field/ }))
      .toBeVisible();
  });

  test('slash returns from a circuit overview to the list and focuses its search', async () => {
    await shell.open({ hash: '#tab=circuits' });
    const search = page.getByRole('searchbox', { name: 'Search circuits and maps' });
    await expect.element(search).toBeVisible();
    await type(search, 'left dorsal lateral geniculate nucleus');
    await userEvent.keyboard('{Enter}{Enter}');
    await expect.element(page.getByRole('button', { name: 'Start route' })).toBeVisible();
    await userEvent.keyboard('/');
    expect(focused()).toBe(search.element());
    expect(focused().value).toBe('left dorsal lateral geniculate nucleus');
    expect(focused().selectionStart).toBe(0);
    expect(focused().selectionEnd).toBe(focused().value.length);
  });

  test('Functions offers Deficits as before, now with focus in its search', async () => {
    await shell.open({ hash: '#tab=functions' });
    await type(page.getByRole('searchbox', { name: 'Search functions' }), 'aphasia');
    await page.getByRole('button', { name: /^Show in Deficits, \d+ matches$/ }).click();
    await expect.poll(() => state().explorer).toBe('deficits');
    expect(focused()).toBe(page.getByRole('searchbox', { name: 'Search deficits' }).element());
  });
});

describe('a new view', () => {
  /** Draws the cut the changes below move. */
  async function drawCut() {
    await shell.engine.sections.setMode('axial');
    flushSync();
  }

  /** A camera preset, a selection and a moved cut, each a new view, with `walked` checked after each. */
  function viewChanges(walked: (change: string) => void) {
    const { engine } = shell;
    const [first, second] = engine.model.manifest.regions.filter(
      (region) => region.kind !== 'non-region' && engine.model.canSelect(region),
    );
    const [low, high] = engine.sections.offsetRange;
    const quarter = (high - low) / 4;
    const changes: Array<[string, () => void]> = [
      [
        'camera preset',
        () => shell.app.session.setView(state().view === 'left' ? 'oblique' : 'left'),
      ],
      [
        'selection',
        () => engine.model.select((state().selectedRegion?.id === first!.id ? second : first)!.id),
      ],
      [
        'cut position',
        () =>
          engine.sections.setOffset(
            engine.sections.offset > (low + high) / 2 ? low + quarter : high - quarter,
          ),
      ],
    ];
    for (const [change, act] of changes) {
      const before = state();
      act();
      flushSync();
      expect(state(), change).not.toBe(before);
      walked(change);
    }
  }

  test('the system picker walks no region on a camera preset, a selection or a moved cut; a hidden region or the language builds it again', async () => {
    await shell.open();
    const world = shell.app.world!;
    await world.anatomy.toggleInternalAnatomy();
    await drawCut();
    const picker = page.getByRole('combobox', { name: 'System' });
    await expect.element(picker).toBeVisible();
    const select = picker.element() as HTMLSelectElement;
    const groups = vi.spyOn(world.regions, 'groups');
    const options = vi.mocked(systemOptions);
    /** The picker's walks since the last call: the groups' and its options'. */
    const walks = () => {
      const made = [groups.mock.calls.length, options.mock.calls.length];
      groups.mockClear();
      options.mockClear();
      return made;
    };
    const listed = () => [...select.options].slice(1).map((option) => option.text);
    /** The systems as the picker listed them on every change before, for the engine's settings. */
    const expected = () => {
      const { detail, lang } = state();
      const everySystem = world.regions.groups({
        ...shell.engine.model.settings,
        internalSystem: null,
        lang,
      });
      const shared = sharedGroupNames(everySystem);
      const labels = systemOptions(shell.engine.model.manifest.regions, detail, lang, shared);
      walks();
      return labels.map((option) => option.label);
    };
    expect(listed()).toEqual(expected());
    const english = listed();
    walks();

    viewChanges((change) => {
      expect(select.isConnected, change).toBe(true);
      expect(walks(), change).toEqual([0, 0]);
      expect(listed(), change).toEqual(english);
    });

    // A hidden structure is a setting the list reads: the picker is built again, to the same systems.
    const hidden = shell.engine.model.manifest.regions.find(
      (region) =>
        region.kind === 'structure' &&
        region.id !== state().selectedRegion?.id &&
        shell.engine.model.canSelect(region),
    )!;
    shell.engine.model.hideRegions([hidden.id]);
    flushSync();
    expect(walks()).toEqual([1, 1]);
    expect(listed()).toEqual(english);

    shell.app.session.setLang('fr');
    flushSync();
    expect(walks()).toEqual([1, 1]);
    expect(listed()).toEqual(expected());
    expect(listed()).not.toEqual(english);
    shell.app.session.setView('oblique');
    flushSync();
    expect(walks()).toEqual([0, 0]);
  });

  test('a search held in Anatomy or counted for another tab is not run again on a camera preset, a selection or a moved cut', async () => {
    await shell.open();
    await drawCut();
    const search = vi.spyOn(shell.app.world!.regions, 'search');
    await type(regionsField(), 'putamen');
    await expect
      .element(page.getByRole('option', { name: /^Putamen, left/ }).first())
      .toBeVisible();
    search.mockClear();
    viewChanges((change) => expect(search, `Anatomy, ${change}`).not.toHaveBeenCalled());

    // A region is selected, so Functions opens on its list.
    await page.getByRole('tab', { name: 'Functions' }).click();
    await type(page.getByRole('searchbox', { name: 'Search functions' }), 'aphasia');
    await expect
      .element(page.getByRole('button', { name: /^Show in Deficits, \d+ matches$/ }))
      .toBeVisible();
    // The Functions list counted the regions the words name, for its way on to Anatomy.
    expect(search.mock.calls.at(-1)).toEqual([
      'aphasia',
      expect.objectContaining({ lang: 'en' }),
      Infinity,
    ]);
    search.mockClear();
    viewChanges((change) => expect(search, `Functions, ${change}`).not.toHaveBeenCalled());

    // The language finds other names: both searches run again.
    shell.app.session.setLang('fr');
    flushSync();
    expect(search.mock.calls.map(([words]) => words).sort()).toEqual(['aphasia', 'putamen']);
  });
});
