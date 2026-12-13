// The dialog's own chunks that the browser could not fetch: what reads a folder, and dcm2niix.
import { expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../app/layout.css';
import Fixture from './scan-test-support.svelte';

vi.mock('../../lib/core/user-scan/subject.ts', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

test('files whose reading code cannot be fetched are named with that reason', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const scan = {
    state: { status: 'idle' },
    batch: null,
    licence: 'none',
    prepare: async () => {},
    dismiss: () => {},
    dismissBatch: () => {},
  };
  render(Fixture, { lang: 'en', scan: scan as never });
  (document.querySelector('button') as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  const chosen = new DataTransfer();
  for (const name of ['a.nii.gz', 'b.nii.gz']) chosen.items.add(new File([], name));
  const input = document.querySelector<HTMLInputElement>('dialog input[accept^=".nii"]')!;
  input.files = chosen.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await expect
    .element(page.getByRole('alert'))
    .toHaveTextContent(
      '2 files could not be opened. The code that processes the scan could not be downloaded. Check the connection, then reload the page.',
    );
});
