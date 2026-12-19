// The endpoint finder: a failed download of the tracking run's record is retried, not taken for a mismatch.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import provenance from '../../../../public/diffusion/cdmd-sub-013/provenance.json';
import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { tractEnds } from '../../lib/core/diffusion/ends.ts';
import { MINIMUM_LENGTH } from '../../lib/core/tracts.ts';
import type { Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import EndpointFinder from './EndpointFinder.svelte';

const readDiffusionAsset = vi.hoisted(() =>
  vi.fn<(file: string) => Promise<{ url: string; buffer: ArrayBuffer }>>(),
);
vi.mock('../../lib/core/assets/diffusion-assets.ts', () => ({ readDiffusionAsset }));

afterEach(cleanup);

test('offers Retry when the run record fails to download, and opens once it arrives', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  readDiffusionAsset.mockRejectedValueOnce(new Error('offline'));
  readDiffusionAsset.mockResolvedValueOnce({
    url: 'provenance.json',
    buffer: new TextEncoder().encode(JSON.stringify(provenance)).buffer,
  });
  const catalog = tractCatalog('cdmd');
  await render(EndpointFinder, {
    open: true,
    catalog,
    manifest: manifest as unknown as Manifest,
    ends: tractEnds(catalog)!,
    lang: 'en',
    draw: async () => {},
    minimum: MINIMUM_LENGTH.min,
  });
  const dialog = () => document.querySelector('dialog[open]')!;
  await expect
    .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
    .toBe('A file could not be downloaded. Check the connection and try again.');
  dialog().querySelector<HTMLButtonElement>('[role="alert"] + button')!.click();
  await expect.poll(() => dialog().querySelector('.content')).not.toBeNull();
  expect(dialog().querySelector('[role="alert"]')).toBeNull();
  expect(readDiffusionAsset).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});
