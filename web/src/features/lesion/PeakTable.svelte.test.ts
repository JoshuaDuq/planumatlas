// The peak table: a published file newer than the page asks for a reload, not the connection, and
// every row keeps its columns.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import type { Coordinate } from '../../lib/core/coordinates/parse.ts';
import { PEAK_SPACE } from '../../lib/core/coordinates/peaks.ts';
import type { JulichProbabilities } from '../../lib/types/index.ts';
import '../../styles/index.css';
import PeakTable from './PeakTable.svelte';

const loadJulichField = vi.hoisted(() => vi.fn());
vi.mock('../../lib/core/coordinates/julich-probabilities.ts', () => ({ loadJulichField }));

afterEach(cleanup);

test('an updated table says so and offers Reload', async () => {
  const updated = new AssetError('asset-updated', 'changed');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  loadJulichField.mockRejectedValue(updated);
  await render(PeakTable, {
    open: true,
    lang: 'en',
    record: {} as JulichProbabilities,
    manifestUrl: 'https://example.test/manifest.json',
    place: async () => true,
  });
  const dialog = () => document.querySelector('dialog[open]')!;
  await userEvent.fill(dialog().querySelector('textarea')!, '-42, 20, 8');
  dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  dialog().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  await expect
    .poll(() => dialog().querySelector('[role="alert"]')?.textContent?.trim())
    .toMatch(/^A file on the server no longer matches this page/);
  expect(dialog().querySelector('[role="alert"] + .actions button')!.textContent.trim()).toBe(
    'Reload',
  );
  expect(console.error).toHaveBeenCalledWith(updated);
  vi.restoreAllMocks();
});

test('a peak outside the grid, with nothing to open, keeps the column of the others', async () => {
  await page.viewport(1280, 800);
  loadJulichField.mockResolvedValue({
    table: {
      space: PEAK_SPACE,
      version: '3.1',
      display_floor: 0.1,
      citations: [],
      steps: 255,
      dataset: 'https://example.test/',
      license: 'CC BY-NC-SA 4.0',
    },
    sample: ([, , z]: Coordinate) =>
      z > 100
        ? { status: 'outside', centre: null, rows: [] }
        : { status: 'none', centre: [0, 0, z], rows: [] },
  });
  await render(PeakTable, {
    open: true,
    lang: 'en',
    record: {} as JulichProbabilities,
    manifestUrl: 'https://example.test/manifest.json',
    place: async () => true,
  });
  const dialog = () => document.querySelector('dialog[open]')!;
  await userEvent.fill(dialog().querySelector('textarea')!, '0, 0, 10\n0, 0, 200');
  dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  dialog().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  await expect.poll(() => dialog().querySelectorAll('.row').length).toBe(2);
  expect(dialog().querySelectorAll('.inspect')).toHaveLength(1);
  const [inside, outside] = [...dialog().querySelectorAll('.readings')].map(
    (cell) => cell.getBoundingClientRect().left,
  );
  expect(outside).toBeCloseTo(inside!, 0);
});
