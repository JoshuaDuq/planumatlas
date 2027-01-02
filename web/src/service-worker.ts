/**
 * Repeat-visit caching for the published anatomy and diffusion data.
 *
 * The model is the expensive part of this site and the part that changes
 * least, yet the app asks for it with `no-cache`, and the HTTP cache lets it
 * go after ten minutes. This worker keeps it across visits.
 *
 * Every published file is requested as `<path>?v=<its own content hash>`, and
 * the build writes the current map of those versions in below. A file is stored
 * only once its bytes hash to the version its URL names; on activation, entries
 * whose URL the deploy no longer publishes are deleted, and nothing else. A
 * deploy that changes one file therefore re-downloads that file alone. The first
 * visit after a deploy still runs under the previous deploy's worker, which
 * stores the new versions on the same check for the worker that replaces it.
 *
 * The page registers this worker only once it has started, so it hands over
 * the files it downloaded before then; they are stored on the same terms.
 *
 * The build's scripts, styles and fonts under `assets/` are named by their own
 * hash, so a stored copy never goes stale: they are served from storage first.
 * A tab left open across a deploy, which replaces them on the server, can then
 * still load the lazy code it has loaded before (anything else gets the
 * "Planum was updated" notice). The `ASSET_LIMIT` most recently stored are
 * kept; each page load drops the rest.
 *
 * Installing stores this deploy's page and all of its build files. Navigations
 * still go to the network first, so the page is never older than the deploy;
 * only when the network fails is the stored page served. The site then opens
 * offline with every view whose data an earlier visit downloaded.
 *
 * The build type-strips this file to `sw.js` (build/published-files.ts).
 */

declare const __PUBLISHED_VERSIONS__: import('./lib/core/assets/published-files.ts').WorkerVersions;

const PUBLISHED = __PUBLISHED_VERSIONS__;
const CACHE = 'planum-models';
const ASSETS = 'planum-assets';
const PAGE = 'planum-page';
// Every file of a build is stored at install: three builds' worth, so no current file is dropped.
const ASSET_LIMIT = 3 * PUBLISHED.shell.length;
// When the worker stored an asset, in milliseconds since the epoch; the oldest are dropped first.
const STORED_AT = 'x-planum-stored';
// The trees whose files are requested by version: `models`, `diffusion`, `histology`.
const TREES = new Set(Object.keys(PUBLISHED.files).map((path) => path.split('/')[0]));
const worker = self as unknown as ServiceWorkerGlobalScope;

/** A same-origin URL's path from the published root, or null. */
function publishedPath(url: URL): string | null {
  if (url.origin !== worker.location.origin || !url.pathname.startsWith(PUBLISHED.base))
    return null;
  return decodeURIComponent(url.pathname.slice(PUBLISHED.base.length));
}

/** The path of the file a URL asks for, when it asks for the version this deploy publishes; else null. */
function currentPath(url: URL): string | null {
  const path = publishedPath(url);
  return path !== null &&
    path in PUBLISHED.files &&
    url.searchParams.get('v') === PUBLISHED.files[path]
    ? path
    : null;
}

/** Whether a URL asks for a published file by version, this deploy's or another's. */
function isVersionedFile(url: URL): boolean {
  const tree = publishedPath(url)?.split('/')[0];
  return (
    tree !== undefined && TREES.has(tree) && /^[0-9a-f]{16}$/.test(url.searchParams.get('v') ?? '')
  );
}

async function versionOf(buffer: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return [...digest.subarray(0, 8)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

/** Whether a same-origin URL is one of the build's hashed files. */
function isBuildAsset(url: URL): boolean {
  return (
    url.origin === worker.location.origin && url.pathname.startsWith(`${PUBLISHED.base}assets/`)
  );
}

/** Whether a response is whole and final, so it may be stored. */
const whole = (response: Response) => response.status === 200 && !response.redirected;

/**
 * Whether a response is a page. No build file is one: under such a name it is a captive portal's
 * sign-in page or a host's page for every address, sent with status 200.
 */
const isPage = (response: Response) =>
  (response.headers.get('Content-Type') ?? '').startsWith('text/html');

/** A copy of a response to store, stamped with when it was stored. */
function stamped(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set(STORED_AT, String(Date.now()));
  return new Response(response.body, { status: 200, headers });
}

/** A cache and what it holds under a key; no cache where storage fails, so nothing is stored either. */
async function lookUp(name: string, key: string): Promise<{ cache?: Cache; stored?: Response }> {
  try {
    const cache = await caches.open(name);
    const stored = await cache.match(key);
    return stored ? { cache, stored } : { cache };
  } catch (error) {
    console.error(`Cache storage failed; ${key} is fetched instead.`, error);
    return {};
  }
}

/** A build file from storage, else from the network, stored when it arrives whole. */
async function buildAsset(event: FetchEvent, key: string): Promise<Response> {
  const { cache, stored } = await lookUp(ASSETS, key);
  if (stored && !isPage(stored)) return stored;
  // Its name is its content's hash, so the HTTP cache cannot hold other bytes under it.
  const response = await fetch(event.request);
  if (cache && whole(response) && !isPage(response)) {
    event.waitUntil(cache.put(key, stamped(response.clone())));
  }
  return response;
}

/**
 * This deploy's page and build files, for a later visit without a network. A file already stored
 * is stamped again, so pruning keeps the current build. Any failure fails the install, which the
 * next page load tries again.
 */
async function storeShell(): Promise<void> {
  const cache = await caches.open(ASSETS);
  await Promise.all(
    PUBLISHED.shell.map(async (path) => {
      const key = `${PUBLISHED.base}${path}`;
      const stored = await cache.match(key);
      const response = stored && !isPage(stored) ? stored : await fetch(key);
      if (!whole(response)) throw new Error(`${key} answered ${response.status}`);
      if (isPage(response)) throw new Error(`${key} answered with a page`);
      await cache.put(key, stamped(response));
    }),
  );
  const page = await fetch(PUBLISHED.base, { cache: 'no-cache' });
  if (!whole(page)) throw new Error(`${PUBLISHED.base} answered ${page.status}`);
  await (await caches.open(PAGE)).put(PUBLISHED.base, page);
}

/** The page stored at install, for a navigation to the app that found no network. */
async function storedPage(url: URL): Promise<Response | undefined> {
  const app =
    url.origin === worker.location.origin &&
    (url.pathname === PUBLISHED.base || url.pathname === `${PUBLISHED.base}index.html`);
  if (!app || !(await caches.has(PAGE))) return undefined;
  return (await caches.open(PAGE)).match(PUBLISHED.base);
}

/** Keep the `ASSET_LIMIT` build files stored last. */
async function pruneAssets(): Promise<void> {
  if (!(await caches.has(ASSETS))) return;
  const cache = await caches.open(ASSETS);
  const entries = await Promise.all(
    (await cache.keys()).map(async (request) => ({
      request,
      stored: Number((await cache.match(request))?.headers.get(STORED_AT)),
    })),
  );
  entries.sort((a, b) => b.stored - a.stored);
  for (const { request } of entries.slice(ASSET_LIMIT)) await cache.delete(request);
}

/** A versioned file's key in storage. */
const keyOf = (url: URL) => url.pathname + url.search;

/**
 * A body as the page reads it, and its bytes once it has read them all, or null where it did not. A
 * clone would read on by itself, and keep downloading a file the page has given up.
 */
function gathered(source: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const reader = source.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let settle!: (bytes: Blob | null) => void;
  const received = new Promise<Blob | null>((resolve) => (settle = resolve));
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          settle(new Blob(chunks));
        } else {
          chunks.push(value);
          controller.enqueue(value);
        }
      } catch (error) {
        controller.error(error);
        settle(null);
      }
    },
    cancel(reason) {
      settle(null);
      return reader.cancel(reason);
    },
  });
  return { body, received };
}

/** Store the bytes a URL answered with only if they hash to the version it names. */
async function store(url: URL, bytes: ArrayBuffer, headers: HeadersInit) {
  const received = await versionOf(bytes);
  if (received !== url.searchParams.get('v')) {
    // A `.gz` file a server sends with Content-Encoding arrives as its contents, whose hash is
    // known for this deploy's version alone.
    const path = currentPath(url);
    if (path === null || received !== PUBLISHED.gunzipped[path]) return;
  }
  const cache = await caches.open(CACHE);
  await cache.put(keyOf(url), new Response(bytes, { status: 200, headers }));
}

worker.addEventListener('install', (event) => {
  void worker.skipWaiting();
  event.waitUntil(storeShell());
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        // Caches from before the rename to Planum, including the one per model
        // version kept before files were versioned one by one.
        if (name.startsWith('neuroatlas-models')) await caches.delete(name);
      }
      const cache = await caches.open(CACHE);
      for (const request of await cache.keys()) {
        if (currentPath(new URL(request.url)) === null) await cache.delete(request);
      }
      await worker.clients.claim();
    })(),
  );
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // The page carries the versions its requests ask for, and GitHub Pages lets
  // the browser keep it ten minutes, so it is always revalidated.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((response) => (response.redirected ? fetch(request) : response))
        .catch(() => fetch(request))
        .catch(async (error: unknown) => {
          const page = await storedPage(new URL(request.url));
          if (page) return page;
          throw error;
        }),
    );
    event.waitUntil(pruneAssets());
    return;
  }
  const url = new URL(request.url);
  if (isBuildAsset(url)) {
    event.respondWith(buildAsset(event, url.pathname));
    return;
  }
  if (!isVersionedFile(url)) return;

  event.respondWith(
    (async () => {
      const { cache, stored } = await lookUp(CACHE, keyOf(url));
      if (stored) return stored;
      // Revalidate: the HTTP cache may still hold bytes from before the deploy. Built from the
      // page's request, so it keeps that request's priority.
      const response = await fetch(new Request(request, { cache: 'no-cache' }));
      // A partial, failed or mismatched response must not become the copy every
      // later visit gets; the page sees it and reports it.
      if (!cache || !whole(response)) return response;
      const { body, received } = gathered(response.body!);
      event.waitUntil(
        received.then(async (file) => {
          if (file) await store(url, await file.arrayBuffer(), response.headers);
        }),
      );
      return new Response(body, { status: 200, headers: response.headers });
    })(),
  );
});

// A file the page downloaded before this worker controlled it (asset-cache.ts `handOverUnseen`).
worker.addEventListener('message', (event) => {
  const { url, headers, body } = event.data as {
    url: string;
    headers: [string, string][];
    body: Blob;
  };
  const address = new URL(url);
  if (!isVersionedFile(address)) return;
  event.waitUntil(
    (async () => {
      if (await (await caches.open(CACHE)).match(keyOf(address))) return;
      await store(address, await body.arrayBuffer(), headers);
    })(),
  );
});
