import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { withoutBuild } from '../../lib/core/csv-test-support.ts';
import * as neurovaultWords from '../../lib/core/i18n/areas/neurovault.ts';
import * as overlayPopover from '../../lib/core/i18n/areas/overlayPopover.ts';
import * as overlayTable from '../../lib/core/i18n/areas/overlayTable.ts';
import { loadTemplateCopy, scanCopy, t, templateCopy } from '../../lib/core/i18n/index.ts';
import type { Cluster } from '../../lib/core/user-map/clusters.ts';
import type { MapSummary } from '../../lib/core/user-map/display.ts';
import { invertField } from '../../lib/core/user-map/inverse-field.ts';
import { MapFileError } from '../../lib/core/user-map/map-file-error.ts';
import type { MapRegionTable } from '../../lib/core/user-map/region-table.ts';
import { createFakeUserMap } from '../../lib/engine/fake/user-map.ts';
import { createUserMapStore } from '../../lib/state/user-map.svelte.ts';
import type { CoordinateField, CoordinateSpaces } from '../../lib/types/index.ts';
import OverlayPopover from './OverlayPopover.svelte';

const fr = { ...t('fr', 'overlay'), ...overlayPopover.fr };
const nv = neurovaultWords.fr;
// toHaveTextContent folds every space, U+202F included, into a plain one; fold the expectation alike.
const said = (text: string) => text.replace(/\s+/g, ' ');
const summary: MapSummary = {
  shape: [97, 115, 97],
  voxelMm: [2, 2, 2],
  range: [-5.2, 7.8],
  binary: false,
  intent: 5,
  description: '',
  volumes: 1,
  secondsPerVolume: null,
  cortexCovered: 0.99,
};
const spaces = {
  spaces: [{ id: 'mni', label: 'MNI', description: '' }],
  unstated: { reads_as: 'mni', alternatives: [] },
} as unknown as CoordinateSpaces;

beforeEach(() => {
  // A headed browser opens the system's file dialog, which stays open and blocks full screen in later tests.
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The popover over a first map read with `result`; that map, the maps and their fake engine. */
async function opened(
  result: MapSummary | Error,
  table?: (threshold: number) => Cluster[],
  published: CoordinateSpaces = spaces,
  regionTables?: () => Promise<MapRegionTable>,
  scan?: string,
) {
  const engines = createFakeUserMap(true, table, undefined, undefined, regionTables);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: maps,
    spaces: published,
    scan,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  const map = maps.maps[0]!;
  const reading = map.open(new File([new Uint8Array(4)], 'zstat1.nii'));
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(result);
  await reading;
  return Object.assign(map, { maps, engines });
}

/** Give the popover's file input a file, as choosing one in the system dialog does. */
function choose(name: string) {
  const input = document.querySelector<HTMLInputElement>('.overlay input[type=file]')!;
  const files = new DataTransfer();
  files.items.add(new File([new Uint8Array(4)], name));
  input.files = files.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** neurovault.org, answering every image, or as a browser sees it for a number it does not have. */
function neurovault(missing = false, file = 'faces.nii.gz') {
  const fetched = vi.fn(async (url: string) => {
    if (missing) throw new TypeError('Failed to fetch');
    if (!url.includes('/api/')) return new Response(new Uint8Array(4));
    return Response.json({
      name: 'Faces > maisons',
      file: `http://neurovault.org/media/images/457/${file}`,
      file_size: 4,
      map_type: 'T map',
      target_template_image: 'GenericMNI',
      not_mni: false,
    });
  });
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

/** The empty popover with the NeuroVault form unfolded. */
async function form() {
  const engines = createFakeUserMap(true);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, { map: maps, spaces, lang: 'fr', onPlace() {}, onFound() {} });
  await userEvent.click(page.getByText(nv.open));
  const field = page.getByLabelText(nv.field);
  return { engines, maps, field };
}

test('NVLT-20 · a NeuroVault image opens from its address, asks for its threshold and links its page', async () => {
  const fetched = neurovault();
  const { engines, maps, field } = await form();
  await userEvent.fill(field, 'https://neurovault.org/images/3155/');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  expect(String(fetched.mock.calls[0]![0])).toContain('/api/images/3155/');
  engines.maps[0]!.settle(summary);
  await expect.element(page.getByLabelText(fr.threshold)).toHaveFocus();
  await expect.element(page.getByText('Faces > maisons')).toBeVisible();
  await expect
    .element(page.getByRole('link', { name: /^NeuroVault 3155/ }))
    .toHaveAttribute('href', 'https://neurovault.org/images/3155/');
  // The next goes beside it, then over the one shown once both slots are taken.
  await expect.element(field).toHaveValue('');
  await userEvent.fill(field, '3156');
  await userEvent.click(page.getByRole('button', { name: nv.add, exact: true }));
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle(summary);
  await expect.element(page.getByRole('button', { name: nv.replace })).toBeEnabled();
  expect(maps.linked.map(({ image }) => image)).toEqual([3155, 3156]);
});

test('NVLT-26 · an image whose file name gives another space says so, as a file does', async () => {
  neurovault(false, 'space-MNI152NLin6Asym_stat-t_statmap.nii.gz');
  const { engines, field } = await form();
  await userEvent.fill(field, '3155');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(summary);
  await expect
    .element(page.getByText(overlayTable.fr.nameSays('MNI152NLin6Asym', 'MNI')))
    .toBeVisible();
});

test('NVLT-21 · text that names no image is refused in place, and nothing is asked of NeuroVault', async () => {
  const fetched = neurovault();
  const { field } = await form();
  await userEvent.fill(field, 'main gauche');
  await userEvent.click(page.getByRole('button', { name: nv.submit, exact: true }));
  await expect.element(page.getByRole('alert')).toHaveTextContent(said(nv.unreadable));
  await expect.element(field).toHaveAttribute('aria-invalid', 'true');
  expect(fetched).not.toHaveBeenCalled();
  await userEvent.type(field, '1');
  await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
});

test('NVLT-22 · a number NeuroVault does not have is said, kept to correct, and can be removed', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  neurovault(true);
  const { maps, field } = await form();
  await userEvent.fill(field, '999999999');
  await userEvent.keyboard('{Enter}');
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('NeuroVault 999999999')} ${fr.reasons.noImage}`));
  await expect.element(field).toHaveValue('999999999');
  expect(maps.linked).toHaveLength(1);
  await userEvent.click(page.getByRole('button', { name: fr.remove }));
  expect(maps.linked).toEqual([]);
});

test('Remove hands focus to the button that chooses another file', async () => {
  await opened(summary);
  const remove = page.getByRole('button', { name: fr.remove });
  await userEvent.click(remove);
  await expect.element(page.getByRole('button', { name: fr.choose })).toHaveFocus();
});

test('links its methods page, which it says is in English', async () => {
  await opened(summary);
  const methods = page.getByRole('link', {
    name: 'Méthode et limites (en anglais) (s’ouvre dans un nouvel onglet)',
    exact: true,
  });
  await expect.element(methods).toHaveAttribute('href', '/docs/features/overlays.html');
  await expect.element(methods).toHaveAttribute('hreflang', 'en');
});

test('a file that cannot be read is explained in French', async () => {
  await opened(new MapFileError('tooManyVolumes', [300, 61]));
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('zstat1.nii')} ${fr.reasons.tooManyVolumes(300, 61)}`));
});

test('an unexpected failure is said in French and left in the console', async () => {
  await opened(new Error('No inverted field or cortex for mni.'));
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('zstat1.nii')} ${fr.unexpected}`));
});

test('a template field that could not be downloaded asks for the connection, in French', async () => {
  await opened(new AssetError('asset-fetch', 'Asset request failed: HTTP 503'));
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('zstat1.nii')} ${t('fr', 'errors').download}`));
});

test('a series offers its volumes by time, and plays once it is drawn', async () => {
  const map = await opened({ ...summary, volumes: 20, secondsPerVolume: 1.5 });
  const slider = page.getByRole('slider', { name: fr.volume });
  await expect.element(slider).toHaveAttribute('aria-valuetext', fr.volumeOf('1', '20', '0 s'));
  const play = page.getByRole('button', { name: fr.play });
  await expect.element(play).toBeDisabled();
  await userEvent.type(page.getByLabelText(fr.threshold), '3');
  await expect.element(play).toBeEnabled();
  await userEvent.click(play);
  expect(map.playing).toBe(true);
  await userEvent.click(page.getByRole('button', { name: fr.pause }));
  expect(map.playing).toBe(false);
  map.setVolume(4);
  await expect.element(slider).toHaveAttribute('aria-valuetext', fr.volumeOf('5', '20', '6 s'));
});

test('Download region table saves every region’s values as CSV, saying so while the regions are read', async () => {
  const words = overlayTable.fr;
  let made!: (table: MapRegionTable) => void;
  await opened(
    { ...summary, volumes: 2, secondsPerVolume: 1.5 },
    undefined,
    spaces,
    () => new Promise((resolve) => (made = resolve)),
  );
  await expect.element(page.getByText(words.hint(true), { exact: false })).toBeVisible();
  const saved: { name: string; text: Promise<string> }[] = [];
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    saved.push({ name: this.download, text: fetch(this.href).then((file) => file.text()) });
  };
  try {
    const button = page.getByRole('button', { name: words.download });
    await userEvent.click(button);
    await expect.element(page.getByRole('status')).toHaveTextContent(words.loading);
    await expect.element(button).toHaveAttribute('aria-disabled', 'true');
    made({
      anatomy: 'cdmd',
      atlas: 'hcp-mmp',
      regions: [
        { id: 'v1', label: 'L V1 ROI', hemisphere: 'left', kind: 'cortex', atlas: 'hcp-mmp' },
      ],
      table: {
        volumes: 2,
        points: Uint32Array.of(4),
        counts: Uint32Array.of(4, 4),
        means: Float64Array.of(1.5, 2.5),
        spread: null,
      },
    });
    await expect
      .poll(() => saved.map(({ name }) => name))
      .toEqual(['planum-map-regions-hcp-mmp-zstat1.csv']);
  } finally {
    HTMLAnchorElement.prototype.click = click;
  }
  // The map's title, its file, its space and its repetition time name every row.
  expect(withoutBuild(await saved[0]!.text).split('\r\n')[1]).toBe(
    'hcp-mmp,left,L V1 ROI,,,4,4,1,,cdmd,z,unstated,mni,zstat1,zstat1.nii,1.5,1.5,2.5',
  );
  await expect.element(page.getByRole('status')).not.toBeInTheDocument();
});

test('a title replaces the file’s name in both tables, and a NeuroVault image keeps its number', async () => {
  neurovault();
  const peak = { id: 1, sign: 1, voxels: 10, sizeMm3: 80, peaks: [{ mm: [1, 2, 3], value: 6 }] };
  const map = await opened(
    summary,
    () => [peak as Cluster],
    spaces,
    async () => ({
      anatomy: 'cdmd',
      atlas: 'hcp-mmp',
      regions: [
        { id: 'v1', label: 'L V1 ROI', hemisphere: 'left', kind: 'cortex', atlas: 'hcp-mmp' },
      ],
      table: {
        volumes: 1,
        points: Uint32Array.of(4),
        counts: Uint32Array.of(4),
        means: Float64Array.of(1.5),
        spread: { sd: Float64Array.of(1), median: Float64Array.of(1) },
      },
    }),
  );
  const saved: Promise<string>[] = [];
  // The blob itself: fetch answers as NeuroVault here.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    saved.push((blob as Blob).text());
    return 'blob:saved';
  });
  /** The title and file columns, which both tables end with. */
  const named = async () => {
    map.setSettings({ ...map.settings, threshold: 3 });
    const before = saved.length;
    await userEvent.click(page.getByRole('button', { name: fr.download }));
    await userEvent.click(page.getByRole('button', { name: overlayTable.fr.download }));
    await expect.poll(() => saved.length).toBe(before + 2);
    const tables = await Promise.all(saved.slice(before));
    return tables.map((csv) => withoutBuild(csv).split('\r\n')[1]!.split(',').slice(-2));
  };
  expect(await named()).toEqual(Array(2).fill(['zstat1', 'zstat1.nii']));
  map.setTitle('Case 1');
  expect(await named()).toEqual(Array(2).fill(['Case 1', '']));

  const image = { threshold: 3, max: null, space: null, colours: null, opacity: 1, minVoxels: 0 };
  const reading = map.open({ image: 3155, ...image });
  await expect.poll(() => map.engines.maps[0]!.loading).toBe(true);
  map.engines.maps[0]!.settle(summary);
  await reading;
  map.setTitle('Case 2');
  expect(await named()).toEqual(Array(2).fill(['Case 2', 'NeuroVault 3155']));
});

test('a region table that could not be made is announced', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await opened(summary, undefined, spaces, () => Promise.reject(new Error('The worker stopped.')));
  await expect.element(page.getByText(overlayTable.fr.hint(false), { exact: false })).toBeVisible();
  await userEvent.click(page.getByRole('button', { name: overlayTable.fr.download }));
  await expect.element(page.getByRole('alert')).toHaveTextContent(overlayTable.fr.failed);
});

test('a single map has no volume control', async () => {
  await opened(summary);
  await expect.element(page.getByRole('slider', { name: fr.volume })).not.toBeInTheDocument();
});

test('what is adjusted while looking comes first; what is set once folds under a line naming it', async () => {
  const map = await opened(summary);
  const at = (locator: { element: () => Element }) => locator.element();
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const show = at(page.getByRole('switch', { name: fr.show }));
  const threshold = at(page.getByLabelText(fr.threshold, { exact: true }));
  const opacity = at(page.getByRole('slider', { name: fr.opacity }));
  const settings = at(page.getByText(fr.settings, { exact: true })).closest('details')!;
  expect([
    follows(show, threshold),
    follows(threshold, opacity),
    follows(opacity, settings),
  ]).toEqual([true, true, true]);
  expect(settings.open).toBe(false);
  for (const label of [fr.space, fr.title, fr.statistic, fr.minVoxels, fr.surface]) {
    expect(settings.contains(at(page.getByLabelText(label, { exact: true }))), label).toBe(true);
  }
  const unstated = t('fr', 'coordinate').unstated;
  // The file's intent says z.
  const line = page.getByText(fr.settingsLine(unstated, 'z', fr.everyCluster, 'piale'));
  await expect.element(line).toBeVisible();

  // The line follows what is chosen, and gives way to the fields while they are open.
  map.setStatistic(null);
  map.setMinVoxels(10);
  const changed = fr.settingsLine(unstated, fr.value, fr.captionMinVoxels('10'), 'piale');
  await expect.element(page.getByText(changed)).toBeVisible();
  await userEvent.click(page.getByText(fr.settings, { exact: true }));
  await expect.element(page.getByLabelText(fr.space, { exact: true })).toBeVisible();
  await expect.element(page.getByText(changed)).not.toBeInTheDocument();
});

test('FUNC-60 · a second map is added on top, chosen by name, and the one under can be drawn on top', async () => {
  const { maps, engines } = await opened(summary);
  await expect.element(page.getByRole('radiogroup', { name: fr.maps })).not.toBeInTheDocument();
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  choose('mask.nii');
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle({ ...summary, range: [0, 1], binary: true });
  const group = page.getByRole('radiogroup', { name: fr.maps });
  await expect.element(group.getByRole('radio', { name: 'mask' })).toBeChecked();
  await expect.element(page.getByText('mask.nii', { exact: true })).toBeVisible();
  // Every slot holds a map: none can be added.
  await expect.element(page.getByRole('button', { name: fr.add })).not.toBeInTheDocument();
  expect(maps.top).toBe(1);
  // Each map says which it covers or is covered by; only the one under offers the top.
  await expect.element(page.getByText(fr.covers('zstat1'))).toBeVisible();
  await expect.element(page.getByRole('button', { name: fr.onTop })).not.toBeInTheDocument();
  await userEvent.click(group.getByRole('radio', { name: 'zstat1' }));
  await expect.element(page.getByText(fr.coveredBy('mask'))).toBeVisible();
  await userEvent.click(page.getByRole('button', { name: fr.onTop }));
  expect(maps.top).toBe(0);
  await expect.element(page.getByText(fr.covers('mask'))).toBeVisible();
  await expect.element(page.getByRole('button', { name: fr.onTop })).not.toBeInTheDocument();
  // The choices keep their places whichever is on top: the first map read stays first.
  const names = group
    .getByRole('radio')
    .elements()
    .map((radio) => radio.textContent?.trim());
  expect(names).toEqual(['zstat1', 'mask']);
  // The colour-blindness note stands with the caveat while two maps are open.
  await expect.element(page.getByText(fr.hues)).toBeVisible();
});

test('FUNC-60 · a map added that cannot be read covers nothing: the one kept says no order', async () => {
  const { engines } = await opened(summary);
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  choose('bold.nii');
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle(new MapFileError('tooManyVolumes', [300, 61]));
  const group = page.getByRole('radiogroup', { name: fr.maps });
  await expect.element(page.getByRole('alert')).toBeVisible();
  await userEvent.click(group.getByRole('radio', { name: 'zstat1' }));
  await expect.element(page.getByLabelText(fr.threshold, { exact: true })).toBeVisible();
  await expect.element(page.getByText(/^(Couverte par|Couvre) /)).not.toBeInTheDocument();
  await expect.element(page.getByRole('button', { name: fr.onTop })).not.toBeInTheDocument();
});

test('a map read here asks for its threshold; one chosen in the list does not take focus', async () => {
  const { engines } = await opened(summary);
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  choose('zstat2.nii');
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle(summary);
  await expect.element(page.getByLabelText(fr.threshold, { exact: true })).toHaveFocus();
  const first = page.getByRole('radio', { name: 'zstat1' });
  await userEvent.click(first);
  await expect.element(first).toHaveFocus();
});

test('editing the colour scale top of a map still without a threshold keeps focus there', async () => {
  const { engines } = await opened(summary);
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  choose('zstat2.nii');
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle(summary);
  await expect.element(page.getByLabelText(fr.threshold, { exact: true })).toHaveFocus();
  const max = page.getByLabelText(fr.max, { exact: true });
  await userEvent.click(max);
  await userEvent.keyboard('9');
  await expect.element(max).toHaveFocus();
});

test('FUNC-61 · a map’s colours are chosen beside its opacity, the second map’s other than the first’s', async () => {
  const { maps, engines } = await opened(summary);
  const colours = page.getByLabelText(fr.colours, { exact: true });
  await expect.element(colours).toHaveValue('red-yellow');
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  choose('zstat2.nii');
  await expect.poll(() => engines.maps[1]!.loading).toBe(true);
  engines.maps[1]!.settle(summary);
  await expect
    .element(page.getByLabelText(fr.colours, { exact: true }))
    .toHaveValue('green-magenta');
  // Chosen for the first map too, both are drawn in one scale: the reader's call.
  await userEvent.click(page.getByRole('radio', { name: 'zstat1' }));
  await userEvent.selectOptions(page.getByLabelText(fr.colours, { exact: true }), 'green-magenta');
  expect(maps.maps.map((map) => map.settings.colours)).toEqual(['green-magenta', 'green-magenta']);
});

test('OVERLAY-1 · on the MNI template the note says a map is drawn on it directly, not registered', async () => {
  await loadTemplateCopy('mni152');
  const native = {
    ...spaces,
    spaces: [{ ...spaces.spaces[0], native: {} }],
  } as unknown as CoordinateSpaces;
  await opened(summary, undefined, native);
  await expect.element(page.getByText(templateCopy('fr').overlay.source)).toBeInTheDocument();
  await expect.element(page.getByText(fr.caveat)).not.toBeInTheDocument();
  cleanup();
  await opened(summary);
  await expect.element(page.getByText(fr.caveat)).toBeInTheDocument();
});

test('a registered map’s table leaves out structures under 100 mm³, and says so; a map in this brain’s own space does not', async () => {
  const small = said(overlayTable.fr.small('100\u202fmm³'));
  const region = {
    id: 'aseg:left:26',
    label: 'Left Small',
    hemisphere: 'left',
    kind: 'structure',
    atlas: 'aseg',
    segmentation_volume_mm3: 60,
  } as MapRegionTable['regions'][number];
  const table = async (): Promise<MapRegionTable> => ({
    anatomy: 'cdmd',
    atlas: 'hcp-mmp',
    regions: [region],
    table: {
      volumes: 1,
      points: Uint32Array.of(60),
      counts: Uint32Array.of(60),
      means: Float64Array.of(2),
      spread: { sd: Float64Array.of(1), median: Float64Array.of(2) },
    },
  });
  const texts: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    void (blob as Blob).text().then((text) => texts.push(text));
    return 'blob:table';
  });
  const saved = async () => {
    await userEvent.click(page.getByRole('button', { name: overlayTable.fr.download }));
    await expect.poll(() => texts.length).toBe(1);
    return texts.pop()!.split('\r\n')[1];
  };
  await opened(summary, undefined, spaces, table);
  await expect.element(page.getByText(small, { exact: false })).toBeVisible();
  expect(await saved()).toContain(',60,,,,,,"under 100 mm3, registered map",');
  cleanup();

  await loadTemplateCopy('mni152');
  const native = {
    ...spaces,
    spaces: [{ ...spaces.spaces[0], native: {} }],
  } as unknown as CoordinateSpaces;
  await opened(summary, undefined, native, table);
  await expect.element(page.getByText(small, { exact: false })).not.toBeInTheDocument();
  expect(await saved()).toContain(',60,60,1,2,1,2,,');
});

test('a header that names scanner or Talairach coordinates is said beside the template the map is read in', async () => {
  const { headerSays, header } = overlayTable.fr;
  for (const [xform, named] of Object.entries(header)) {
    await opened({ ...summary, xform: Number(xform) });
    await expect.element(page.getByText(headerSays(named, 'MNI'))).toBeVisible();
    cleanup();
  }
  // Aligned (2), MNI152 (4) and other template (5) codes say nothing against the template.
  for (const xform of [2, 4, 5]) {
    await opened({ ...summary, xform });
    await expect
      .element(page.getByText('L’en-tête du fichier', { exact: false }))
      .not.toBeInTheDocument();
    cleanup();
  }
  // Scanner coordinates are what a scan's own space asks for; a template's are not.
  await loadTemplateCopy(SCAN_ANATOMY);
  for (const xform of [1, 2, 5]) {
    await opened({ ...summary, xform }, undefined, folder);
    await expect
      .element(page.getByText('L’en-tête du fichier', { exact: false }))
      .not.toBeInTheDocument();
    cleanup();
  }
  const { onScan } = overlayTable.fr;
  for (const [xform, named] of Object.entries(onScan.header)) {
    await opened({ ...summary, xform: Number(xform) }, undefined, folder);
    await expect.element(page.getByText(onScan.headerSays(named))).toBeVisible();
    cleanup();
  }
});

const templates = {
  spaces: [
    { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym', description: '' },
    { id: 'spm12', label: 'SPM12 (TPM)', description: '' },
  ],
  unstated: { reads_as: 'mni152nlin2009casym', alternatives: [] },
} as unknown as CoordinateSpaces;

/** Choose a file and let it be read into `slot`. */
async function chosen(engines: ReturnType<typeof createFakeUserMap>, name: string, slot = 0) {
  choose(name);
  const engine = engines.maps[slot]!;
  await expect.poll(() => engine.loading).toBe(true);
  engine.settle({ ...summary, xform: 1 });
  await expect.element(page.getByText(name, { exact: true })).toBeVisible();
}

test('a BIDS name in MNI152NLin2009cAsym is read in it, unless the reader chose a template', async () => {
  const engines = createFakeUserMap(true);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: maps,
    spaces: templates,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  const space = () => maps.maps.map((map) => map.space);
  await chosen(engines, 'sub-01_space-MNI152NLin2009cAsym_stat-z_statmap.nii.gz');
  expect(space()[0]).toBe('mni152nlin2009casym');
  await expect
    .element(page.getByText('Le nom du fichier', { exact: false }))
    .not.toBeInTheDocument();
  // The next names no space, or one that is not published, so its template is not stated again.
  await chosen(engines, 'zstat1.nii.gz');
  expect(space()[0]).toBe('unstated');
  await chosen(engines, 'sub-01_space-MNI152NLin6Asym_stat-z_statmap.nii.gz');
  expect(space()[0]).toBe('unstated');
  // Beside it, a second map is told by its own name.
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  await chosen(engines, 'sub-02_space-MNI152NLin2009cAsym_stat-z_statmap.nii.gz', 1);
  expect(space()).toEqual(['unstated', 'mni152nlin2009casym']);

  await userEvent.click(page.getByRole('button', { name: fr.remove }));
  void maps.maps[0]!.setSpace('spm12');
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(summary);
  await userEvent.click(page.getByRole('button', { name: fr.another }));
  await chosen(engines, 'sub-03_space-MNI152NLin2009cAsym_stat-z_statmap.nii.gz');
  expect(space()[0]).toBe('spm12');
  await expect
    .element(page.getByText(overlayTable.fr.nameSays('MNI152NLin2009cAsym', 'SPM12 (TPM)')))
    .toBeVisible();
  await userEvent.click(page.getByRole('button', { name: fr.add }));
  await chosen(engines, 'sub-04_space-MNI152NLin2009cAsym_stat-z_statmap.nii.gz', 1);
  expect(space()).toEqual(['spm12', 'spm12']);
});

test('a BIDS name that gives another space than the map is read in is said, in place of the header', async () => {
  const { nameSays, headerSays, header } = overlayTable.fr;
  const engines = createFakeUserMap(true);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: maps,
    spaces: templates,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  const template = 'MNI152NLin2009cAsym';
  // A participant's own space, and standard spaces that are not published here.
  for (const name of ['T1w', 'individual', 'MNI152NLin6Asym', 'MNI305', 'Talairach']) {
    await chosen(engines, `sub-01_space-${name}_stat-z_statmap.nii.gz`);
    await expect.element(page.getByText(nameSays(name, template))).toBeVisible();
    await expect.element(page.getByText(headerSays(header[1]!, template))).not.toBeInTheDocument();
  }
  // SPM12's space goes by its BIDS name.
  await chosen(engines, 'sub-01_space-IXI549Space_stat-z_statmap.nii.gz');
  await expect.element(page.getByText(nameSays('IXI549Space', template))).toBeVisible();
  void maps.maps[0]!.setSpace('spm12');
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle({ ...summary, xform: 1 });
  await expect.element(page.getByText(headerSays(header[1]!, 'SPM12 (TPM)'))).toBeVisible();
  await expect
    .element(page.getByText('Le nom du fichier', { exact: false }))
    .not.toBeInTheDocument();
  cleanup();

  // A scan is read in its own space, which these names may well give.
  await loadTemplateCopy(SCAN_ANATOMY);
  const own = createFakeUserMap(true);
  const scan = createUserMapStore({ engine: own, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: scan,
    spaces: folder,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  await chosen(own, 'sub-01_space-T1w_stat-z_statmap.nii.gz');
  await expect
    .element(page.getByText('Le nom du fichier', { exact: false }))
    .not.toBeInTheDocument();
  await chosen(own, 'sub-01_space-MNI152NLin6Asym_stat-z_statmap.nii.gz');
  await expect
    .element(page.getByText(overlayTable.fr.onScan.nameSays('MNI152NLin6Asym')))
    .toBeVisible();
});

test('the cluster table of a series on a scan gives the volume shown, the smallest cluster listed and the scan', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const peak = { id: 1, sign: 1, voxels: 10, sizeMm3: 80, peaks: [{ mm: [1, 2, 3], value: 6 }] };
  const map = await opened(
    { ...summary, volumes: 3 },
    () => [peak as Cluster],
    folder,
    undefined,
    'sub-01_T1w.nii.gz',
  );
  const saved: { name: string; text: Promise<string> }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, text: fetch(this.href).then((file) => file.text()) });
  });
  map.setSettings({ ...map.settings, threshold: 3 });
  map.setMinVoxels(4);
  map.setVolume(1);
  await expect.poll(() => map.clusters).toMatchObject({ status: 'ready', volume: 1, minVoxels: 4 });
  await userEvent.click(page.getByRole('button', { name: fr.download }));
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]!.name).toBe('planum-clusters-zstat1-volume-2.csv');
  const [header, row] = withoutBuild(await saved[0]!.text).split('\r\n');
  const columns = Object.fromEntries(
    header!.split(',').map((key, at) => [key, row!.split(',')[at]]),
  );
  expect(columns).toMatchObject({
    threshold: '3',
    min_cluster_voxels: '4',
    volume: '2',
    scan: 'sub-01_T1w.nii.gz',
    space: 'scanner',
    read_as: 'scanner',
  });
  cleanup();

  const single = await opened(summary, () => [peak as Cluster]);
  single.setSettings({ ...single.settings, threshold: 3 });
  await userEvent.click(page.getByRole('button', { name: fr.download }));
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]!.name).toBe('planum-clusters-zstat1.csv');
  expect(withoutBuild(await saved[1]!.text).split('\r\n')[1]).toContain(',80,10,3,0,,unstated,');
});

test('OVERLAY-2 · an empty table names the filter that emptied it, and offers no peak to choose', async () => {
  // Clusters at a threshold under 5 only; the fake leaves the minimum size to the reader.
  const map = await opened(summary, (threshold) =>
    threshold < 5
      ? [{ id: 1, sign: 1, voxels: 10, sizeMm3: 80, peaks: [{ mm: [-38, -22, 56], value: 6 }] }]
      : [],
  );
  map.setSettings({ ...map.settings, threshold: 3 });
  const hint = page.getByText(fr.clustersHint);
  await expect.element(page.getByText(fr.clusters(1))).toBeInTheDocument();
  await expect.element(hint).toBeInTheDocument();
  map.setSettings({ ...map.settings, threshold: 6 });
  await expect.element(page.getByText(fr.clustersNone)).toBeInTheDocument();
  await expect.element(hint).not.toBeInTheDocument();
  map.setMinVoxels(10);
  await expect.element(page.getByText(fr.clustersNoneAtSize)).toBeInTheDocument();
  await expect.element(page.getByText(fr.clustersNone)).not.toBeInTheDocument();
  await expect.element(hint).not.toBeInTheDocument();
});

test('a threshold lists the clusters it leaves straight under it, five first, each placed under its map’s name', async () => {
  const engines = createFakeUserMap(true, () =>
    Array.from({ length: 7 }, (_, index) => ({
      id: index + 1,
      sign: 1,
      voxels: 10,
      sizeMm3: 80,
      peaks: [{ mm: [index, 0, 0], value: 9 - index }],
    })),
  );
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  const onPlace = vi.fn();
  await render(OverlayPopover, { map: maps, spaces, lang: 'fr', onPlace, onFound() {} });
  const map = maps.maps[0]!;
  const reading = map.open(new File([new Uint8Array(4)], 'zstat1.nii'));
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(summary);
  await reading;
  map.setSettings({ ...map.settings, threshold: 1 });
  const peaks = () => [...document.querySelectorAll<HTMLElement>('.peaks button')];
  await expect.poll(() => peaks().length).toBe(5);
  expect(peaks()[0]!.checkVisibility()).toBe(true);
  const colours = page.getByLabelText(fr.colours).element();
  expect(
    peaks()[4]!.compareDocumentPosition(colours) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  await userEvent.click(page.getByRole('button', { name: t('fr', 'navigator').showAll(7) }));
  await expect.poll(() => peaks().length).toBe(7);
  await expect.poll(() => document.activeElement).toBe(peaks()[5]);
  await userEvent.click(peaks()[1]!);
  expect(onPlace).toHaveBeenCalledExactlyOnceWith([1, 0, 0], map.space, map.title);
});

test('a failed volume clears the map and table, and Retry restores the requested volume and filter', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const series = { ...summary, volumes: 3, secondsPerVolume: 2 };
  const map = await opened(series);
  const engine = map.engines.maps[0]!;
  map.setMinVoxels(20);
  map.setSettings({ ...map.settings, threshold: 3 });
  await expect.element(page.getByText(fr.clustersNoneAtSize)).toBeInTheDocument();

  vi.spyOn(engine, 'extent').mockRejectedValueOnce(new Error('Volume failed'));
  map.setVolume(2);
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('zstat1.nii')} ${fr.unexpected}`));
  expect(engine.shown).toBeNull();
  expect(map.clusters.status).toBe('idle');
  await userEvent.click(page.getByRole('button', { name: t('fr', 'viewport').retry }));
  await expect.poll(() => engine.loading).toBe(true);
  engine.settle(series);
  await expect.element(page.getByText(fr.clustersNoneAtSize)).toBeInTheDocument();
  expect(engine.loadedVolume).toBe(2);
  expect(engine.extents.at(-1)).toEqual([3, 20, 2]);
  expect(engine.clusterSizes.at(-1)).toEqual([3, 20, 2]);
  expect(map.drawn).toBe(true);
});

test('OVERLAY-3 · a cluster table that failed is announced, and Retry finds it at the same settings', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let failing = true;
  const map = await opened(summary, () => {
    if (failing) throw new Error('The cluster worker stopped.');
    return [];
  });
  map.setSettings({ ...map.settings, threshold: 3 });
  await expect.element(page.getByRole('alert')).toHaveTextContent(fr.clustersFailed);
  failing = false;
  await userEvent.click(page.getByRole('button', { name: t('fr', 'viewport').retry }));
  await expect.element(page.getByText(fr.clustersNone)).toBeInTheDocument();
  expect(map.engines.maps[0]!.clusterSizes).toEqual([
    [3, 0, 0],
    [3, 0, 0],
  ]);
});

test('on the reader’s scan a map is read in the scan’s own space: no template is asked, and each note says so', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const scan = scanCopy('fr');
  const own = {
    spaces: [
      { id: 'scanner', label: 'This scan’s space', description: '', native: { scanner: true } },
    ],
    unstated: { reads_as: 'scanner', alternatives: [] },
  } as unknown as CoordinateSpaces;
  const maps = createUserMapStore({
    engine: createFakeUserMap(true),
    display: { color: 'atlas', setColor() {} },
  });
  await render(OverlayPopover, { map: maps, spaces: own, lang: 'fr', onPlace() {}, onFound() {} });
  await expect.element(page.getByText(scan.overlay.intro)).toBeInTheDocument();
  await expect.element(page.getByText(fr.intro)).not.toBeInTheDocument();
  // NeuroVault's maps are in a template, which this scan is not.
  await expect.element(page.getByText(nv.open)).not.toBeInTheDocument();
  await expect.element(page.getByLabelText(fr.space, { exact: true })).not.toBeInTheDocument();
  cleanup();

  const map = await opened(
    summary,
    () => [{ id: 1, sign: 1, voxels: 10, sizeMm3: 80, peaks: [{ mm: [-38, -22, 56], value: 6 }] }],
    own,
  );
  await expect.element(page.getByText(scan.overlay.caveat)).toBeInTheDocument();
  await expect.element(page.getByText(fr.caveat)).not.toBeInTheDocument();
  await expect
    .element(page.getByText(fr.settingsLine(scan.space, 'z', fr.everyCluster, 'piale')))
    .toBeVisible();
  await userEvent.click(page.getByText(fr.settings, { exact: true }));
  await expect.element(page.getByLabelText(fr.title, { exact: true })).toBeVisible();
  await expect.element(page.getByLabelText(fr.space, { exact: true })).not.toBeInTheDocument();
  map.setSettings({ ...map.settings, threshold: 3 });
  await expect.element(page.getByText(fr.clusters(1))).toBeInTheDocument();
  await expect.element(page.getByText(scan.overlay.clustersHint)).toBeInTheDocument();
  await expect.element(page.getByText(fr.clustersHint)).not.toBeInTheDocument();
  cleanup();

  await opened(new MapFileError('outside'), undefined, own);
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(said(`${fr.failed('zstat1.nii')} ${scan.overlay.outside}`));
});

const folder = {
  spaces: [
    { id: 'scanner', label: 'This scan’s space', description: '', native: { scanner: true } },
    { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym', description: 'fMRIPrep' },
  ],
  unstated: { reads_as: 'scanner', alternatives: [] },
} as unknown as CoordinateSpaces;

test('on a FreeSurfer folder registered to MNI the list returns with the scan’s own space first and chosen, and a map in MNI is carried by the folder’s registration', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const scan = scanCopy('fr');
  const engines = createFakeUserMap(true);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: maps,
    spaces: folder,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  await expect.element(page.getByText(scan.template.overlayIntro)).toBeInTheDocument();
  const list = page.getByLabelText(scan.spaceChoice, { exact: true });
  await expect.element(list).toHaveValue('unstated');
  expect([...(list.element() as HTMLSelectElement).options].map((option) => option.text)).toEqual([
    scan.space,
    'MNI152NLin2009cAsym',
  ]);
  await userEvent.selectOptions(list, 'mni152nlin2009casym');
  const map = maps.maps[0]!;
  expect(map.space).toBe('mni152nlin2009casym');
  const reading = map.open(new File([new Uint8Array(4)], 'zstat1.nii'));
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(summary);
  await reading;
  await expect.element(page.getByText(scan.template.overlayCaveat)).toBeInTheDocument();
  await expect.element(page.getByText(scan.overlay.caveat)).not.toBeInTheDocument();
  await expect
    .element(page.getByText(fr.settingsLine('MNI152NLin2009cAsym', 'z', fr.everyCluster, 'piale')))
    .toBeVisible();
});

test('a map in MNI on a folder whose registration cannot be inverted says why', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  // A field folded on itself, forward x = |x − 20| + 2 over 41 × 3 × 3 nodes: nothing reaches x < 2.
  const data = new Int16Array(41 * 3 * 3 * 3);
  for (let n = 0; n < 41 * 3 * 3; n++) data[3 * n] = (Math.abs((n % 41) - 20) + 2 - (n % 41)) * 100;
  const record = {
    shape: [41, 3, 3],
    components: 3,
    dtype: '<i2',
    order: 'F',
    interleaved: true,
    node_to_template_mm: [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => +(r === c))),
    unit_mm: 0.01,
    outside: -32768,
  } as unknown as CoordinateField;
  const thrown = (() => {
    try {
      invertField(record, data);
    } catch (error) {
      return error;
    }
  })();
  if (!(thrown instanceof MapFileError)) throw new Error('The folded field was inverted.');
  const engines = createFakeUserMap(true);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  await render(OverlayPopover, {
    map: maps,
    spaces: folder,
    lang: 'fr',
    onPlace() {},
    onFound() {},
  });
  await userEvent.selectOptions(
    page.getByLabelText(scanCopy('fr').spaceChoice, { exact: true }),
    'mni152nlin2009casym',
  );
  const map = maps.maps[0]!;
  const reading = map.open(new File([new Uint8Array(4)], 'zstat1.nii'));
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  // As the worker posts it and the engine builds it again.
  const { code, params } = structuredClone({ code: thrown.code, params: thrown.params });
  engines.maps[0]!.settle(new MapFileError(code, params));
  await reading;
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(
      said(`${fr.failed('zstat1.nii')} ${fr.reasons.inversion(params[0] as number)}`),
    );
});

test('what a new threshold leaves is said once, after the reader pauses', async () => {
  const cluster: Cluster = {
    id: 1,
    sign: 1,
    voxels: 10,
    sizeMm3: 80,
    peaks: [{ mm: [0, 0, 0], value: 9 }],
  };
  // Nothing passes 5.
  const engines = createFakeUserMap(true, (threshold: number) => (threshold > 5 ? [] : [cluster]));
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  const onFound = vi.fn();
  await render(OverlayPopover, { map: maps, spaces, lang: 'fr', onPlace() {}, onFound });
  const map = maps.maps[0]!;
  const reading = map.open(new File([new Uint8Array(4)], 'zstat1.nii'));
  await expect.poll(() => engines.maps[0]!.loading).toBe(true);
  engines.maps[0]!.settle(summary);
  await reading;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => void vi.useRealTimers());
  const settle = async (threshold: number) => {
    map.setSettings({ ...map.settings, threshold });
    await vi.waitUntil(() => {
      const { clusters } = map;
      return clusters.status === 'ready' && clusters.threshold === threshold;
    });
    flushSync();
  };
  await settle(1);
  await settle(1.5);
  expect(onFound).not.toHaveBeenCalled();
  vi.advanceTimersByTime(500);
  expect(onFound.mock.calls).toEqual([[map, `${fr.clusters(1)}.`]]);
  await settle(6);
  vi.advanceTimersByTime(500);
  expect(onFound.mock.calls.at(-1)).toEqual([map, fr.clustersNone]);
});
