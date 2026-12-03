// The probabilities section words a gap map as cortex not yet mapped, and says when nothing passes the floor.
import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import type { JulichTable } from '../../lib/types/index.ts';
import '../../styles/index.css';
import JulichProbabilities from './JulichProbabilities.svelte';

afterEach(cleanup);

const table = { version: '3.1', display_floor: 0.1 } as JulichTable;
const text = () => document.body.textContent!;

test('a gap map is listed as cortex not yet mapped, beside the areas it outranks', () => {
  render(JulichProbabilities, {
    reading: {
      status: 'ready',
      table,
      rows: [
        {
          area: {
            name: 'Temporal-to-Parietal (GapMap)',
            hemisphere: 'right',
            kind: 'gap',
            brains: 25,
          },
          probability: 149 / 255,
        },
        {
          area: { name: 'Area FG2 (FusG)', hemisphere: 'right', kind: 'cortical', brains: 10 },
          probability: 44 / 255,
        },
      ],
    },
    lang: 'en',
    retry: () => {},
  });
  const rows = [...document.querySelectorAll('.network-row')].map((row) =>
    row.textContent!.replace(/\s+/g, ' ').trim(),
  );
  expect(rows).toEqual([
    'Temporal-to-Parietal (GapMap) right · not yet mapped 58%',
    'Area FG2 (FusG) right 17%',
  ]);
});

test('with no area over the floor, it says so at the floor', () => {
  render(JulichProbabilities, {
    reading: { status: 'ready', table, rows: [] },
    lang: 'fr',
    retry: () => {},
  });
  expect(document.querySelector('.network-row')).toBeNull();
  expect(text()).toMatch(/Aucune aire n’atteint 10\s?% de probabilité ici\./);
});
