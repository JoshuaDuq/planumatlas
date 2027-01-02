import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAsset,
  giveWay,
  handOverUnseen,
  hasten,
  withoutGivingWay,
  type AssetProgress,
  type UnseenFile,
} from './asset-cache.ts';
import { versionOf } from './published-assets.ts';
import { publish, recordOf, sha256 } from './published-test-support.ts';

const bytesOf = (count: number) => new Uint8Array(count).map((_, i) => i + 1);

function responseFor(count: number) {
  const body = bytesOf(count);
  return new Response(body, {
    status: 200,
    headers: { 'Content-Length': String(body.byteLength) },
  });
}

// The unit files share one realm and module cache (isolate: false). The hand-over tests publish into
// modules they import afresh and stub navigator: leave neither to the next file.
afterAll(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('fetchAsset', () => {
  it('reuses an in-flight request and fans progress out to every listener', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => responseFor(8));
    const seenA: AssetProgress[] = [];
    const seenB: AssetProgress[] = [];
    const a = fetchAsset('https://example.test/a.glb', {
      onProgress: (event) => seenA.push({ ...event }),
    });
    const b = fetchAsset('https://example.test/a.glb', {
      onProgress: (event) => seenB.push({ ...event }),
    });
    const [left, right] = await Promise.all([a, b]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(left.byteLength).toBe(8);
    expect(right.byteLength).toBe(8);
    expect(seenA.at(-1)).toEqual({ loaded: 8, total: 8 });
    expect(seenB.at(-1)).toEqual({ loaded: 8, total: 8 });
  });

  it('consumes a head-started response instead of opening a second download', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    vi.stubGlobal('__planumAssets', {
      'https://example.test/b.glb': Promise.resolve(responseFor(4)),
    });
    const buffer = await fetchAsset('https://example.test/b.glb');
    expect(buffer.byteLength).toBe(4);
    expect(fetch).not.toHaveBeenCalled();
    expect(globalThis.__planumAssets!['https://example.test/b.glb']).toBeUndefined();
  });

  it('fails bytes that are not the published file as an update, not as data', async () => {
    publish({ 'models/bert/manifest.json': recordOf(bytesOf(6)) });
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(new Uint8Array([9, 9, 9, 9, 9, 9])),
    );
    await expect(
      fetchAsset('https://example.test/neuroatlas/models/bert/manifest.json'),
    ).rejects.toMatchObject({ code: 'asset-updated' });
  });

  describe('the stored copy of a file that fails its check', () => {
    const at = (path: string) => `https://example.test/neuroatlas/${path}`;
    const wrong = async () => new Response(new Uint8Array([9]));
    function storage(...keys: string[]) {
      const stored = new Set(keys);
      vi.stubGlobal('caches', {
        open: async (name: string) => {
          expect(name).toBe('planum-models');
          return { delete: async (url: string) => stored.delete(url) };
        },
      });
      return stored;
    }
    const paths = ['a.glb', 'b.glb', 'c.glb'].map((name) => `models/bert/${name}`);
    const files = Object.fromEntries(paths.map((path, i) => [path, recordOf(bytesOf(i + 1))]));
    const keys = paths.map((path) => `${at(path)}?v=${files[path]!.sha256.slice(0, 16)}`);

    it('is deleted alone, so the next request downloads it', async () => {
      publish(files);
      const stored = storage(...keys);
      vi.spyOn(globalThis, 'fetch').mockImplementation(wrong);
      await expect(fetchAsset(at(paths[1]!))).rejects.toMatchObject({ code: 'asset-updated' });
      expect([...stored]).toEqual([keys[0], keys[2]]);
    });

    it('stays when the file does not arrive at all', async () => {
      publish(files);
      const stored = storage(...keys);
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        throw new TypeError('Failed to fetch');
      });
      await expect(fetchAsset(at(paths[1]!))).rejects.toMatchObject({ code: 'asset-fetch' });
      expect([...stored]).toEqual(keys);
    });

    it.each(['SecurityError', 'UnknownError'])(
      'a %s from storage does not hide the failed check',
      async (name) => {
        publish(files);
        const failure = new DOMException('No storage.', name);
        vi.stubGlobal('caches', {
          open: async () => {
            throw failure;
          },
        });
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(globalThis, 'fetch').mockImplementation(wrong);
        await expect(fetchAsset(at(paths[1]!))).rejects.toMatchObject({ code: 'asset-updated' });
        expect(logged).toHaveBeenCalledWith(expect.any(String), failure);
      },
    );
  });

  it('passes the published bytes and names their version in the request', async () => {
    publish({ 'models/bert/manifest.json': recordOf(bytesOf(6)) });
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => responseFor(6));
    const buffer = await fetchAsset('https://example.test/neuroatlas/models/bert/manifest.json');
    expect(new Uint8Array(buffer)).toEqual(bytesOf(6));
    expect(fetch.mock.calls[0][0]).toMatch(/manifest\.json\?v=[0-9a-f]{16}$/);
  });

  it('carries the asset-fetch code for HTTP and network failures', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 503 }));
    await expect(fetchAsset('https://example.test/c.glb')).rejects.toMatchObject({
      code: 'asset-fetch',
      status: 503,
    });
    const failure = new TypeError('Failed to fetch');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      throw failure;
    });
    const error = await fetchAsset('https://example.test/c.glb').catch((caught) => caught);
    expect(error).toMatchObject({ code: 'asset-fetch', cause: failure });
    expect(error.status).toBeUndefined();
  });

  it('reports a gzip-encoded response against the decoded size, never past it', async () => {
    publish({ 'models/bert/learning.glb': recordOf(bytesOf(40)) });
    // The server's Content-Length counts the gzip bytes; the stream yields decoded ones.
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(bytesOf(40), {
          headers: { 'Content-Encoding': 'gzip', 'Content-Length': '12' },
        }),
    );
    const seen: AssetProgress[] = [];
    await fetchAsset('https://example.test/neuroatlas/models/bert/learning.glb', {
      onProgress: (event) => seen.push(event),
    });
    expect(seen.every(({ loaded, total }) => total === 40 && loaded <= total)).toBe(true);
  });

  it('does not take an encoded Content-Length for the total when no size is published', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(bytesOf(40), {
          headers: { 'Content-Encoding': 'gzip', 'Content-Length': '12' },
        }),
    );
    const seen: AssetProgress[] = [];
    await fetchAsset('https://example.test/d.glb', { onProgress: (event) => seen.push(event) });
    expect(seen).toEqual([{ loaded: 40, total: 40 }]);
  });

  it('checks a .gz file a server decodes on the way against its contents', async () => {
    const contents = bytesOf(30);
    const file = new Uint8Array(gzipSync(contents));
    publish({
      'diffusion/a.trk.gz': {
        ...recordOf(file),
        gunzipped: { sha256: sha256(contents), size: contents.byteLength },
      },
    });
    const url = 'https://example.test/neuroatlas/diffusion/a.trk.gz';
    const fetch = vi.spyOn(globalThis, 'fetch');
    fetch.mockImplementation(async () => new Response(file));
    expect(new Uint8Array(await fetchAsset(url))).toEqual(file);
    const seen: AssetProgress[] = [];
    fetch.mockImplementation(
      async () => new Response(contents, { headers: { 'Content-Encoding': 'gzip' } }),
    );
    expect(
      new Uint8Array(await fetchAsset(url, { onProgress: (event) => seen.push(event) })),
    ).toEqual(contents);
    expect(seen.at(-1)).toEqual({ loaded: 30, total: 30 });
    fetch.mockImplementation(
      async () => new Response(bytesOf(29), { headers: { 'Content-Encoding': 'gzip' } }),
    );
    await expect(fetchAsset(url)).rejects.toMatchObject({ code: 'asset-updated' });
  });
});

describe('a file fetched ahead of need', () => {
  /** A response whose bytes come one at a time, as the test sends them, and how many were read. */
  function trickle(count: number) {
    let read = 0;
    let send!: () => void;
    const body = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          await new Promise<void>((resolve) => (send = resolve));
          read += 1;
          controller.enqueue(new Uint8Array([read]));
          if (read === count) controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    return { response: new Response(body), read: () => read, send: () => send() };
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('pauses while a file the reader waits for downloads, then goes on', async () => {
    const [ahead, wanted] = [trickle(2), trickle(1)];
    const answers = [ahead.response, wanted.response, responseFor(1)];
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answers.shift()!);
    const prefetched = fetchAsset('https://example.test/ahead.glb', { priority: 'low' });
    await settle();
    const asked = fetchAsset('https://example.test/wanted.glb');
    await settle();
    ahead.send();
    await settle();
    // The chunk on its way arrives; no other is read, and no other file is asked for.
    const later = fetchAsset('https://example.test/later.glb', { priority: 'low' });
    await settle();
    expect(ahead.read()).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    wanted.send();
    await asked;
    await settle();
    ahead.send();
    expect((await prefetched).byteLength).toBe(2);
    expect((await later).byteLength).toBe(1);
  });

  it('stops giving way once the reader asks for it', async () => {
    const [ahead, wanted] = [trickle(1), trickle(1)];
    const answers = [wanted.response, ahead.response];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answers.shift()!);
    const asked = fetchAsset('https://example.test/wanted-2.glb');
    const prefetched = fetchAsset('https://example.test/ahead-2.glb', { priority: 'low' });
    await settle();
    const joined = fetchAsset('https://example.test/ahead-2.glb');
    await settle();
    ahead.send();
    expect((await joined).byteLength).toBe(1);
    expect(await prefetched).toBe(await joined);
    wanted.send();
    await asked;
  });

  it('is hastened alone by the end of its path, for a loader that shares its request', async () => {
    const [wanted, one, other] = [trickle(1), trickle(1), trickle(1)];
    const answers = [wanted.response];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('one') ? one.response : (answers.shift() ?? other.response),
    );
    const asked = fetchAsset('https://example.test/wanted-3.glb');
    const first = fetchAsset('https://example.test/models/one.glb', { priority: 'low' });
    const second = fetchAsset('https://example.test/models/other.glb', { priority: 'low' });
    hasten('one.glb');
    await settle();
    one.send();
    expect((await first).byteLength).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    hasten('missing.glb', 'other.glb');
    await settle();
    other.send();
    expect((await second).byteLength).toBe(1);
    wanted.send();
    await asked;
  });

  it('does not give way during a load the reader waits for, whenever it is asked for', async () => {
    const [wanted, shared] = [trickle(1), trickle(1)];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('wanted') ? wanted.response : shared.response,
    );
    const asked = fetchAsset('https://example.test/wanted-5.glb');
    const buffer = await withoutGivingWay(async () => {
      const stage = fetchAsset('https://example.test/stage.glb', { priority: 'low' });
      await settle();
      shared.send();
      return stage;
    });
    expect(buffer.byteLength).toBe(1);
    wanted.send();
    await asked;
  });

  it('is asked for once more when the server closed it while it waited', async () => {
    const wanted = trickle(1);
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => void (stream = controller),
    });
    const answers = [new Response(body), wanted.response, responseFor(5)];
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answers.shift()!);
    const prefetched = fetchAsset('https://example.test/closed.glb', { priority: 'low' });
    await settle();
    const asked = fetchAsset('https://example.test/wanted-4.glb');
    stream.enqueue(new Uint8Array([1]));
    await settle();
    stream.error(new TypeError('network error'));
    wanted.send();
    await asked;
    expect((await prefetched).byteLength).toBe(5);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('goes on after a file the reader waited for fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('lost') ? new Response('', { status: 503 }) : responseFor(3),
    );
    const lost = fetchAsset('https://example.test/lost.glb');
    const prefetched = fetchAsset('https://example.test/ahead-3.glb', { priority: 'low' });
    await expect(lost).rejects.toMatchObject({ code: 'asset-fetch' });
    expect((await prefetched).byteLength).toBe(3);
  });
});

describe('a file the reader no longer waits for', () => {
  const at = (name: string) => `https://example.test/models/${name}`;
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  /** Requests answered by hand: `finish` sends the whole body, and an aborted one fails as fetch does. */
  function server() {
    const requests: { name: string; closed: boolean; finish: () => void }[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const request = {
            name: String(url).split('/').at(-1)!,
            closed: false,
            finish: () => {
              controller.enqueue(new Uint8Array([1, 2]));
              controller.close();
            },
          };
          requests.push(request);
          init?.signal?.addEventListener('abort', () => {
            request.closed = true;
            controller.error(init!.signal!.reason);
          });
        },
      });
      return new Response(body);
    });
    return requests;
  }

  it('leaves the line to the one they chose, and still reaches every caller', async () => {
    const requests = server();
    const callers = [fetchAsset(at('left.glb')), fetchAsset(at('left.glb'))];
    const chosen = fetchAsset(at('chosen.glb'));
    await settle();
    giveWay('left.glb');
    await settle();
    expect(requests.map(({ name, closed }) => [name, closed])).toEqual([
      ['left.glb', true],
      ['chosen.glb', false],
    ]);
    requests[1]!.finish();
    await chosen;
    await settle();
    expect(requests.map(({ name }) => name)).toEqual(['left.glb', 'chosen.glb', 'left.glb']);
    requests[2]!.finish();
    for (const buffer of await Promise.all(callers)) expect(buffer.byteLength).toBe(2);
  });

  it('is sent for at once when they choose it again', async () => {
    const requests = server();
    const left = fetchAsset(at('again.glb'));
    const chosen = fetchAsset(at('chosen-2.glb'));
    await settle();
    giveWay('again.glb');
    await settle();
    hasten('again.glb');
    await settle();
    expect(requests.map(({ name }) => name)).toEqual(['again.glb', 'chosen-2.glb', 'again.glb']);
    requests[2]!.finish();
    expect((await left).byteLength).toBe(2);
    requests[1]!.finish();
    await chosen;
  });

  it('goes on while nothing else downloads', async () => {
    const requests = server();
    const left = fetchAsset(at('alone.glb'));
    await settle();
    giveWay('alone.glb');
    requests[0]!.finish();
    expect((await left).byteLength).toBe(2);
    expect(requests).toHaveLength(1);
  });
});

describe('handOverUnseen', () => {
  afterEach(() => vi.unstubAllEnvs());
  const base = 'https://example.test/neuroatlas/models/bert/';
  const records = {
    'models/bert/manifest.json': recordOf(bytesOf(6)),
    'models/bert/learning.glb': recordOf(bytesOf(4)),
  };
  const serve = () =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (url) => responseFor(String(url).includes('manifest') ? 6 : 4));

  it('SW-11 gives the service worker each verified download it did not see, at its versioned URL, before and after it is ready', async () => {
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    publish(records);
    serve();
    await fetchAsset(`${base}manifest.json`);
    const handed: UnseenFile[] = [];
    handOverUnseen((file) => handed.push(file));
    expect(handed.map(({ url }) => url)).toEqual([
      `${base}manifest.json?v=${versionOf(records['models/bert/manifest.json'])}`,
    ]);
    await fetchAsset(`${base}learning.glb`);
    expect(handed.map(({ url }) => url)).toEqual([
      `${base}manifest.json?v=${versionOf(records['models/bert/manifest.json'])}`,
      `${base}learning.glb?v=${versionOf(records['models/bert/learning.glb'])}`,
    ]);
    expect(new Uint8Array(await handed[1]!.body.arrayBuffer())).toEqual(bytesOf(4));
    expect(handed[1]!.headers).toEqual([['content-length', '4']]);
  });

  it('SW-11 keeps nothing the worker sees itself, in development, unverified or failing its check', async () => {
    const handed: UnseenFile[] = [];
    handOverUnseen((file) => handed.push(file));
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    const fetch = serve();
    // No published map: nothing was verified.
    await fetchAsset(`${base}manifest.json`);
    publish(records);
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
    await fetchAsset(`${base}manifest.json`);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    vi.stubEnv('PROD', false);
    await fetchAsset(`${base}learning.glb`);
    vi.stubEnv('PROD', true);
    fetch.mockImplementation(async () => responseFor(5));
    await expect(fetchAsset(`${base}learning.glb`)).rejects.toMatchObject({
      code: 'asset-updated',
    });
    expect(handed).toEqual([]);
  });

  it('SW-11 drops what it kept, and keeps no more, once no worker will take it', async () => {
    // A fresh module: releasing is for the life of the page.
    vi.resetModules();
    const cache = await import('./asset-cache.ts');
    const { default: published } = await import('./published-files.ts');
    Object.assign(published, { base: '/neuroatlas/', files: records });
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    serve();
    await cache.fetchAsset(`${base}manifest.json`);
    cache.releaseUnseen();
    await cache.fetchAsset(`${base}learning.glb`);
    const handed: UnseenFile[] = [];
    cache.handOverUnseen((file) => handed.push(file));
    await cache.fetchAsset(`${base}learning.glb`);
    expect(handed).toEqual([]);
  });

  it('SW-11 keeps nothing from a download still running when the copies are released', async () => {
    vi.resetModules();
    const cache = await import('./asset-cache.ts');
    const { default: published } = await import('./published-files.ts');
    Object.assign(published, { base: '/neuroatlas/', files: records });
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    let arrive!: (response: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () => new Promise<Response>((resolve) => (arrive = resolve)),
    );
    const loading = cache.fetchAsset(`${base}learning.glb`);
    await vi.waitFor(() => expect(arrive).toBeDefined());
    cache.releaseUnseen();
    arrive(responseFor(4));
    await loading;
    const handed: UnseenFile[] = [];
    cache.handOverUnseen((file) => handed.push(file));
    expect(handed).toEqual([]);
  });

  it('SW-11 a hand-over that throws is warned about and the load still succeeds', async () => {
    vi.resetModules();
    const cache = await import('./asset-cache.ts');
    const { default: published } = await import('./published-files.ts');
    Object.assign(published, { base: '/neuroatlas/', files: records });
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    serve();
    const failure = new DOMException('worker gone', 'InvalidStateError');
    cache.handOverUnseen(() => {
      throw failure;
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(new Uint8Array(await cache.fetchAsset(`${base}learning.glb`))).toEqual(bytesOf(4));
    expect(warn).toHaveBeenCalledWith('Service worker hand-over failed:', failure);
  });
});
