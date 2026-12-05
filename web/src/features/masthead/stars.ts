import { REPOSITORY_API } from '../../lib/core/methods.ts';
import { defaultStorage, PREF_KEYS, readPref, writePref } from '../../lib/state/prefs.ts';

/** How long a count is reused: GitHub answers 60 unauthenticated requests an hour per address. */
export const STARS_KEPT_MS = 60 * 60 * 1000;

/**
 * The repository's stargazer count, stored as "<count> <epoch ms>" for an hour. Null when GitHub
 * gives none: offline, refused by the page's policy, or over the rate limit (403).
 */
export async function starCount(
  storage: Storage | null = defaultStorage(),
  now = Date.now(),
): Promise<number | null> {
  const [count, at] = (readPref(PREF_KEYS.stars, storage) ?? '').split(' ').map(Number);
  if (Number.isInteger(count) && now - at! < STARS_KEPT_MS) return count!;
  const response = await fetch(REPOSITORY_API).catch(() => null);
  if (!response?.ok) return null;
  const { stargazers_count: fresh } = (await response.json()) as { stargazers_count?: unknown };
  if (!Number.isInteger(fresh)) return null;
  writePref(PREF_KEYS.stars, `${fresh} ${now}`, storage);
  return fresh as number;
}
