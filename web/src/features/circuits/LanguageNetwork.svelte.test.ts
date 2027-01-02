// The language network's panel on a small record rather than the published manifest: its key, the cortex
// it covers per hemisphere, what it leaves out and its sources.
import { afterEach, expect, test } from 'vitest';
import { flushSync } from 'svelte';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { t } from '../../lib/core/i18n/index.ts';
import { en as panelEn } from '../../lib/core/i18n/areas/languageNetworkPanel.ts';
import { en as parcelsEn } from '../../lib/core/i18n/areas/language-parcels.ts';
import type { ViewStore } from '../../lib/state/view.svelte.ts';
import type { Language } from '../../lib/types/index.ts';
import type {
  LanguageNetwork as LanguageNetworkRecord,
  Manifest,
} from '../../lib/types/manifest.ts';
import { expectAxeClean } from '../../lib/ui/a11y-test-support.ts';
import '../../styles/index.css';
import LanguageNetwork from './LanguageNetwork.svelte';
import { createLanguageNetworkExplorer } from './language-network-explorer.svelte.ts';

const record: LanguageNetworkRecord = {
  label: 'Language network',
  source: 'LanA',
  dataset: 'https://doi.org/10.6084/m9.figshare.20425209.v1',
  citations: ['https://doi.org/10.1/lipkin'],
  license: 'CC BY 4.0',
  method: 'Nearest fsaverage vertex.',
  people: 804,
  files: { destrieux: { file: 'language-destrieux.field', vertex_count: 10 } },
  levels: 255,
  display: [0.1, 0.9],
  hemispheres: {
    left: { share_at_least: { '0.1': 0.381, '0.25': 0.172, '0.5': 0.057 }, maximum: 0.899 },
    right: { share_at_least: { '0.1': 0.241, '0.25': 0.057, '0.5': 0.015 }, maximum: 0.796 },
  },
  left_share: 0.619,
  validation: {},
  volume: {
    file: 'language-network.volume',
    sha256: '',
    decoded_sha256: '',
    byte_length: 8,
    dtype: '|u1',
    shape: [2, 2, 2],
    order: 'F',
    voxel_to_surface_ras_mm: [],
  },
};

afterEach(() => cleanup());

function mount(lang: Language = 'en', map = 'language-network', shown = record) {
  const current = {
    explorer: 'circuits',
    lang,
    lesson: { circuit: null, step: 0, visited: [], route: false, map },
  };
  const model = createLanguageNetworkExplorer({
    view: { current } as unknown as Pick<ViewStore, 'current'>,
    excursions: { openCortexMap: async () => undefined },
    record: shown,
  });
  render(LanguageNetwork, { props: { model } });
  flushSync();
}

const rows = (name: string) =>
  [...page.getByRole('table', { name }).element().querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => cell.textContent!.trim()),
  );

test("LANG-07 the table gives each hemisphere's cortex at each share, the note its highest share, from the record", async () => {
  mount();
  expect(rows('Cortex the network covers')).toEqual([
    ['10% or more', '38%', '24%'],
    ['25% or more', '17%', '6%'],
    ['50% or more', '6%', '2%'],
  ]);
  await expect.element(page.getByText('10% to 90% or more')).toBeVisible();
  await expect.element(page.getByText('Under 10%')).toBeVisible();
  await expect.element(page.getByText(/left hemisphere holds 62% of the overlap/)).toBeVisible();
  await expect
    .element(page.getByText(/highest share is 90% on the left and 80% on the right/))
    .toBeVisible();
  await expect.element(page.getByText(/A group overlap of 804 other people/)).toBeVisible();
  await expectAxeClean();
});

test('a scan with a lesion says so among the limits and gives no left share', async () => {
  mount();
  expect(page.getByText(panelEn.lesion).elements()).toEqual([]);
  cleanup();
  mount('en', 'language-network', { ...record, lesion: true, left_share: null });
  await expect.element(page.getByText(panelEn.lesion)).toBeVisible();
  await expect.element(page.getByText(/highest share is 90% on the left/)).toBeVisible();
  expect(page.getByText(/The left hemisphere holds/).elements()).toEqual([]);
});

test('LANG-07 in French the percentages take a narrow no-break space', () => {
  mount('fr');
  expect(rows('Cortex couvert par le réseau')[0]).toEqual(['10 % ou plus', '38 %', '24 %']);
});

test('LANG-07 the sources open in a new tab, the atlas first', () => {
  mount();
  const newTab = t('en', 'link').newTab;
  const hrefs = [panelEn.dataset, panelEn.paper].map((name) =>
    page
      .getByRole('link', { name: `${name} ${newTab}` })
      .element()
      .getAttribute('href'),
  );
  expect(hrefs).toEqual([record.dataset, 'https://doi.org/10.1/lipkin']);
});

test('LANG-07 nothing is drawn while another map is open', () => {
  mount('en', 'body-map');
  expect(document.querySelector('#language-network-title')).toBeNull();
});

test('LANG-07 overlap by region pressed before the map closes stays shut when the map reopens', async () => {
  const shown = { circuit: null, step: 0, visited: [], route: false, map: 'language-network' };
  const current = $state({ explorer: 'circuits', lang: 'en', lesson: shown });
  const model = createLanguageNetworkExplorer({
    view: { current } as unknown as Pick<ViewStore, 'current'>,
    excursions: { openCortexMap: async () => undefined },
    record,
  });
  const reads: string[] = [];
  const tools = {
    manifest: { anatomy: { id: 'cdmd', display_name: 'CDMD' } } as unknown as Manifest,
    initial: 'destrieux',
    read: (atlas: string) => {
      reads.push(atlas);
      return new Promise<never>(() => {});
    },
    prepare: async () => {},
    open: async () => {},
  };
  render(LanguageNetwork, { props: { model, tools } });
  flushSync();
  const button = () => page.getByRole('button', { name: parcelsEn.title }).element() as HTMLElement;
  button().click();
  // Another map opens while the panel's chunk downloads.
  current.lesson = { ...shown, map: 'body-map' };
  flushSync();
  await import('./LanguageParcels.svelte');
  await new Promise((done) => setTimeout(done));
  current.lesson = shown;
  flushSync();
  expect(document.querySelector('dialog[open]')).toBeNull();
  expect(reads).toEqual([]);
  // A press on the open map still opens it.
  button().click();
  await expect.poll(() => reads).toEqual(['destrieux']);
  expect(document.querySelector('dialog[open]')).not.toBeNull();
  // A followed link replaces the map under the open dialog; the next visit opens the map alone.
  current.lesson = { ...shown, map: 'body-map' };
  flushSync();
  expect(document.querySelector('dialog')).toBeNull();
  current.lesson = shown;
  flushSync();
  expect(document.querySelector('dialog')).not.toBeNull();
  expect(document.querySelector('dialog[open]')).toBeNull();
});
