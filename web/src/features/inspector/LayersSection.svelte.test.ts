import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import type { CorticalLayers } from '../../lib/core/catalog/cortical-layers.ts';
import { t } from '../../lib/core/i18n/index.ts';
import { createCorticalLayersStore } from '../../lib/state/cortical-layers.svelte.ts';
import { expectAxeClean } from '../../lib/ui/a11y-test-support.ts';
import type { Region } from '../../lib/types/index.ts';
import './inspector.css';
import LayersSection from './LayersSection.svelte';

const MOTOR = { id: 'julich:left:4', atlas: 'julich', kind: 'cortex' } as Region;
const UNSAMPLED = { id: 'julich:left:5', atlas: 'julich', kind: 'cortex' } as Region;
const HCP = { id: 'hcp-mmp:left:9', atlas: 'hcp-mmp', kind: 'cortex' } as Region;
const regions = new Map([MOTOR, UNSAMPLED, HCP].map((region) => [region.id, region]));

const published: CorticalLayers = {
  id: 'cortical-layers',
  layers: ['I', 'II', 'III', 'IV', 'V', 'VI'],
  cells: {
    datasets: [
      {
        key: 'Motor_4a',
        area: 'Area 4a (PreCG)',
        doi: 'https://doi.org/cells',
        patches: 9,
        mean: [30.5, 79.5, 50.3, 49.9, 45.8, 43.8],
        sd: [9.5, 23.7, 12.3, 24.5, 8.7, 7.9],
      },
    ],
    regions: { 'julich:left:4': 'Motor_4a' },
  },
};

afterEach(() => {
  cleanup();
});

const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
const details = () => document.querySelector<HTMLDetailsElement>('.evidence-section details');
/** Each table row's cells, read one by one. */
const cells = (within: Element, rows: string) =>
  [...within.querySelectorAll<HTMLTableRowElement>(rows)].map((row) => [...row.cells].map(text));

/** A store whose downloads the test answers, one by one. */
function layersStore() {
  const asked: ((value: ArrayBuffer | Error) => void)[] = [];
  const store = createCorticalLayersStore({
    url: new URL('https://example.test/models/cdmd/cortical-layers.json'),
    regions,
    fetch: () =>
      new Promise((resolve, reject) =>
        asked.push((value) => (value instanceof Error ? reject(value) : resolve(value))),
      ),
  });
  const answer = (value: CorticalLayers | Error) =>
    asked.shift()!(
      value instanceof Error ? value : new TextEncoder().encode(JSON.stringify(value)).buffer,
    );
  return { store, asked, answer };
}

async function shown(region: Region) {
  const layers = layersStore();
  const screen = await render(LayersSection, { region, lang: 'en', layers: layers.store });
  return { ...layers, screen };
}

test('INSP-58 · a Julich-Brain area downloads the densities once and lists its cells by layer', async () => {
  const { store, asked, answer, screen } = await shown(HCP);
  // Another atlas's parcel asks for nothing; the first Julich-Brain area asks once.
  expect(asked).toHaveLength(0);
  await screen.rerender({ region: UNSAMPLED });
  await screen.rerender({ region: MOTOR });
  expect(asked).toHaveLength(1);
  answer(published);
  await expect.poll(() => store.state.status).toBe('ready');
  const section = details()!;
  expect(text(section.querySelector('summary')!)).toBe('Cell density by layer (BigBrain)');
  section.open = true;
  // Cell by cell, as a screen reader reads the table: each row headed by its layer.
  expect(cells(section, 'thead tr')).toEqual([['Layer', 'Cells per (0.1 mm)³']]);
  expect(cells(section, 'tbody tr')).toEqual([
    ['I', '30.5 ± 9.5'],
    ['II', '79.5 ± 23.7'],
    ['III', '50.3 ± 12.3'],
    ['IV', '49.9 ± 24.5'],
    ['V', '45.8 ± 8.7'],
    ['VI', '43.8 ± 7.9'],
  ]);
  expect(
    [...section.querySelectorAll('tbody th')].map((cell) => cell.getAttribute('scope')),
  ).toEqual(Array(6).fill('row'));
  expect(text(section)).toContain('Mean over 9 image patches of Area 4a (PreCG) in BigBrain');
  expect([...section.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
    'https://doi.org/cells',
  ]);
  await expectAxeClean();
  // An area without counts has no section, and asks for nothing more.
  await screen.rerender({ region: UNSAMPLED });
  expect(details()).toBeNull();
  expect(asked).toHaveLength(0);
});

test('INSP-58 · a failed download says so and Retry asks again', async () => {
  const { store, asked, answer } = await shown(MOTOR);
  answer(new AssetError('asset-fetch', 'offline'));
  await expect.poll(() => store.state.status).toBe('error');
  details()!.open = true;
  expect(text(details()!)).toContain('The cell densities could not be downloaded.');
  await userEvent.click(page.getByRole('button', { name: 'Retry' }));
  expect(asked).toHaveLength(1);
  answer(published);
  await expect.poll(() => store.data).not.toBeNull();
  expect(text(details()!.querySelector('summary')!)).toBe('Cell density by layer (BigBrain)');
});

test('densities replaced by a newer version of the site offer Reload', async () => {
  const { store, answer } = await shown(MOTOR);
  answer(new AssetError('asset-updated', 'replaced'));
  await expect.poll(() => store.state.status).toBe('error');
  details()!.open = true;
  expect(text(details()!.querySelector('[role=alert]')!)).toBe(t('en', 'errors').updated);
  expect([...details()!.querySelectorAll('button')].map(text)).toEqual([t('en', 'errors').reload]);
});
