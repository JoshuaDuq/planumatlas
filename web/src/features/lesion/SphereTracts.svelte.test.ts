// A lesion's Tracts section lists the bundles it crosses; the ones it misses fold behind one line.
import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { loadTractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import * as words from '../../lib/core/i18n/areas/lesion.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import type { Language } from '../../lib/types/index.ts';
import SphereTracts from './SphereTracts.svelte';

afterEach(cleanup);

const NAMES: Record<string, string> = {
  'cst-right': 'Corticospinal tract · right',
  'af-left': 'Arcuate fasciculus · left',
  'af-right': 'Arcuate fasciculus · right',
  mcp: 'Middle cerebellar peduncle',
};

function mount(
  lang: Language,
  missed: string[],
  {
    anatomy,
    kind = 'lesion',
    counted = true,
  }: { anatomy?: string; kind?: LesionStore['kind']; counted?: boolean } = {},
) {
  const crossings = [
    { id: 'cst-right', crossing: 775, total: 964 },
    ...missed.map((id) => ({ id, crossing: 0, total: 2000 })),
  ];
  const lesion = {
    kind,
    bundles: crossings.map(({ id }) => id),
    counted: counted ? { status: 'ready', crossings } : { status: 'idle' },
    tractView: { status: 'idle' },
    selectedTract: null,
    countTracts() {},
    showTract() {},
    clearTract() {},
  } as unknown as LesionStore;
  render(SphereTracts, {
    lesion,
    lang,
    anatomy,
    bundleName: (id: string) => NAMES[id]!,
    copy: lang === 'fr' ? words.fr : words.en,
  });
}

test('the bundles a lesion misses are counted on one line and named only once it is opened', async () => {
  mount('en', ['af-left', 'af-right', 'mcp']);
  await expect
    .element(page.getByRole('button', { name: /Corticospinal tract · right/ }))
    .toBeVisible();
  const summary = page.getByText('3 bundles not reached', { exact: true });
  await expect.element(summary).toBeVisible();
  const missed = [
    'Arcuate fasciculus · left',
    'Arcuate fasciculus · right',
    'Middle cerebellar peduncle',
  ];
  for (const name of missed)
    await expect.element(page.getByText(name, { exact: true })).not.toBeVisible();
  await summary.click();
  for (const name of missed)
    await expect.element(page.getByText(name, { exact: true })).toBeVisible();
});

test('one missed bundle is counted in the singular', async () => {
  mount('fr', ['mcp']);
  await expect.element(page.getByText('1 faisceau non atteint', { exact: true })).toBeVisible();
});

test('LESION-3 · a bundle button is named by what it shows; the action it takes describes it', async () => {
  mount('en', []);
  const button = page.getByRole('button');
  await expect.element(button).toHaveAccessibleName('Corticospinal tract · right 775 of 964 80%');
  await expect
    .element(button)
    .toHaveAccessibleDescription(
      'Draw the 775 streamlines of Corticospinal tract · right through the lesion',
    );
});

test('LESION-1 · on the MNI template the note credits the HCP1065 atlas; CDMD keeps its own scan’s caveat', async () => {
  await Promise.all([loadTractCatalog('mni152'), loadTemplateCopy('mni152')]);
  const note = () => [...document.querySelectorAll('p.detail-note')].at(-1)!.textContent!.trim();
  mount('en', [], { anatomy: 'mni152' });
  expect(note()).toMatch(
    /^These reconstructed streamlines come from the HCP1065 population atlas\. A crossing does not/,
  );
  cleanup();
  mount('en', [], { anatomy: 'mni152', kind: 'coordinate' });
  expect(note()).toMatch(/HCP1065 population atlas\. A nearby streamline does not establish/);
  cleanup();
  mount('en', [], { anatomy: 'cdmd' });
  expect(note()).toBe(words.en.tractsCaveat);
});

test('LESION-4 · on the MNI template both reports say the count leaves out the corpus callosum, before and after counting', async () => {
  await Promise.all([loadTractCatalog('mni152'), loadTemplateCopy('mni152')]);
  const note = () => [...document.querySelectorAll('p.detail-note')].at(-1)!.textContent!.trim();
  for (const kind of ['lesion', 'coordinate'] as const) {
    for (const counted of [false, true]) {
      mount('en', [], { anatomy: 'mni152', kind, counted });
      expect(note()).toMatch(/This count excludes streamlines of the corpus callosum\.$/);
      cleanup();
    }
  }
  mount('fr', [], { anatomy: 'mni152', counted: false });
  expect(note()).toMatch(/Ce comptage exclut les trajectoires du corps calleux\.$/);
  cleanup();
  for (const counted of [false, true]) {
    mount('en', [], { anatomy: 'cdmd', counted });
    expect(note()).not.toContain('corpus callosum');
    cleanup();
  }
});
