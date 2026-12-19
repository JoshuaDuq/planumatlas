import { afterEach, afterAll, expect, test, vi } from 'vitest';
import { openKeptScan, SCAN_FORMAT } from './kept-files.ts';
import { keepsOpenScan, setOpenKept } from './kept-scan.ts';
import { localAnatomy } from '../core/assets/local-anatomy.ts';

vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});
afterEach(() => {
  setOpenKept(null);
  vi.unstubAllGlobals();
});

test.each([true, false])(
  'a scan replaced from another tab during a restore is not served (note replaced %s)',
  async (updated) => {
    const anatomy = (label: string) => ({
      id: 'your-scan',
      label,
      display_name: label,
      individual: true,
    });
    const manifest = new TextEncoder().encode(
      JSON.stringify({ anatomy: anatomy('B'), scan_statistics: { input_file: 'b.nii' } }),
    ).buffer;
    const note = (id: string) =>
      JSON.stringify({
        id,
        format: SCAN_FORMAT,
        name: id + '.nii',
        anatomy: anatomy(id),
        bytes: manifest.byteLength,
        files: { 'manifest.json': manifest.byteLength },
      });
    let current = 'A';
    const storage = { getItem: () => note(current) } as unknown as Storage;
    vi.stubGlobal('location', new URL('https://planum.test/'));
    // A read-only stand-in. Both scans have a single file with the same length.
    const files = {
      getAllKeys: () => ({ result: [0, 'manifest.json'] }),
      get: () => ({ result: 'B' }),
      getAll: () => ({ result: ['B', manifest] }),
    };
    vi.stubGlobal('indexedDB', {
      open() {
        const opening = {
          onsuccess: () => {},
          result: {
            close() {},
            transaction(_name: string, mode: string) {
              expect(mode).toBe('readonly');
              const transaction = { objectStore: () => files, oncomplete: () => {} };
              queueMicrotask(() => transaction.oncomplete());
              return transaction;
            },
          },
        };
        queueMicrotask(() => {
          if (updated) current = 'B';
          opening.onsuccess();
        });
        return opening;
      },
    });
    const returned = await openKeptScan(true, storage);
    if (updated) expect(returned).toBeNull();
    else expect(returned).toMatchObject({ code: 'keptFiles' });
    expect(localAnatomy()).toBeNull();
    expect(keepsOpenScan(storage)).toBe(false);
  },
);
