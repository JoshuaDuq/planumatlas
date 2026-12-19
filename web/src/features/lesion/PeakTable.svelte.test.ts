// The peak table's lookup: a published file newer than the page asks for a reload, not the connection.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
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
