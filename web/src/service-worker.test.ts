import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceWorkerCode } from '../build/published-files.ts';
import type { WorkerVersions } from '../build/published-files.ts';

describe('the service worker', () => {
  const ORIGIN = 'https://example.org';
  const versionOf = (body: string) => createHash('sha256').update(body).digest('hex').slice(0, 16);
  const bodyOf = (path: string) => `bytes:${path}`;

  /** The deploy's files, each published with the hash of the body the stub server returns for it. */
  function deploy(paths: string[]): WorkerVersions {
    return {
      base: '/neuroatlas/',
      files: Object.fromEntries(paths.map((path) => [path, versionOf(bodyOf(path))])),
      gunzipped: {},
      shell: ['assets/index-abc.js', 'assets/three-def.js'],
    };
  }

  const DEFAULT_FILES = [
    'models/bert/cortex-destrieux.glb',
    'models/bert/manifest.json',
    'models/bert/nextbrain.glb',
    'models/bert/structures.glb',
    'diffusion/snail-subject-1/bundles_af.left.trk.gz',
  ];

  type Handler = (event: unknown) => void;

  /** Loads the type-stripped worker the build writes into a stub of a worker scope. */
  async function bootWorker(published = deploy(DEFAULT_FILES)) {
    const listeners = new Map<string, Handler>();
    const storage = new Map<string, Map<string, Response>>();
    const fetched: string[] = [];
    const fetchOptions: (RequestInit | undefined)[] = [];
    const fetchedRequests: Request[] = [];
    const responses = new Map<
      string,
      {
        status: number;
        body: string | ReadableStream<Uint8Array>;
        redirected?: boolean;
        type?: string;
      }
    >();

    const cacheFor = (name: string) => {
      if (!storage.has(name)) storage.set(name, new Map());
      const entries = storage.get(name)!;
      return {
        // A key as the page's code passes it, or as `keys()` lists it.
        match: async (key: string | { key: string }) => {
          if (self.broken === 'match') throw new DOMException('No storage.', 'UnknownError');
          return entries.get(typeof key === 'string' ? key : key.key)?.clone();
        },
        put: async (key: string, value: Response) => {
          entries.set(String(key), value);
        },
        keys: async () =>
          [...entries.keys()].map((key) => ({ url: new URL(key, ORIGIN).href, key })),
        delete: async (request: { key: string }) => entries.delete(request.key),
      };
    };
    const caches = {
      open: async (name: string) => {
        if (self.broken === 'open') throw new DOMException('No storage.', 'UnknownError');
        return cacheFor(name);
      },
      has: async (name: string) => storage.has(name),
      keys: async () => [...storage.keys()],
      delete: async (name: string) => storage.delete(name),
    };
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (type: string, handler: Handler) => listeners.set(type, handler),
      skipped: false,
      claimed: false,
      /** Off, every fetch fails as a browser's does without a network. */
      online: true,
      /** Which Cache Storage call fails, as on a damaged profile. */
      broken: null as 'open' | 'match' | null,
      skipWaiting: () => {
        self.skipped = true;
      },
      clients: {
        claim: async () => {
          self.claimed = true;
        },
      },
    };
    const fetchStub = async (url: string | { url: string }, options?: RequestInit) => {
      const address = typeof url === 'string' ? url : url.url;
      if (!self.online) throw new TypeError('Failed to fetch');
      fetched.push(address);
      fetchOptions.push(options);
      if (url instanceof Request) fetchedRequests.push(url);
      const path = new URL(address, ORIGIN).pathname.replace('/neuroatlas/', '');
      const made = responses.get(path) ?? { status: 200, body: bodyOf(path) };
      const response = new Response(made.body, {
        status: made.status,
        ...(made.type && { headers: { 'Content-Type': made.type } }),
      });
      if (made.redirected) Object.defineProperty(response, 'redirected', { value: true });
      return response;
    };

    new Function('self', 'caches', 'fetch', await serviceWorkerCode(published))(
      self,
      caches,
      fetchStub,
    );

    /** The worker's answer to a page's request, and what it stays alive for. */
    const answer = async (url: string, method = 'GET', mode = 'cors', headers?: HeadersInit) => {
      let answered: Promise<Response> | undefined;
      const lifetime: Promise<unknown>[] = [];
      listeners.get('fetch')!({
        // A page's request; a navigation cannot be constructed outside a browser.
        request:
          mode === 'navigate' ? { method, url, mode } : new Request(url, { method, headers }),
        respondWith: (promise: Promise<Response>) => {
          answered = promise;
        },
        waitUntil: (promise: Promise<unknown>) => {
          lifetime.push(promise);
        },
      });
      return { response: await answered, lifetime };
    };
    /** The answer read whole by the page, after anything the worker kept alive to store has finished. */
    const request = async (...asked: Parameters<typeof answer>) => {
      const { response, lifetime } = await answer(...asked);
      if (!response) return undefined;
      const bytes = await response.arrayBuffer();
      await Promise.all(lifetime);
      return new Response(bytes, response);
    };
    /** The page hands over a file it downloaded before the worker controlled it. */
    const handOver = async (url: string, body: string, headers: [string, string][] = []) => {
      const lifetime: Promise<unknown>[] = [];
      listeners.get('message')!({
        data: { url, headers, body: new Blob([body]) },
        waitUntil: (promise: Promise<unknown>) => lifetime.push(promise),
      });
      await Promise.all(lifetime);
    };
    const install = async () => {
      let finished: Promise<unknown> | undefined;
      listeners.get('install')!({
        waitUntil: (promise: Promise<unknown>) => (finished = promise),
      });
      await finished;
    };
    const activate = async () => {
      let finished: Promise<unknown> | undefined;
      listeners.get('activate')!({
        waitUntil: (promise: Promise<unknown>) => (finished = promise),
      });
      await finished;
    };
    return {
      self,
      listeners,
      storage,
      fetched,
      fetchOptions,
      fetchedRequests,
      responses,
      answer,
      request,
      handOver,
      install,
      activate,
      published,
    };
  }
  type Worker = Awaited<ReturnType<typeof bootWorker>>;

  const urlOf = (
    worker: Worker,
    path: string,
    version: string | null = worker.published.files[path],
  ) => `${ORIGIN}/neuroatlas/${path}${version === null ? '' : `?v=${version}`}`;
  const stored = (worker: Worker) => [...(worker.storage.get('planum-models')?.keys() ?? [])];

  it('SW-02 stores a published file on first request and serves it from storage after', async () => {
    const worker = await bootWorker();
    const url = urlOf(worker, 'models/bert/cortex-destrieux.glb');
    await worker.request(url);
    expect(worker.fetched).toHaveLength(1);
    const again = await worker.request(url);
    expect(worker.fetched).toHaveLength(1);
    expect(await again!.text()).toBe(bodyOf('models/bert/cortex-destrieux.glb'));
  });

  it('SW-02 stores metadata and diffusion files, which are content-versioned too', async () => {
    const worker = await bootWorker();
    for (const path of [
      'models/bert/manifest.json',
      'diffusion/snail-subject-1/bundles_af.left.trk.gz',
    ]) {
      expect(await worker.request(urlOf(worker, path))).toBeTruthy();
    }
    expect(stored(worker)).toHaveLength(2);
  });

  it('SW-03 intercepts only versioned files of the published trees and the build’s own files', async () => {
    const worker = await bootWorker();
    const path = 'models/bert/cortex-destrieux.glb';
    expect(await worker.request(urlOf(worker, path, null))).toBeUndefined();
    // Not 16 hexadecimal digits, so no build wrote it.
    for (const version of ['', '1', 'previousdeploy00', `${worker.published.files[path]}0`]) {
      expect(await worker.request(urlOf(worker, path, version)), version).toBeUndefined();
    }
    // A version, but of a file outside the trees whose files are published by version.
    const elsewhere = versionOf(bodyOf('references.json'));
    for (const file of ['references.json', 'scan-tools/mris_register.wasm', 'modelsbeside/a.glb']) {
      expect(await worker.request(urlOf(worker, file, elsewhere)), file).toBeUndefined();
    }
    expect(
      await worker.request(
        `https://elsewhere.test/neuroatlas/${path}?v=${worker.published.files[path]}`,
      ),
    ).toBeUndefined();
    expect(await worker.request(urlOf(worker, path), 'POST')).toBeUndefined();
    expect(await worker.request(`https://elsewhere.test/neuroatlas/assets/a-1.js`)).toBeUndefined();
    expect(await worker.request(`${ORIGIN}/assets/outside-the-base.js`)).toBeUndefined();
    expect(await worker.request(`${ORIGIN}/neuroatlas/assets/a-1.js`, 'POST')).toBeUndefined();
    expect(await worker.request(`${ORIGIN}/neuroatlas/sw.js`)).toBeUndefined();
    expect(worker.fetched).toEqual([]);
    expect(await worker.request(`${ORIGIN}/neuroatlas/assets/index-abc.js`)).toBeTruthy();
  });

  it('SW-04 never stores a failed, partial or mismatched download', async () => {
    const worker = await bootWorker();
    const path = 'models/bert/nextbrain.glb';
    for (const made of [
      { status: 502, body: 'gateway' },
      { status: 206, body: 'half' },
      { status: 200, body: 'bytes from another deploy' },
    ]) {
      worker.responses.set(path, made);
      await worker.request(urlOf(worker, path));
      expect(stored(worker)).toEqual([]);
    }
    worker.responses.delete(path);
    await worker.request(urlOf(worker, path));
    expect(stored(worker)).toHaveLength(1);
  });

  describe('SW-16 a download the page stops reading', () => {
    const path = 'models/bert/nextbrain.glb';
    const chunk = (index: number) => new Uint8Array([index]);

    /** A file of 100 chunks, each made only when the worker asks for it. */
    function slowFile() {
      const file = { sent: 0, closed: false };
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            controller.enqueue(chunk(file.sent));
            file.sent += 1;
            if (file.sent === 100) controller.close();
          },
          cancel() {
            file.closed = true;
          },
        },
        { highWaterMark: 0 },
      );
      return { file, body };
    }

    it('stops arriving, and goes on with the page', async () => {
      const worker = await bootWorker();
      const { file, body } = slowFile();
      const bytes = new Uint8Array(100).map((_, index) => index);
      const version = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
      worker.responses.set(path, { status: 200, body });
      const { response, lifetime } = await worker.answer(urlOf(worker, path, version));
      const reader = response!.body!.getReader();
      await reader.read();
      await new Promise((resolve) => setTimeout(resolve));
      expect(file.sent).toBeLessThan(5);
      while (!(await reader.read()).done);
      await Promise.all(lifetime);
      expect(file.sent).toBe(100);
      expect(stored(worker)).toEqual([`/neuroatlas/${path}?v=${version}`]);
    });

    it('is closed when the page gives it up, and not stored', async () => {
      const worker = await bootWorker();
      const { file, body } = slowFile();
      worker.responses.set(path, { status: 200, body });
      const { response, lifetime } = await worker.answer(urlOf(worker, path));
      const reader = response!.body!.getReader();
      await reader.read();
      await reader.cancel();
      await Promise.all(lifetime);
      expect(file.closed).toBe(true);
      expect(stored(worker)).toEqual([]);
    });

    it('fails for the page when the network does, and is not stored', async () => {
      const worker = await bootWorker();
      const body = new ReadableStream<Uint8Array>({
        pull: (controller) => controller.error(new TypeError('network error')),
      });
      worker.responses.set(path, { status: 200, body });
      const { response, lifetime } = await worker.answer(urlOf(worker, path));
      await expect(response!.arrayBuffer()).rejects.toThrow('network error');
      await Promise.all(lifetime);
      expect(stored(worker)).toEqual([]);
    });
  });

  describe('SW-14 a file a newer deploy publishes', () => {
    const path = 'models/bert/structures.glb';
    const newer = 'the next deploy’s structures';

    it('is stored under the version its address names and served from storage after', async () => {
      const worker = await bootWorker();
      const url = urlOf(worker, path, versionOf(newer));
      worker.responses.set(path, { status: 200, body: newer });
      expect(await (await worker.request(url))!.text()).toBe(newer);
      expect(worker.fetchedRequests[0]?.cache).toBe('no-cache');
      expect(await (await worker.request(url))!.text()).toBe(newer);
      expect(worker.fetched).toHaveLength(1);
      expect(stored(worker)).toEqual([`/neuroatlas/${path}?v=${versionOf(newer)}`]);
    });

    it('is stored beside this deploy’s version, and each address gets its own bytes', async () => {
      const worker = await bootWorker();
      await worker.request(urlOf(worker, path));
      worker.responses.set(path, { status: 200, body: newer });
      await worker.request(urlOf(worker, path, versionOf(newer)));
      worker.self.online = false;
      expect(await (await worker.request(urlOf(worker, path)))!.text()).toBe(bodyOf(path));
      expect(await (await worker.request(urlOf(worker, path, versionOf(newer))))!.text()).toBe(
        newer,
      );
    });

    it('is stored though this deploy has no file of that name', async () => {
      const worker = await bootWorker();
      const added = 'diffusion/bert/added.tract.gz';
      await worker.request(urlOf(worker, added, versionOf(bodyOf(added))));
      expect(stored(worker)).toEqual([`/neuroatlas/${added}?v=${versionOf(bodyOf(added))}`]);
    });

    it('is not stored from a failed, partial, redirected or mismatched answer', async () => {
      const worker = await bootWorker();
      for (const made of [
        { status: 502, body: newer },
        { status: 206, body: newer },
        { status: 200, body: newer, redirected: true },
        // The server still sends this deploy’s bytes, whose own version is known.
        { status: 200, body: bodyOf(path) },
      ]) {
        worker.responses.set(path, made);
        const answer = await worker.request(urlOf(worker, path, versionOf(newer)));
        expect(answer!.status).toBe(made.status);
        expect(stored(worker)).toEqual([]);
      }
    });

    it('is not stored from contents only this deploy’s version of a .gz decodes to', async () => {
      const gz = 'diffusion/snail-subject-1/bundles_af.left.trk.gz';
      const published = deploy(DEFAULT_FILES);
      published.gunzipped[gz] = versionOf('decoded tract');
      const worker = await bootWorker(published);
      worker.responses.set(gz, { status: 200, body: 'decoded tract' });
      await worker.request(urlOf(worker, gz, versionOf('the next deploy’s tract')));
      expect(stored(worker)).toEqual([]);
    });

    it('is kept by the deploy that publishes it, which deletes the version it replaced', async () => {
      const first = await bootWorker();
      await first.request(urlOf(first, path));
      first.responses.set(path, { status: 200, body: newer });
      await first.request(urlOf(first, path, versionOf(newer)));
      const second = await bootWorker({
        ...first.published,
        files: { ...first.published.files, [path]: versionOf(newer) },
      });
      second.storage.set('planum-models', first.storage.get('planum-models')!);
      await second.activate();
      expect(stored(second)).toEqual([`/neuroatlas/${path}?v=${versionOf(newer)}`]);
      expect(await (await second.request(urlOf(second, path)))!.text()).toBe(newer);
      expect(second.fetched).toEqual([]);
    });

    it('is stored when the page hands it over, on the same check', async () => {
      const worker = await bootWorker();
      const url = urlOf(worker, path, versionOf(newer));
      await worker.handOver(url, bodyOf(path));
      expect(stored(worker)).toEqual([]);
      await worker.handOver(url, newer);
      expect(stored(worker)).toEqual([`/neuroatlas/${path}?v=${versionOf(newer)}`]);
    });
  });

  it('SW-06 deletes on a new deploy only the files it no longer publishes', async () => {
    const first = await bootWorker();
    for (const path of ['models/bert/cortex-destrieux.glb', 'models/bert/structures.glb']) {
      await first.request(urlOf(first, path));
    }
    const second = await bootWorker({
      ...first.published,
      files: { ...first.published.files, 'models/bert/structures.glb': 'changedstructure' },
    });
    second.storage.set('planum-models', first.storage.get('planum-models')!);
    second.storage.set('neuroatlas-models', new Map([['/old.glb', new Response('')]]));
    second.storage.set('neuroatlas-models-oldglobal', new Map([['/old.glb', new Response('')]]));
    second.storage.set('something-else', new Map([['/keep', new Response('')]]));
    await second.activate();
    expect([...second.storage.keys()].sort()).toEqual(['planum-models', 'something-else']);
    expect(stored(second)).toEqual([
      `/neuroatlas/models/bert/cortex-destrieux.glb?v=${first.published.files['models/bert/cortex-destrieux.glb']}`,
    ]);
    expect(second.self.claimed).toBe(true);
  });

  it('SW-07 takes over immediately rather than waiting for every tab to close', async () => {
    const worker = await bootWorker();
    await worker.install();
    expect(worker.self.skipped).toBe(true);
  });

  describe('SW-13 the page and build files stored at install', () => {
    const page = `${ORIGIN}/neuroatlas/`;
    const builtFiles = (worker: Worker) => [...(worker.storage.get('planum-assets')?.keys() ?? [])];
    const offline = (worker: Worker) => {
      worker.self.online = false;
    };

    it('are this deploy’s page, revalidated, and every build file', async () => {
      const worker = await bootWorker();
      worker.responses.set('', { status: 200, body: '<!doctype html>', type: 'text/html' });
      await worker.install();
      expect(builtFiles(worker).sort()).toEqual([
        '/neuroatlas/assets/index-abc.js',
        '/neuroatlas/assets/three-def.js',
      ]);
      expect(worker.fetchOptions[worker.fetched.indexOf('/neuroatlas/')]?.cache).toBe('no-cache');
      expect([...worker.storage.get('planum-page')!.keys()]).toEqual(['/neuroatlas/']);
    });

    it('open the app without a network, and nothing else', async () => {
      const worker = await bootWorker();
      await worker.install();
      offline(worker);
      for (const url of [page, `${page}index.html`, `${page}?lang=fr`]) {
        const answer = await worker.request(url, 'GET', 'navigate');
        expect(await answer!.text(), url).toBe(bodyOf(''));
      }
      await expect(worker.request(`${page}docs/index.html`, 'GET', 'navigate')).rejects.toThrow();
      const script = await worker.request(`${page}assets/index-abc.js`);
      expect(await script!.text()).toBe(bodyOf('assets/index-abc.js'));
    });

    it('never answer a navigation while the network does', async () => {
      const worker = await bootWorker();
      await worker.install();
      worker.responses.set('', { status: 200, body: 'the deploy now' });
      const answer = await worker.request(page, 'GET', 'navigate');
      expect(await answer!.text()).toBe('the deploy now');
    });

    it('fail the install on a file that does not arrive whole, storing no page', async () => {
      const worker = await bootWorker();
      worker.responses.set('assets/three-def.js', { status: 404, body: 'gone' });
      await expect(worker.install()).rejects.toThrow(
        '/neuroatlas/assets/three-def.js answered 404',
      );
      expect(worker.storage.has('planum-page')).toBe(false);
    });

    it('fail the install on a page sent in a build file’s place', async () => {
      const worker = await bootWorker();
      worker.responses.set('assets/three-def.js', {
        status: 200,
        body: '<!doctype html>',
        type: 'text/html',
      });
      await expect(worker.install()).rejects.toThrow('/neuroatlas/assets/three-def.js');
      expect(builtFiles(worker)).not.toContain('/neuroatlas/assets/three-def.js');
      expect(worker.storage.has('planum-page')).toBe(false);
    });

    it('replace a page an earlier worker stored as a build file', async () => {
      const worker = await bootWorker();
      const key = '/neuroatlas/assets/index-abc.js';
      const page = new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
      worker.storage.set('planum-assets', new Map([[key, page]]));
      await worker.install();
      expect(await worker.storage.get('planum-assets')!.get(key)!.text()).toBe(
        bodyOf('assets/index-abc.js'),
      );
    });

    it('stamp a build file stored earlier again, so pruning keeps the current build', async () => {
      const worker = await bootWorker();
      let now = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000));
      await worker.request(`${page}assets/index-abc.js`);
      await worker.install();
      const stamp = (key: string) =>
        Number(worker.storage.get('planum-assets')!.get(key)!.headers.get('x-planum-stored'));
      expect(stamp('/neuroatlas/assets/index-abc.js')).toBeGreaterThan(1000);
      // Already held: taken from storage, not fetched again.
      expect(worker.fetched.filter((url) => url.endsWith('index-abc.js'))).toHaveLength(1);
    });
  });

  it('SW-08 revalidates when filling the cache instead of trusting the HTTP cache', async () => {
    const worker = await bootWorker();
    const url = urlOf(worker, 'models/bert/structures.glb');
    await worker.request(url, 'GET', 'cors', { 'X-Page': 'mine' });
    expect(worker.fetchedRequests[0]?.cache).toBe('no-cache');
    // The page's own request, rebuilt: a browser carries its priority over as it does its headers.
    expect(worker.fetchedRequests[0]?.url).toBe(url);
    expect(worker.fetchedRequests[0]?.headers.get('X-Page')).toBe('mine');
  });

  it('SW-09 always revalidates the page itself, whatever the build files it holds', async () => {
    const worker = await bootWorker();
    await worker.request(`${ORIGIN}/neuroatlas/assets/index-abc.js`);
    expect(await worker.request(`${ORIGIN}/neuroatlas/`, 'GET', 'navigate')).toBeTruthy();
    expect(worker.fetched).toEqual([
      `${ORIGIN}/neuroatlas/assets/index-abc.js`,
      `${ORIGIN}/neuroatlas/`,
    ]);
    expect(worker.fetchOptions[1]?.cache).toBe('no-cache');
    expect(await worker.request(`${ORIGIN}/neuroatlas/`, 'GET', 'navigate')).toBeTruthy();
    expect(worker.fetched).toHaveLength(3);
  });

  it('SW-05 stores a .gz file a server decodes on the way by the hash of its contents', async () => {
    const path = 'diffusion/snail-subject-1/bundles_af.left.trk.gz';
    const published = deploy(DEFAULT_FILES);
    published.gunzipped[path] = versionOf('decoded tract');
    const worker = await bootWorker(published);
    worker.responses.set(path, { status: 200, body: 'decoded tract' });
    await worker.request(urlOf(worker, path));
    expect(stored(worker)).toHaveLength(1);
  });

  it('SW-11 stores a file the page downloaded before it took control, on its own check, and serves it after', async () => {
    const worker = await bootWorker();
    const path = 'models/bert/cortex-destrieux.glb';
    const url = urlOf(worker, path);
    await worker.handOver(url, bodyOf(path), [['content-type', 'model/gltf-binary']]);
    expect(stored(worker)).toEqual([new URL(url).pathname + new URL(url).search]);
    const served = await worker.request(url);
    expect(worker.fetched).toEqual([]);
    expect(await served!.text()).toBe(bodyOf(path));
    expect(served!.headers.get('content-type')).toBe('model/gltf-binary');
  });

  it('SW-11 refuses handed-over bytes that are not the version their address names of a published file', async () => {
    const worker = await bootWorker();
    const path = 'models/bert/structures.glb';
    await worker.handOver(urlOf(worker, path), 'bytes from another deploy');
    await worker.handOver(urlOf(worker, path, 'previousdeploy00'), bodyOf(path));
    await worker.handOver(`${ORIGIN}/neuroatlas/models/bert/unpublished.glb?v=1`, bodyOf(path));
    await worker.handOver(
      `https://elsewhere.test/neuroatlas/${path}?v=${worker.published.files[path]}`,
      bodyOf(path),
    );
    expect(stored(worker)).toEqual([]);
    expect(worker.fetched).toEqual([]);
  });

  it('SW-11 keeps the copy it already stored rather than a handed-over one', async () => {
    const worker = await bootWorker();
    const path = 'models/bert/manifest.json';
    const url = urlOf(worker, path);
    await worker.request(url);
    const key = stored(worker)[0]!;
    const kept = worker.storage.get('planum-models')!.get(key);
    await worker.handOver(url, bodyOf(path));
    expect(worker.storage.get('planum-models')!.get(key)).toBe(kept);
  });

  describe.each(['open', 'match'] as const)('SW-15 while Cache Storage fails to %s', (broken) => {
    it('fetches the file asked for as ever, stores nothing and logs why', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const worker = await bootWorker();
      const model = 'models/bert/structures.glb';
      const chunk = 'assets/tracts-Ab12Cd34.js';
      worker.self.broken = broken;
      const served = await worker.request(urlOf(worker, model));
      expect(await served!.text()).toBe(bodyOf(model));
      expect(await (await worker.request(`${ORIGIN}/neuroatlas/${chunk}`))!.text()).toBe(
        bodyOf(chunk),
      );
      expect(worker.fetchedRequests.map(({ url, cache }) => [url, cache])).toEqual([
        [urlOf(worker, model), 'no-cache'],
        [`${ORIGIN}/neuroatlas/${chunk}`, 'default'],
      ]);
      expect([...worker.storage.values()].flatMap((entries) => [...entries.keys()])).toEqual([]);
      expect(log).toHaveBeenCalledTimes(2);
    });
  });

  describe('SW-12 the build’s hashed files', () => {
    const chunk = 'assets/tracts-Ab12Cd34.js';
    const builtFiles = (worker: Worker) => [...(worker.storage.get('planum-assets')?.keys() ?? [])];

    it('are fetched once, as the page asked, and served from storage after', async () => {
      const worker = await bootWorker();
      const first = await worker.request(`${ORIGIN}/neuroatlas/${chunk}`, 'GET', 'cors', {
        'X-Page': 'mine',
      });
      expect(await first!.text()).toBe(bodyOf(chunk));
      // The name is the version: no revalidation, and the page's own request with its priority.
      expect(worker.fetchedRequests[0]?.cache).toBe('default');
      expect(worker.fetchedRequests[0]?.headers.get('X-Page')).toBe('mine');
      expect(builtFiles(worker)).toEqual([`/neuroatlas/${chunk}`]);
      const again = await worker.request(`${ORIGIN}/neuroatlas/${chunk}`);
      expect(worker.fetched).toHaveLength(1);
      expect(await again!.text()).toBe(bodyOf(chunk));
    });

    it('still load in a tab left open across a deploy that removed them from the server', async () => {
      const worker = await bootWorker();
      await worker.request(`${ORIGIN}/neuroatlas/${chunk}`);
      worker.responses.set(chunk, { status: 404, body: 'gone' });
      const later = await worker.request(`${ORIGIN}/neuroatlas/${chunk}`);
      expect(later!.status).toBe(200);
      expect(await later!.text()).toBe(bodyOf(chunk));
      expect(worker.fetched).toHaveLength(1);
    });

    it('are never stored from a failed or partial answer, which the page still gets', async () => {
      const worker = await bootWorker();
      for (const made of [
        { status: 404, body: 'gone' },
        { status: 206, body: 'half' },
        // A captive portal's sign-in page, or a host's page for every address.
        { status: 200, body: '<!doctype html>', type: 'text/html; charset=utf-8' },
      ]) {
        worker.responses.set(chunk, made);
        expect((await worker.request(`${ORIGIN}/neuroatlas/${chunk}`))!.status).toBe(made.status);
        expect(builtFiles(worker)).toEqual([]);
      }
    });

    it('stored as a page by an earlier worker are fetched again and replaced', async () => {
      const worker = await bootWorker();
      const key = `/neuroatlas/${chunk}`;
      const page = new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
      worker.storage.set('planum-assets', new Map([[key, page]]));
      const answer = await worker.request(`${ORIGIN}${key}`);
      expect(await answer!.text()).toBe(bodyOf(chunk));
      worker.self.online = false;
      const offline = await worker.request(`${ORIGIN}${key}`);
      expect(await offline!.text()).toBe(bodyOf(chunk));
    });

    it('of three builds are kept, the last stored first, trimmed at each page load', async () => {
      const worker = await bootWorker();
      let now = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000));
      const kept = 3 * worker.published.shell.length;
      const names = Array.from({ length: kept + 2 }, (_, index) => `assets/chunk-${index}.js`);
      for (const name of names) await worker.request(`${ORIGIN}/neuroatlas/${name}`);
      expect(builtFiles(worker)).toHaveLength(kept + 2);
      await worker.request(`${ORIGIN}/neuroatlas/`, 'GET', 'navigate');
      expect(builtFiles(worker).sort()).toEqual(
        names
          .slice(2)
          .map((name) => `/neuroatlas/${name}`)
          .sort(),
      );
    });

    it('of the current build all stay through a page load, however many it has', async () => {
      const published = deploy(DEFAULT_FILES);
      published.shell = Array.from({ length: 400 }, (_, index) => `assets/chunk-${index}.js`);
      const worker = await bootWorker(published);
      await worker.install();
      await worker.request(`${ORIGIN}/neuroatlas/`, 'GET', 'navigate');
      expect(builtFiles(worker)).toHaveLength(400);
    });

    it('leave no store behind a page load that found none', async () => {
      const worker = await bootWorker();
      await worker.request(`${ORIGIN}/neuroatlas/`, 'GET', 'navigate');
      expect([...worker.storage.keys()]).toEqual([]);
    });
  });
});
