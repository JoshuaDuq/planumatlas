import { describe, expect, it } from 'vitest';
import { scanShare, scanStages } from './progress.ts';

describe('scanStages', () => {
  it('fits only with WebGPU and a licence, registers only a fitted cortex, and labels the lobules with WebGPU', () => {
    expect(scanStages(true, true, true)).toEqual([
      'reading',
      'segmenting',
      'fitting',
      'registering',
      'lobules',
      'building',
    ]);
    expect(scanStages(true, true, false)).toEqual([
      'reading',
      'segmenting',
      'fitting',
      'building',
      'lobules',
    ]);
    expect(scanStages(true, false, true)).toEqual(['reading', 'segmenting', 'building', 'lobules']);
    expect(scanStages(false, true, true)).toEqual(['reading', 'segmenting', 'building']);
  });

  it('outlines a lesion between the labels it is drawn over and the surfaces fitted around it', () => {
    expect(scanStages(true, true, true, true)).toEqual([
      'reading',
      'segmenting',
      'outlining',
      'fitting',
      'registering',
      'lobules',
      'building',
    ]);
    // A mask file needs neither WebGPU nor a licence.
    expect(scanStages(false, false, false, true)).toEqual([
      'reading',
      'segmenting',
      'outlining',
      'building',
    ]);
  });
});

describe('scanShare', () => {
  const stages = scanStages(true, true, true);
  const share = (stage: Parameters<typeof scanShare>[1]['stage'], fraction: number | null, s = 0) =>
    scanShare(stages, { stage, fraction }, s);

  it('runs once from 0 to 1, never back, as each stage hands on to the next', () => {
    const steps = [
      share('reading', null, 0),
      share('reading', null, 60),
      share('segmenting', 0),
      share('segmenting', 1),
      share('fitting', null, 0),
      share('fitting', null, 60),
      share('registering', 0),
      share('registering', 1),
      share('building', null, 0),
      share('building', null, 60),
    ];
    expect(steps[0]).toBe(0);
    expect(steps.every((value, i) => i === 0 || value >= steps[i - 1]!)).toBe(true);
    // A whole figure would say the scan is open while it is still being built.
    expect(steps.at(-1)).toBe(0.99);
  });

  it('holds a stage without a fraction under 97% of its share, however long it runs', () => {
    const start = share('fitting', null, 0);
    const end = share('registering', 0);
    expect(share('fitting', null, 1e6)).toBeCloseTo(start + 0.97 * (end - start), 10);
  });

  it('counts a step evenly to 80% over its rough time, then ever more slowly', () => {
    const start = share('fitting', null, 0);
    const stage = share('registering', 0) - start;
    // The fitting stage's rough time is 8 s.
    const done = (seconds: number) => (share('fitting', null, seconds) - start) / stage;
    expect(done(4)).toBeCloseTo(0.4, 10);
    expect(done(8)).toBeCloseTo(0.8, 10);
    // Past its rough time the step still moves, a little less each second.
    const late = [8, 12, 16, 24, 40].map(done);
    expect(late.every((value, i) => i === 0 || value > late[i - 1]!)).toBe(true);
    expect(late[2]! - late[1]!).toBeLessThan(late[1]! - late[0]!);
    expect(late.at(-1)).toBeLessThan(0.97);
  });

  it('counts a step with an end up with time from its start, held under 97% of the step', () => {
    const at = (fraction: number, until: number | undefined, seconds: number, expect?: number) =>
      scanShare(stages, { stage: 'fitting', fraction, until, expect }, seconds);
    const [start, end] = [share('fitting', 0), share('registering', 0)];
    const stage = end - start;
    // The left hemisphere's step runs from 10% to 55% of the stage.
    expect(at(0.1, 0.55, 0)).toBeCloseTo(start + 0.1 * stage, 10);
    expect(at(0.1, 0.55, 1e6)).toBeCloseTo(start + (0.1 + 0.97 * 0.45) * stage, 10);
    // A step the worker timed on this device counts against that time, not the rough one.
    expect(at(0.55, 1, 20, 20)).toBeCloseTo(start + (0.55 + 0.8 * 0.45) * stage, 10);
    expect(at(0.55, 1, 10, 20)).toBeCloseTo(start + (0.55 + 0.4 * 0.45) * stage, 10);
    // It never passes the step that follows it.
    expect(at(0.1, 0.55, 1e6)).toBeLessThan(at(0.55, 1, 0));
    // A fraction without an end is the stage's own report, and time adds nothing to it.
    expect(at(0.4, undefined, 1e6)).toBeCloseTo(start + 0.4 * stage, 10);
  });

  it('weighs a scan without registration on its own stages', () => {
    expect(
      scanShare(scanStages(false, false, false), { stage: 'building', fraction: null }, 0),
    ).toBeCloseTo(11 / 15, 10);
  });

  it('gives the outlining its own share, and never falls into it or out of it', () => {
    const outlined = scanStages(true, true, true, true);
    const at = (stage: 'segmenting' | 'outlining' | 'fitting', fraction: number | null, s = 0) =>
      scanShare(outlined, { stage, fraction }, s);
    expect(at('outlining', null, 0)).toBe(at('segmenting', 1));
    expect(at('outlining', null, 5)).toBeGreaterThan(at('outlining', null, 0));
    expect(at('outlining', null, 1e6)).toBeLessThan(at('fitting', 0));
  });

  it('refuses a stage the scan does not run', () => {
    expect(() =>
      scanShare(scanStages(false, false, false), { stage: 'fitting', fraction: null }, 0),
    ).toThrow('fitting is not a stage of this scan');
  });
});
