// A cortical region's mean thickness among its measurements, downloaded when they first open.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AssetError, reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
import { createRegionThicknessStore } from '../../lib/state/cortical-thickness.svelte.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { Manifest, Region } from '../../lib/types/index.ts';
import cdmd from '../../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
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
/** What the thickness was measured with, under its value. */
const method = () => cell()?.querySelector('.fact-drawn')?.textContent?.trim();
/** What the cell's live status says. */
const status = () => cell()?.querySelector('[role="status"]')?.textContent?.trim();

describe('THICK-05 the measurements of a cortical region', () => {
  test('download its thickness once they first open, and give it as mean ± standard deviation', async () => {
    const { fetch, thickness } = store(async () => json(published));
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, thickness });
    expect(fetch).not.toHaveBeenCalled();
    await open();
    await expect.poll(status).toBe('2.535 ± 0.512 mm');
    await open();
    await open();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['cdmd', undefined, 'Measured on this scan by FreeSurfer.'],
    ['your-scan', 'subject', 'Measured on this scan by FreeSurfer.'],
    [
      'your-scan',
      'fitted',
      'Measured between the white and pial surfaces TopoFit fitted to this scan.',
    ],
  ])('name the method of the thickness of %s (%s) and its bias', async (id, cortex, source) => {
    const { thickness } = store(async () => json(published));
    const manifest = {
      anatomy: { id },
      ...(cortex && { scan_statistics: { cortex } }),
    } as unknown as Manifest;
    await render(RegionFacts, {
      region: precentral,
      lang: 'en',
      centroid: null,
      thickness,
      manifest,
    });
    await open();
    await expect
      .poll(method)
      .toBe(
        `${source} Densely myelinated cortex, as in the primary motor cortex, reads thinner than under the microscope.`,
      );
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
    expect(terms()).toContain('Centroid');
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

  test('on a scan with an outlined lesion, only the regions it reaches say what is left out', async () => {
    const said = async (lesion?: 'touches' | 'near', region = precentral) => {
      const { thickness } = store(async () => json({ regions: {} }));
      await render(RegionFacts, {
        region: { ...region, ...(lesion && { lesion }) },
        lang: 'en',
        centroid: null,
        thickness,
        manifest: { scan_statistics: { lesion: 'suggestion' }, anatomy: {} } as unknown as Manifest,
      });
      await open();
      if (region.kind === 'cortex') {
        await expect.poll(() => thickness.state.status).toBe('ready');
      }
      const notes = [...document.querySelectorAll('.fact-drawn')].map((note) =>
        note.textContent!.replace(/\s+/g, ' ').trim(),
      );
      cleanup();
      return notes;
    };
    const touches =
      'The outlined lesion touches this region. Only what lies outside the lesion is measured.';
    const near = 'No thickness is given within 10 mm of the outlined lesion.';
    expect(await said()).toEqual([]);
    expect(await said('near')).toEqual([near]);
    expect(await said('touches')).toEqual([touches, near]);
    // A structure has no thickness to leave out.
    const caudate: typeof precentral = {
      ...precentral,
      kind: 'structure',
      segmentation_volume_mm3: 900,
    };
    expect(await said('touches', caudate)).toEqual([touches]);
  });

  test('a lesion outlined on a scan has a volume and no source label', async () => {
    const lesion = {
      id: 'aseg:left:25',
      atlas: 'aseg',
      kind: 'structure',
      hemisphere: 'left',
      source_name: 'Left-Lesion',
      source_label_id: 25,
      segmentation_volume_mm3: 8200,
    } as unknown as typeof precentral;
    await render(RegionFacts, { region: lesion, lang: 'en', centroid: [1, 2, 3] });
    await open();
    const terms = [...document.querySelectorAll('.measurements dt')].map((dt) => dt.textContent);
    expect(terms).toEqual(['Volume', 'Centroid']);
  });
});

test('the centroid is in surface RAS on a person, and in MNI millimetres on the template, whose area and volume are drawn', async () => {
  const facts = () =>
    [...document.querySelectorAll('.facts dt')].map((term) => [
      term.textContent!.trim(),
      term.nextElementSibling!.textContent!.trim().replace(/\s+/g, ' '),
    ]);
  const centroid = [-38.25, 35.55, -11.25];
  await render(RegionFacts, { region: precentral, lang: 'en', centroid });
  await open();
  expect(facts()).toContainEqual(['Centroid', '−38.3, +35.5, −11.3 mm surface RAS']);
  expect(facts()).toContainEqual(['Pial surface area', '4 185 mm²']);
  cleanup();
  await loadTemplateCopy('mni152');
  const manifest = {
    anatomy: { id: 'mni152' },
    coordinate_spaces: {
      spaces: [
        {
          id: 'mni152nlin2009casym',
          native: {
            scale: 0.9,
            template_to_surface_ras_mm: [
              [0.9, 0, 0, -0.45],
              [0, 0.9, 0, 15.75],
              [0, 0, 0.9, -16.65],
              [0, 0, 0, 1],
            ],
          },
        },
      ],
    },
  } as unknown as Manifest;
  await render(RegionFacts, { region: precentral, lang: 'en', centroid, manifest });
  await open();
  expect(facts()).toContainEqual(['Centroid (MNI)', '−42.0, +22.0, +6.0 mm']);
  expect(facts()).toContainEqual([
    'Pial surface area',
    '4 185 mm² At the drawn size, 0.81 of the template’s own area.',
  ]);
  cleanup();
  const amygdala = {
    id: 'aseg:left:18',
    atlas: 'aseg',
    kind: 'structure',
    hemisphere: 'left',
    segmentation_volume_mm3: 1500,
    source_label_id: 18,
    source_name: 'Left-Amygdala',
  } as unknown as Region & { atlas: string };
  await render(RegionFacts, { region: amygdala, lang: 'fr', centroid, manifest });
  await open();
  expect(facts()).toContainEqual([
    'Volume',
    '1 500 mm³ À la taille dessinée, soit 0,73 du volume du gabarit.',
  ]);
});

test('CDMD’s areas and volumes say how small the brain is, and those of a reader’s scan do not', async () => {
  const small = () => document.querySelector('.fact-metric .fact-drawn')?.textContent;
  for (const [id, said] of [
    ['cdmd', 'This person’s brain is small'],
    ['your-scan', undefined],
  ] as const) {
    const manifest = { anatomy: { id } } as unknown as Manifest;
    await render(RegionFacts, { region: precentral, lang: 'en', centroid: null, manifest });
    await open();
    if (said) expect(small()).toContain(said);
    else expect(small()).toBeUndefined();
    cleanup();
  }
});

describe('the volume of a structure', () => {
  const olive = (drawn: number, own?: number) =>
    ({
      id: 'nextbrain:left:654',
      atlas: 'nextbrain',
      kind: 'structure',
      hemisphere: 'left',
      source_label_id: 654,
      source_name: 'inferior olive',
      segmentation_volume_mm3: drawn,
      ...(own === undefined ? {} : { posterior_volume_mm3: own }),
    }) as unknown as Region & { atlas: string };
  const metric = () =>
    [...document.querySelectorAll('.fact-metric > *')].map((part) => part.textContent!.trim());

  test('is NextBrain’s own, with the volume drawn under it where that is under half', async () => {
    await render(RegionFacts, { region: olive(4.6, 42.1), lang: 'en', centroid: null });
    await open();
    expect(metric()).toEqual(['42.1\u202fmm³', '4.6\u202fmm³ drawn']);
    cleanup();
    await render(RegionFacts, { region: olive(40, 42.1), lang: 'en', centroid: null });
    await open();
    expect(metric()).toEqual(['42.1\u202fmm³']);
  });

  test('is not given for a label that is mostly CSF, which the row says', async () => {
    const caudate = { ...olive(7413), id: 'aseg:left:11', mostly_csf: true as const };
    await render(RegionFacts, { region: caudate, lang: 'en', centroid: null });
    expect(document.body.textContent).not.toContain('mm³');
    await open();
    expect(document.querySelector('.fact-metric')!.previousElementSibling!.textContent).toBe(
      'Volume',
    );
    expect(document.querySelector('.fact-metric')!.textContent!.trim()).toBe(
      'Not given. The label lies mostly in cerebrospinal fluid, as can happen beside an enlarged ventricle.',
    );
  });

  test('is its label’s voxels where the source gives none of its own', async () => {
    await render(RegionFacts, { region: olive(4.6), lang: 'fr', centroid: null });
    await open();
    expect(metric()).toEqual(['4,6\u202fmm³']);
  });
});

describe('Compare left and right', () => {
  const props = {
    region: precentral,
    lang: 'en' as const,
    centroid: null,
    manifest: cdmd as unknown as Manifest,
    onregion: () => {},
  };
  const compare = () =>
    page.getByRole('button', { name: 'Compare left and right' }).element() as HTMLElement;

  test('opens its dialog once downloaded, and stays shut where the reader went back meanwhile', async () => {
    const { container } = await render(RegionFacts, props);
    await open();
    compare().click();
    // Back hides the detail panel while the dialog downloads.
    container.hidden = true;
    await import('./Morphometry.svelte');
    await new Promise((done) => setTimeout(done));
    container.hidden = false;
    expect(document.querySelector('dialog[open]')).toBeNull();
    compare().click();
    await expect.poll(() => document.querySelector('dialog[open]')).not.toBeNull();
  });
});
