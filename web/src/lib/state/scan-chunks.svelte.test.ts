// The scan's own chunks that the browser could not fetch: each is said as the scan's code.
import { expect, test, vi } from 'vitest';
import { ScanError } from '../core/user-scan/scan-error.ts';
import { PREF_KEYS } from './prefs.ts';
import { fakeStorage } from './test-support.ts';
import { createUserScanStore } from './user-scan.svelte.ts';

const unfetched = new TypeError('Failed to fetch dynamically imported module');
vi.mock('../core/user-scan/open.ts', () => {
  throw unfetched;
});
vi.mock('./kept-files.ts', () => {
  throw unfetched;
});
vi.mock('../core/user-scan/batch.ts', () => {
  throw unfetched;
});

const store = () =>
  createUserScanStore({
    follower: {
      open: vi.fn(),
      showAtlases: vi.fn(),
      registered: vi.fn(),
      registrationFailed: vi.fn(() => true),
      measured: vi.fn(),
    },
    storage: fakeStorage({ [PREF_KEYS.freesurferLicence]: 'licence' }) as unknown as Storage,
  });

test('a scan whose pipeline cannot be fetched ends with its code named', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const scan = store();
  await scan.read(new File([new Uint8Array(4)], 'T1w.nii.gz'));
  expect(scan.state).toMatchObject({ status: 'error', name: 'T1w.nii.gz' });
  const { error } = scan.state as { error: unknown };
  expect(error).toBeInstanceOf(ScanError);
  expect((error as ScanError).code).toBe('chunk');
});

test('a scan kept while the code that keeps it cannot be fetched says so, and keeps nothing', async () => {
  const scan = store();
  await scan.keep();
  expect(scan.keeping).toBeInstanceOf(ScanError);
  expect((scan.keeping as ScanError).code).toBe('chunk');
  expect(scan.kept).toBeNull();
});

test('a batch whose measuring code cannot be fetched ends with its code named', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const scan = store();
  await scan.readBatch([{ name: 'bert', subject: { name: 'bert', files: new Map() } }], 'subjects');
  expect(scan.state).toMatchObject({ status: 'error', name: 'subjects' });
  expect((scan.state as { error: ScanError }).error).toMatchObject({ code: 'chunk' });
  // Another scan may start: the batch let go of the run.
  await scan.read(new File([new Uint8Array(4)], 'T1w.nii.gz'));
  expect(scan.state).toMatchObject({ status: 'error', name: 'T1w.nii.gz' });
});
