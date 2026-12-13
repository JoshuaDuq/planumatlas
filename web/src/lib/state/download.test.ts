import { expect, test, vi } from 'vitest';
import { deferred } from '../../../test/deferred.ts';
import { createDownload } from './download.svelte.ts';

test('a download starts once and keeps the original data even when asked to retry', async () => {
  const pending = deferred<number[]>();
  const read = vi.fn(() => pending.promise);
  const download = createDownload<number[]>();
  expect(download.state.status).toBe('idle');
  download.load(read);
  download.load(read, true);
  expect(download.state.status).toBe('loading');
  expect(download.data).toBeNull();
  const data = [1, 2];
  pending.resolve(data);
  await pending.promise;
  download.load(read, true);
  expect(download.data).toBe(data);
  expect(read).toHaveBeenCalledOnce();
});

test('a failure is reported once and a retry starts a new request', async () => {
  const error = new Error('offline');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const read = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(42);
  const download = createDownload<number>();
  download.load(read);
  await Promise.resolve();
  download.load(read);
  expect(download.state).toEqual({ status: 'error', error });
  expect(log).toHaveBeenCalledExactlyOnceWith(error);
  download.load(read, true);
  expect(download.state.status).toBe('loading');
  await Promise.resolve();
  expect(download.data).toBe(42);
  expect(read).toHaveBeenCalledTimes(2);
});
