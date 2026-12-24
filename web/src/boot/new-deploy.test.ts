import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Notice } from '../lib/types/index.ts';
import { onceJudged } from '../lib/core/assets/lost-file.svelte.ts';
import { reloadWithoutStoredModels } from '../lib/core/assets/published-assets.ts';
import { offerReloadAfterDeploy } from './new-deploy.ts';

const reload = vi.fn();
beforeEach(() => {
  reload.mockClear();
  vi.stubGlobal('location', { pathname: '/', reload });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async () => new Response(null));
});
afterEach(() => vi.unstubAllGlobals());

function listening(lang: string) {
  const events = new EventTarget();
  const notices: Notice[] = [];
  const session = {
    notify: (notice: Notice) => void notices.push(notice),
    get state() {
      return { notice: notices.at(-1) ?? null };
    },
  };
  offerReloadAfterDeploy({ session, language: { current: lang } }, events);
  return { events, notices };
}

const lostChunk = (payload: Error) =>
  Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload });

test('a lazy chunk a newer deploy removed offers the reload, and its caller sees asset-updated', async () => {
  const { events, notices } = listening('en');
  const error = new TypeError('Failed to fetch dynamically imported module');
  const event = lostChunk(error);
  events.dispatchEvent(event);
  await vi.waitFor(() => expect(notices).toHaveLength(1));
  expect(notices).toEqual([
    {
      kind: 'error',
      key: 'start',
      text: 'A file on the server no longer matches this page; Planum has probably been updated. Reload to continue.',
      action: 'reload',
    },
  ]);
  expect(error).toHaveProperty('code', 'asset-updated');
  // Prevented, Vite would resolve the import to undefined rather than reject it.
  expect(event.defaultPrevented).toBe(false);
});

test('the notice is in the reader’s language', async () => {
  const { events, notices } = listening('fr');
  events.dispatchEvent(lostChunk(new TypeError('Failed to fetch dynamically imported module')));
  await vi.waitFor(() => expect(notices).toHaveLength(1));
  expect(notices).toEqual([
    {
      kind: 'error',
      key: 'start',
      text: 'Un fichier du serveur ne correspond plus à cette page ; Planum a probablement été mis à jour. Rechargez la page pour continuer.',
      action: 'reload',
    },
  ]);
});

const CONNECTION = 'A file could not be downloaded. Check the connection and try again.';

test('offline, a lost chunk is a failed download, not an update', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  const { events, notices } = listening('en');
  const error = new TypeError('Failed to fetch dynamically imported module');
  events.dispatchEvent(lostChunk(error));
  expect(error).toHaveProperty('code', 'asset-fetch');
  await vi.waitFor(() => expect(notices.map(({ text }) => text)).toEqual([CONNECTION]));
  expect(error).toHaveProperty('code', 'asset-fetch');
});

test('a lost connection the failed command has reported is not reported again', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: false });
  const { events, notices } = listening('en');
  const error = new TypeError('Failed to fetch dynamically imported module');
  events.dispatchEvent(lostChunk(error));
  onceJudged(error, () => {
    notices.push({ kind: 'error', key: 'cord', text: `Could not open it. ${CONNECTION}` });
  });
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  expect(notices.map(({ key }) => key)).toEqual(['cord']);
});

test('a server that does not answer is not called updated', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch');
  });
  const { events, notices } = listening('en');
  events.dispatchEvent(lostChunk(new TypeError('Failed to fetch dynamically imported module')));
  await vi.waitFor(() => expect(notices.map(({ text }) => text)).toEqual([CONNECTION]));
});

test('a reload pressed with no connection keeps the page and says why', async () => {
  const { notices } = listening('en');
  await reloadWithoutStoredModels();
  expect(reload).toHaveBeenCalledOnce();
  vi.stubGlobal('navigator', { onLine: false });
  await reloadWithoutStoredModels();
  expect(reload).toHaveBeenCalledOnce();
  expect(notices.map(({ text }) => text)).toEqual([CONNECTION]);
});
