import { describe, expect, it } from 'vitest';
import { STEPS } from './chain.ts';
import { registrationShare } from './register.ts';

const chain = STEPS.reduce((sum, { seconds }) => sum + seconds, 0);
const sphere = STEPS.findIndex(({ tool }) => tool === 'mris_sphere');
const before = STEPS.slice(0, sphere).reduce((sum, { seconds }) => sum + seconds, 0);

describe('registrationShare', () => {
  it('counts each hemisphere’s finished steps and its running step’s elapsed time', () => {
    const fresh = { done: 0, step: 0, since: 0 };
    expect(registrationShare([fresh, fresh], 0)).toBe(0);
    const sphereFor10s = { done: before, step: sphere, since: 0 };
    expect(registrationShare([sphereFor10s, fresh], 10_000)).toBeCloseTo(
      (before + 10 + STEPS[0]!.seconds * 0.9) / (2 * chain),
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
