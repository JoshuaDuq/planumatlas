// A cortical region's mean thickness among its measurements, downloaded when they first open.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AssetError, reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
import { createRegionThicknessStore } from '../../lib/state/cortical-thickness.svelte.ts';
import type { Region } from '../../lib/types/index.ts';
import './inspector.css';
import RegionFacts from './RegionFacts.svelte';

vi.mock('../../lib/core/assets/published-assets.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-assets.ts')>()),
  reloadWithoutStoredModels: vi.fn(),
}));

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

const precentral = {
  id: 'desikan:left:24',
  atlas: 'desikan',
  kind: 'cortex',
  hemisphere: 'left',
  surface_area_mm2: 4185,
  source_label_id: 24,
  source_name: 'precentral',
} as unknown as Region & { atlas: string };
const regions = new Map<string, Region>([[precentral.id, precentral]]);
const published = { regions: { [precentral.id]: [2.535, 0.512] } };

function store(answer: () => Promise<ArrayBuffer>) {
  const fetch = vi.fn((url: URL) => {
    void url;
    return answer();
  });
  return {
    fetch,
    thickness: createRegionThicknessStore({
      url: new URL('https://example.test/t.json'),
      regions,
      fetch,
    }),
  };
}
/** Opened as the reader opens it: the section's own disclosure. */
async function open() {
  const section = document.querySelector<HTMLDetailsElement>('.measurements details')!;
  section.open = !section.open;
  await new Promise((resolve) => section.addEventListener('toggle', resolve, { once: true }));
}
const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
const cell = () =>
  [...document.querySelectorAll('.measurements dt')].find(
    (term) => term.textContent === 'Mean thickness',
  )?.nextElementSibling;
const row = () => cell()?.textContent?.trim();
/** What the cell's live status says. */
const status = () => cell()?.querySelector('[role="status"]')?.textContent?.trim();

describe('THICK-05 the measurements of a cortical region', () => {
  test('download its thickness once they first open, and give it as mean ± standard deviation', async () => {
    const { fetch, thickness } = store(async () => json(published));
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    expect(fetch).not.toHaveBeenCalled();
    await open();
    await expect.poll(row).toBe('2.535 ± 0.512 mm');
    await open();
    await open();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('say nothing of thickness where none is published, and a dash where this region has none', async () => {
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness: null });
    await open();
    expect(row()).toBeUndefined();
    cleanup();
    const { thickness } = store(async () => json({ regions: {} }));
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    await open();
    await expect.poll(status).toBe('—');
  });

  test('REGION-5 · say the thickness is loading while it downloads', async () => {
    let answer!: (buffer: ArrayBuffer) => void;
    const { thickness } = store(() => new Promise((resolve) => (answer = resolve)));
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    await open();
    expect(status()).toBe('Loading thickness…');
    answer(json(published));
    await expect.poll(status).toBe('2.535 ± 0.512\u202fmm');
  });

  test('REGION-4 · a failed download says so, not a dash, and Retry downloads it again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failing = true;
    const { fetch, thickness } = store(async () => {
      if (failing) throw new AssetError('asset-fetch', 'Asset request failed: HTTP 503');
      return json(published);
    });
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    await open();
    await expect.poll(status).toBe('The thickness measurement could not be loaded.');
    failing = false;
    await userEvent.click(page.getByRole('button', { name: 'Retry', exact: true }));
    await expect.poll(status).toBe('2.535 ± 0.512\u202fmm');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('REGION-4 · a file changed on the server asks for a reload; any other failure offers no retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { thickness } = store(async () => {
      throw new AssetError('asset-updated', 'Asset hash mismatch');
    });
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    await open();
    await expect.poll(status).toMatch(/^A file on the server no longer matches this page/);
    await userEvent.click(page.getByRole('button', { name: 'Reload', exact: true }));
    expect(reloadWithoutStoredModels).toHaveBeenCalledOnce();
    cleanup();
    const unreadable = store(async () => json({ regions: { [precentral.id]: [2.5] } }));
    await render(RegionFacts, {
      region: precentral,
      lang: 'en',
      centroid: null,
      thickness: unreadable.thickness,
    });
    await open();
    await expect.poll(status).toBe('The thickness measurement could not be loaded.');
    expect(cell()!.querySelector('button')).toBeNull();
  });

  test('a structure whose volume is not stated has no volume row, and one measured has', async () => {
    const nucleus = {
      id: 'nextbrain:left:200',
      atlas: 'nextbrain',
      kind: 'structure',
      hemisphere: 'left',
      source_name: 'lateral_nucleus',
      source_label_id: 200,
    } as unknown as typeof precentral;
    const terms = () =>
      [...document.querySelectorAll('.measurements dt')].map((term) => term.textContent);
    await render(RegionFacts, { region: nucleus, lang: 'en', centroid: [1, 2, 3] });
    await open();
    expect(terms()).toContain('Centroid (surface RAS)');
    expect(terms()).not.toContain('Volume');
    expect(document.querySelector('.measurements')!.textContent).not.toContain('mm³');
    cleanup();
    await render(RegionFacts, {
      region: { ...nucleus, segmentation_volume_mm3: 32.768 },
      lang: 'en',
      centroid: [1, 2, 3],
    });
    await open();
    expect(terms()).toContain('Volume');
  });
});
