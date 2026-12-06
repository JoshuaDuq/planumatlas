// The Statistics sheet in Chromium: what it shows with and without registration, the CSV and axe.
// The tables' content is core/panels/statistics.test.ts's.
import { beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { describeRegion } from '../../lib/core/user-scan/mindsnap.ts';
import type { ScanStatistics } from '../../lib/core/user-scan/statistics.ts';
import { expectAxeCleanOnce } from '../../lib/ui/a11y-test-support.ts';
import '../../app/layout.css';
import Fixture from './statistics-test-support.svelte';

const regions = [
  { ...describeRegion(10), segmentation_volume_mm3: 7412 },
  { ...describeRegion(16), segmentation_volume_mm3: 20_586 },
  { ...describeRegion(2028), surface_area_mm2: 4321 },
];
const registered: ScanStatistics = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1] },
  cortex: 'fitted',
  seconds: { segmentation: 31, surfaces: 7, registration: 131, building: 12 },
  surfaces: {
    left: { white_mm2: 80_000, pial_mm2: 190_000, vertices: 245_762 },
    right: { white_mm2: 81_000, pial_mm2: 191_000, vertices: 245_762 },
  },
  registration: {
    left: { distance_error_percent: 18.5, folds: 0 },
    right: { distance_error_percent: 18.0, folds: 0 },
  },
};
// A fold on the right, which no test scan left.
const folded: ScanStatistics = {
  ...registered,
  registration: { ...registered.registration!, right: { distance_error_percent: 18, folds: 1 } },
};
const unregistered: ScanStatistics = {
  ...registered,
  cortex: 'no-webgpu',
  surfaces: null,
  registration: null,
};
const props = (statistics: ScanStatistics, lang: 'en' | 'fr' = 'en') => ({
  lang,
  regions,
  atlases: ['desikan', 'hcp-mmp'],
  statistics,
  atlas: 'desikan',
});

beforeEach(() => page.viewport(1280, 800));

const dialog = () => document.querySelector('dialog') as HTMLDialogElement;
const headings = () => [...dialog().querySelectorAll('h3, h4')].map((h) => h.textContent);
async function open() {
  (document.querySelector('button') as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => dialog().open).toBe(true);
}

describe('Statistics sheet', () => {
  test('with registration, it shows the surfaces, the checks and the tested agreement', async () => {
    render(Fixture, props(registered));
    await open();
    expect(headings()).toEqual([
      'Fit',
      'Registration',
      'Expected agreement',
      'Measurements',
      'Cortical surfaces',
      'Subcortical structures',
      'Midline structures',
    ]);
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    expect(dialog().querySelector('.statistics-warning')).toBeNull();
    expect(dialog().querySelector('summary')!.textContent).toBe('Desikan-Killiany regions (1)');
  });

  test('a registration past the test scans is said before the measurements', async () => {
    render(Fixture, props(folded));
    await open();
    const warning = page.getByText('The cortex registration is outside the test scans’ range.', {
      exact: false,
    });
    await expect.element(warning).toBeVisible();
    expect(
      warning.element().compareDocumentPosition(dialog().querySelector('h3')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('without fitted surfaces, the sections that did not run and the region areas are absent', async () => {
    render(Fixture, props(unregistered));
    await open();
    expect(headings()).toEqual([
      'Fit',
      'Measurements',
      'Subcortical structures',
      'Midline structures',
    ]);
    expect(dialog().querySelector('details')).toBeNull();
  });

  test('Download CSV saves every measurement and says so', async () => {
    render(Fixture, props(registered));
    await open();
    const saved: string[] = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      saved.push(this.download);
    };
    try {
      await userEvent.click(page.getByRole('button', { name: 'Download CSV' }));
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
    // The sheet names the file it measured, and its CSV is named after it.
    expect(dialog().querySelector('.statistics-file')!.textContent).toBe('sub-01_T1w.nii.gz');
    expect(saved).toEqual(['sub-01_T1w-planum-statistics.csv']);
    await expect
      .poll(() => document.querySelector('[role="status"]')!.textContent)
      .toBe('Statistics downloaded as CSV');
  });

  test.each([
    ['en', 'light', 1280],
    ['fr', 'dark', 390],
  ] as const)('axe is clean with the sheet open, %s, %s, %i px', async (lang, theme, width) => {
    render(Fixture, props(folded, lang));
    await open();
    (dialog().querySelector('details') as HTMLDetailsElement).open = true;
    await expectAxeCleanOnce(theme, width);
  });
});
