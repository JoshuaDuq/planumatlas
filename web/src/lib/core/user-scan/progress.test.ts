import { describe, expect, it } from 'vitest';
import { scanShare, scanStages } from './progress.ts';

describe('scanStages', () => {
  it('fits only with WebGPU and registers only a fitted cortex', () => {
    expect(scanStages(true, true)).toEqual([
      'reading',
      'segmenting',
      'fitting',
      'registering',
      'building',
    ]);
    expect(scanStages(true, false)).toEqual(['reading', 'segmenting', 'fitting', 'building']);
    expect(scanStages(false, true)).toEqual(['reading', 'segmenting', 'building']);
  });
});

describe('scanShare', () => {
  const stages = scanStages(true, true);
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

  it('holds a stage without a fraction under 90% of its share, however long it runs', () => {
    const start = share('fitting', null, 0);
    const end = share('registering', 0);
    expect(share('fitting', null, 1e6)).toBeCloseTo(start + 0.9 * (end - start), 10);
  });

  it('weighs a scan without registration on its own stages', () => {
    expect(
      scanShare(scanStages(false, false), { stage: 'building', fraction: null }, 0),
    ).toBeCloseTo(11 / 15, 10);
  });

  it('refuses a stage the scan does not run', () => {
    expect(() =>
      scanShare(scanStages(false, false), { stage: 'fitting', fraction: null }, 0),
    ).toThrow('fitting is not a stage of this scan');
  });
});
