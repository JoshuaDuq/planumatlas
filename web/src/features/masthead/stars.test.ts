import { expect, test, vi } from 'vitest';
import { REPOSITORY_API } from '../../lib/core/methods.ts';
import { PREF_KEYS } from '../../lib/state/prefs.ts';
import { starCount, STARS_KEPT_MS } from './stars.ts';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  } as Storage;
}

const answer = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

test('reads the count from GitHub and reuses it for an hour', async () => {
  const fetch = answer({ stargazers_count: 28 });
  vi.stubGlobal('fetch', fetch);
  const storage = memoryStorage();
  expect(await starCount(storage, 1000)).toBe(28);
  expect(fetch).toHaveBeenCalledWith(REPOSITORY_API);
  expect(storage.getItem(PREF_KEYS.stars)).toBe('28 1000');

  expect(await starCount(storage, 1000 + STARS_KEPT_MS - 1)).toBe(28);
  expect(fetch).toHaveBeenCalledTimes(1);

  vi.stubGlobal('fetch', answer({ stargazers_count: 29 }));
  expect(await starCount(storage, 1000 + STARS_KEPT_MS)).toBe(29);
  expect(storage.getItem(PREF_KEYS.stars)).toBe(`29 ${1000 + STARS_KEPT_MS}`);
});

test('has no count when GitHub refuses, cannot be reached, or sends none', async () => {
  const storage = memoryStorage();
  vi.stubGlobal('fetch', answer({ message: 'API rate limit exceeded' }, 403));
  expect(await starCount(storage, 0)).toBeNull();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
  );
  expect(await starCount(storage, 0)).toBeNull();
  vi.stubGlobal('fetch', answer({ stargazers_count: '28' }));
  expect(await starCount(storage, 0)).toBeNull();
  expect(storage.getItem(PREF_KEYS.stars)).toBeNull();
});
