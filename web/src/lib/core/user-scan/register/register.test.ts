import { afterEach, describe, expect, it, vi } from 'vitest';
import { RegistrationError } from '../scan-error.ts';
import { STEPS } from './chain.ts';
import { loadFsaverage, registeredLayers, registrationShare } from './register.ts';

const chain = STEPS.reduce((sum, { seconds }) => sum + seconds, 0);
const sphere = STEPS.findIndex(({ tool }) => tool === 'mris_sphere');
const before = STEPS.slice(0, sphere).reduce((sum, { seconds }) => sum + seconds, 0);

describe('registrationShare', () => {
  it('counts each hemisphere’s finished steps and its running step’s elapsed time', () => {
    const fresh = { done: 0, step: 0, since: 0 };
    expect(registrationShare([fresh, fresh], 0)).toBe(0);
    const sphereFor10s = { done: before, step: sphere, since: 0 };
    expect(registrationShare([sphereFor10s, fresh], 10_000)).toBeCloseTo(
      (before + 10 + Math.min(10, STEPS[0]!.seconds * 0.9)) / (2 * chain),
    );
  });

  it('holds a slow step below its end, and reaches 1 when both chains are done', () => {
    const slow = { done: before, step: sphere, since: 0 };
    const finished = { done: chain, step: STEPS.length, since: 0 };
    expect(registrationShare([slow, finished], 1e7)).toBeCloseTo(
      (before + 0.9 * STEPS[sphere]!.seconds + chain) / (2 * chain),
    );
    expect(registrationShare([finished, finished], 1e7)).toBe(1);
  });
});

describe('registeredLayers', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Two registration workers that never reply on their own, and the registration waiting on them. */
  const registering = () => {
    const workers: {
      terminated: boolean;
      onmessage: ((event: { data: unknown }) => void) | null;
      onerror: ((event: Event | { message: string }) => void) | null;
      onmessageerror: (() => void) | null;
      lock?: string;
    }[] = [];
    // The page's requests for each worker's lock, granted when the test ends that worker.
    const requested = new Map<string, () => void>();
    vi.stubGlobal('navigator', {
      locks: { request: (name: string, granted: () => void) => void requested.set(name, granted) },
    });
    vi.stubGlobal(
      'Worker',
      class {
        terminated = false;
        onmessage = null;
        onerror = null;
        onmessageerror = null;
        constructor() {
          workers.push(this);
        }
        lock?: string;
        postMessage({ lock }: { lock: string }) {
          this.lock = lock;
        }
        terminate() {
          this.terminated = true;
        }
      },
    );
    // fsaverage's files never arrive: the registration is what ends the wait.
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const surface = { white: new Float32Array(9), faces: new Uint32Array([0, 1, 2]) };
    const ended = registeredLayers(
      { lh: surface, rh: surface } as never,
      {} as never,
      '/scan-tools/',
      'licence',
      () => {},
    ).then(
      () => null,
      (error: unknown) => error,
    );
    return { workers, requested, ended };
  };

  it('a hemisphere whose worker the browser stopped is named, and the other’s is no longer heard', async () => {
    const { workers, ended } = registering();
    expect(workers).toHaveLength(2);
    workers[0]!.onerror!({ message: 'out of memory' });
    const error = await ended;
    expect(error).toBeInstanceOf(RegistrationError);
    expect((error as RegistrationError).failure).toEqual({ cause: 'worker', side: 'left' });
    expect(workers[1]!.onmessage).toBeNull();
  });

  it('a hemisphere whose worker ends without a word, its lock released, is named', async () => {
    const { workers, requested, ended } = registering();
    // Watched once the worker says it holds its lock, before any step.
    expect(requested.size).toBe(0);
    workers[1]!.onmessage!({ data: { kind: 'held' } });
    expect([...requested.keys()]).toEqual([workers[1]!.lock]);
    requested.get(workers[1]!.lock!)!();
    expect(((await ended) as RegistrationError).failure).toEqual({
      cause: 'worker',
      side: 'right',
    });
  });

  it('leaves both workers of a failed registration to end with the worker it runs in', async () => {
    const { workers, ended } = registering();
    workers[0]!.onmessage!({ data: { kind: 'error', error: 'exited' } });
    await ended;
    expect(workers.map(({ terminated }) => terminated)).toEqual([false, false]);
  });

  it('a hemisphere whose worker script could not be fetched names the registration’s code', async () => {
    const { workers, ended } = registering();
    // The browser's error event for a script it did not load carries no message.
    workers[1]!.onerror!(new Event('error'));
    expect(((await ended) as RegistrationError).failure).toEqual({ cause: 'chunk' });
  });

  it('fails on files the worker gives that do not read, or a reply that cannot be read', async () => {
    const unread = registering();
    const empty = new Uint8Array(0);
    unread.workers[0]!.onmessage!({
      data: {
        kind: 'done',
        white: empty,
        sphereReg: empty,
        distanceError: 0,
        depth: { white: empty, sulc: empty },
      },
    });
    expect(await unread.ended).toBeInstanceOf(Error);

    const garbled = registering();
    garbled.workers[1]!.onmessageerror!();
    expect(((await garbled.ended) as RegistrationError).failure).toEqual({
      cause: 'worker',
      side: 'right',
    });
  });

  it('carries the cause a worker gives, and an error without one as it is', async () => {
    const failure = { cause: 'exit', tool: 'mris_register', status: 1, side: 'right' };
    const given = registering();
    given.workers[1]!.onmessage!({ data: { kind: 'error', error: 'exited', failure } });
    expect(((await given.ended) as RegistrationError).failure).toEqual(failure);

    const plain = registering();
    plain.workers[0]!.onmessage!({
      data: { kind: 'error', error: 'mris_sphere gave no final distance error' },
    });
    const error = await plain.ended;
    expect(error).not.toBeInstanceOf(RegistrationError);
    expect(error).toEqual(new Error('lh registration: mris_sphere gave no final distance error'));
  });
});

describe('loadFsaverage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('names a file of fsaverage that could not be downloaded', async () => {
    vi.stubGlobal('fetch', async (url: URL) =>
      url.pathname.endsWith('labels.bin') ? new Response('', { status: 404 }) : new Response(''),
    );
    const error = await loadFsaverage().then(
      () => null,
      (thrown: unknown) => thrown,
    );
    expect((error as RegistrationError).failure).toEqual({ cause: 'download', file: 'labels.bin' });
  });
});
