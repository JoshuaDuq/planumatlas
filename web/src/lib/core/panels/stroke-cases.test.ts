import { expect, test } from 'vitest';
import type { StrokeCases } from '../catalog/stroke-cases.ts';
import { casesKey } from './stroke-cases.ts';

const data = {
  cases: [
    { id: 'A', aq: 92, type: 'Anomic' },
    { id: 'B', aq: 92, type: 'Anomic' },
    { id: 'C', aq: 91, type: 'Anomic' },
  ],
} as unknown as StrokeCases;

test('equal aphasia types and scores still identify which stroke case each colour represents', () => {
  for (const lang of ['en', 'fr'] as const) {
    const [first, second, both] = casesKey(data, ['B', 'A'], lang)!.rows;
    expect(first!.label).toContain('ARC B');
    expect(second!.label).toContain('ARC A');
    expect(first!.color).not.toEqual(second!.color);
    expect(both!.label).toBe(lang === 'en' ? 'Both' : 'Les deux');
  }
});

test('distinct stroke case titles need no extra identifier', () => {
  expect(casesKey(data, ['A', 'C'], 'en')!.rows.map((row) => row.label)).toEqual([
    'Anomic aphasia · WAB-AQ 92.0 only',
    'Anomic aphasia · WAB-AQ 91.0 only',
    'Both',
  ]);
});
