import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import type { StimulationFtract } from '../../lib/core/catalog/stimulation-ftract.ts';
import type { Language, Region } from '../../lib/types/index.ts';
import FtractSection from './FtractSection.svelte';

const ftract = readRepoJson<StimulationFtract>('public/models/cdmd/stimulation-ftract.json');

function section(id: string, lang: Language) {
  return render(FtractSection, {
    props: {
      region: { id, kind: 'cortex', atlas: 'julich' } as Region,
      lang,
      ftract: {
        available: true,
        state: { status: 'ready', data: ftract },
        data: ftract,
        load() {},
      },
    },
  })
    .body.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

test('a side with tested pairs but no reportable rate is distinguished from an untested side', () => {
  // Same-side stimulation at left IFS4 reached 44 areas, each in at most two implantations.
  const sparse = section('julich:left:78', 'en');
  expect(sparse).toContain('Too few pairs or implantations for a rate: 44 areas.');
  expect(sparse).not.toContain('No pairs tested on this side.');
  expect(section('julich:left:78', 'fr')).not.toContain('Aucune paire testée de ce côté.');
  // Left 7M has no same-side stimulation pairs.
  expect(section('julich:left:59', 'en')).toContain('No pairs tested on this side.');
});

test('a probability published at half a percentage point keeps that digit', () => {
  // Area 45 to Op1: 0.145 from 55 pairs. 0.145 * 100 falls just below 14.5 in binary.
  const en = section('julich:left:1', 'en');
  expect(en).toContain('Area Op1 (POperc) 14.5% 55 pairs');
  expect(en).toContain('Area Op4 (POperc) 2.5% 40 pairs');
  expect(en).toContain('Within this area 84% 37 pairs');
  expect(section('julich:left:1', 'fr')).toContain('Aire Op1 (POperc) 14,5 % 55 paires');
});

test('the delay table distinguishes a small positive MAD from a measured zero', () => {
  // F-TRACT peak_delay__mad, left PFop to left Ig3 and Te 1.0 (row 74, columns 242 and 20).
  const en = section('julich:left:37', 'en');
  expect(en).toContain('Area Ig3 (Insula) 25 26 0.488');
  expect(en).toContain('Area Te 1.0 (HESCHL) 23 24 0 ');
  expect(section('julich:left:37', 'fr')).toContain('Aire Ig3 (Insula) 25 26 0,488');
});
