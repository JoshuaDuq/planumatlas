// The highlight set editor: a draft built by search or paste, applied to the stage in one step.
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import type { VisibilitySettings } from '../../lib/core/catalog/visibility.ts';
import type { HighlightsStore } from '../../lib/state/highlights.svelte.ts';
import type { HighlightedRegion, Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import HighlightSets from './HighlightSets.svelte';

afterEach(cleanup);

test('offers search and paste alone, and applies the draft with its colours', async () => {
  const replace = vi.fn<(list: readonly HighlightedRegion[]) => void>();
  await render(HighlightSets, {
    open: true,
    manifest: manifest as unknown as Manifest,
    lang: 'en',
    settings: { atlas: 'destrieux' } as unknown as VisibilitySettings,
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
