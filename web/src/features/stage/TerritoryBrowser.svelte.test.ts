// The territory browser's HCP acknowledgement: a failed download is reported and retried.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/mni152/manifest.json';
import { REFERENCES_FILE } from '../../lib/core/panels/citations.ts';
import type { Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import TerritoryBrowser from './TerritoryBrowser.svelte';

afterEach(cleanup);

test('says the HCP acknowledgement failed to load, and shows it after Retry', async () => {
  const network = globalThis.fetch;
  let refuse = true;
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (!String(input).endsWith(REFERENCES_FILE)) return network(input, init);
    return Promise.resolve(
      refuse
        ? new Response(null, { status: 503 })
        : Response.json({ hcpAcknowledgement: 'Data were provided by the HCP.' }),
    );
  });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  await render(TerritoryBrowser, {
    open: true,
    lang: 'en',
    manifest: manifest as unknown as Manifest,
    atlas: 'hcp-mmp',
    detail: 'aseg',
    inspect: () => {},
  });
  const dialog = () => document.querySelector('dialog[open]')!;
  await expect
    .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
    .toBe('HCP acknowledgement unavailable.');
  expect(error).toHaveBeenCalledOnce();
  refuse = false;
  dialog().querySelector<HTMLButtonElement>('[role="alert"] + button')!.click();
  await expect.poll(() => dialog().textContent).toContain('Data were provided by the HCP.');
  expect(dialog().querySelector('[role="alert"]')).toBeNull();
  expect(
    fetch.mock.calls.filter(([input]) => String(input).endsWith(REFERENCES_FILE)),
  ).toHaveLength(2);
  vi.restoreAllMocks();
});
