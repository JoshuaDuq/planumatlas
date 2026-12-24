// The highlight set editor: a draft built by search or paste, applied to the stage in one step.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import manifest from '../../../../public/models/cdmd/manifest.json';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import type { VisibilitySettings } from '../../lib/core/catalog/visibility.ts';
import type { HighlightsStore } from '../../lib/state/highlights.svelte.ts';
import type { HighlightedRegion, Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import HighlightSets from './HighlightSets.svelte';

afterEach(cleanup);

const settings = {
  atlas: 'destrieux',
  hemisphere: 'both',
  cortexVisible: true,
  cortexOpacity: 1,
  isolatedRegion: null,
  hiddenRegions: new Set(),
} as unknown as VisibilitySettings;
const catalog = createCatalog(manifest as unknown as Manifest);

test('offers search and paste alone, and applies the draft with its colours', async () => {
  const replace = vi.fn<(list: readonly HighlightedRegion[]) => void>();
  await render(HighlightSets, {
    open: true,
    manifest: manifest as unknown as Manifest,
    lang: 'en',
    settings,
    search: (query: string) => catalog.search(query, settings),
    highlights: {
      list: [],
      status: 'drawn',
      replace,
      show: () => {},
    } as unknown as HighlightsStore,
  });
  const dialog = () => document.querySelector('dialog[open]')!;
  await expect.poll(() => dialog().querySelectorAll('.choice').length).toBeGreaterThan(2);
  expect(
    [...dialog().querySelectorAll('.modes button[aria-pressed]')].map((tab) =>
      tab.textContent.trim(),
    ),
  ).toEqual(['Search', 'Paste']);

  const choices = dialog().querySelectorAll<HTMLButtonElement>('.choice');
  choices[0]!.click();
  choices[1]!.click();
  await expect.poll(() => dialog().querySelectorAll('.member').length).toBe(2);
  dialog().querySelector<HTMLButtonElement>('button.primary')!.click();
  expect(replace).toHaveBeenCalledWith([
    { region: 'destrieux:left:1', color: 'blue' },
    { region: 'destrieux:left:2', color: 'raspberry' },
  ]);
});

test('each result names its atlas, and says when that atlas is not the one drawn', async () => {
  await render(HighlightSets, {
    open: true,
    manifest: manifest as unknown as Manifest,
    lang: 'en',
    settings,
    search: (query: string) => catalog.search(query, settings),
    highlights: { list: [], status: 'drawn' } as unknown as HighlightsStore,
  });
  const rows = () =>
    [...document.querySelectorAll('dialog[open] .choice small')].map((line) =>
      line.textContent.trim(),
    );
  await expect.poll(() => rows()[0]).toBe('Destrieux');
  const field = document.querySelector<HTMLInputElement>('dialog[open] input[type="search"]')!;
  await userEvent.fill(field, 'V1');
  await expect.poll(() => rows()[0]).toBe('HCP-MMP · Not drawn on this atlas');
});
