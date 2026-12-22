// The ENIGMA dialog: a study that pools the hemispheres is drawn once, the others on both sides.
import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import effects from '../../../../public/models/cdmd/disorder-effects.json';
import type { DisorderEffects } from '../../lib/core/catalog/disorder-effects.ts';
import type { Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import BilateralEffects from './BilateralEffects.svelte';

afterEach(cleanup);

test('a pooled study shows one value for both sides, a lateralised one a value per side', async () => {
  await render(BilateralEffects, {
    open: true,
    manifest: manifest as unknown as Manifest,
    data: effects as unknown as DisorderEffects,
    reported: 'desikan:left:9',
    lang: 'en',
    onpaint: null,
    painted: null,
    onregion: () => {},
  });
  const row = (study: string) =>
    [...document.querySelectorAll('dialog[open] .rows section')].find((section) =>
      section.querySelector('.name')!.textContent.includes(study),
    )!;
  await expect.poll(() => document.querySelectorAll('dialog[open] .rows section').length).toBe(11);
  const sides = (study: string) =>
    [...row(study).querySelectorAll('.track:not(.axis) > span:first-child')].map((side) =>
      side.textContent.trim(),
    );
  expect(sides('Schizophrenia')).toEqual(['Left', 'Right']);
  expect(sides('Autism')).toEqual(['Both']);
  expect(row('Autism').querySelector('.pooled')!.textContent).toContain('one value');
  expect(row('Schizophrenia').querySelector('.pooled')).toBeNull();
});

test('the volume tables show ten studies, the withheld one by its reason and not as a failure', async () => {
  await render(BilateralEffects, {
    open: true,
    manifest: manifest as unknown as Manifest,
    data: effects as unknown as DisorderEffects,
    reported: 'aseg:left:10',
    lang: 'en',
    onpaint: null,
    painted: null,
    onregion: () => {},
  });
  await expect.poll(() => document.querySelectorAll('dialog[open] .rows section').length).toBe(10);
  const dialog = document.querySelector('dialog[open]')!;
  expect(dialog.textContent).toContain('Autism spectrum disorder: volumes withheld.');
  expect(dialog.querySelector('[role=alert]')).toBeNull();
});
