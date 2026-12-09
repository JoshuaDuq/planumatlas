import { afterEach, describe, expect, it, vi } from 'vitest';
import { STEPS } from './chain.ts';
import { registeredLayers, registrationShare } from './register.ts';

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

  it('a hemisphere that fails stops the other hemisphere’s worker', async () => {
    const workers: {
      terminated: boolean;
      onerror: ((event: { message: string }) => void) | null;
    }[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        terminated = false;
        onmessage = null;
        onerror: ((event: { message: string }) => void) | null = null;
        constructor() {
          workers.push(this);
        }
        postMessage() {}
        terminate() {
          this.terminated = true;
        }
      },
    );
    // fsaverage's files never arrive: the registration is what ends the wait.
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const surface = { white: new Float32Array(9), faces: new Uint32Array([0, 1, 2]) };
    const registering = registeredLayers(
      { lh: surface, rh: surface } as never,
      {} as never,
      '/scan-tools/',
      'licence',
      () => {},
    );
    expect(workers).toHaveLength(2);
    workers[0]!.onerror!({ message: 'out of memory' });
    await expect(registering).rejects.toThrow('out of memory');
    expect(workers.map(({ terminated }) => terminated)).toEqual([true, true]);
  });
});
