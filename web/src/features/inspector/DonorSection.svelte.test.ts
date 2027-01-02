import { flushSync } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import type { Region } from '../../lib/types/index.ts';
import type { DonorPlate } from '../../lib/core/catalog/donor-sections.ts';
import { reloadPage } from '../../lib/core/assets/published-assets.ts';
import { drawnPixels, resetGraphics } from '../../lib/ui/canvas-test-support.ts';
import { FOCUS_TARGETS, registerFocusTarget } from '../../lib/ui/focus.ts';
import '../../app/layout.css';
import DonorSection from './DonorSection.svelte';

const PLATE: DonorPlate = {
  donor: 3,
  case: 'P58-16',
  side: 'right',
  block: 32,
  section: 30,
  orientation: 'coronal',
  up: 'S',
  right: 'R',
  pixels: 720,
  field_mm: 16.2,
  outline: 'M300.0,300.0L420.0,300.0L420.0,420.0Z',
};

const reads = vi.hoisted(() => ({
  count: 0,
  joins: undefined as number[] | undefined,
  outline: undefined as string | undefined,
  /** The code of the error a plate's read ends with. */
  fail: null as string | null,
  indexFailures: 0,
  /** While set, the list of plates waits for it. */
  indexGate: null as Promise<void> | null,
  brainstem: 0,
  lost: (code: string) => Object.assign(new Error('The file did not arrive.'), { code }),
  /** While set, plate reads wait for it. */
  gate: null as Promise<void> | null,
  pictures: [] as ImageBitmap[],
}));
const pair = vi.hoisted(() => {
  let release!: () => void;
  return { gate: new Promise<void>((resolve) => (release = resolve)), release };
});
// The comparison dialog's chunk arrives when the test releases it.
vi.mock('./DonorPair.svelte', async (importOriginal) => {
  await pair.gate;
  return importOriginal();
});
vi.mock('../../lib/core/assets/published-assets.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-assets.ts')>()),
  reloadPage: vi.fn(),
}));
vi.mock('../../lib/core/catalog/brainstem-sections.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/catalog/brainstem-sections.ts')>()),
  brainstemIndex: async () => {
    reads.brainstem += 1;
    return { levels: [], regions: {} };
  },
}));
vi.mock('../../lib/core/catalog/donor-sections.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/catalog/donor-sections.ts')>()),
  donorSectionCodes: async () => {
    await reads.indexGate;
    if (reads.indexFailures-- > 0) throw reads.lost('asset-fetch');
    return new Set([385, 9001]);
  },
  donorDirectory: () => new Promise(() => {}),
  readDonorPlate: async () => {
    reads.count += 1;
    await reads.gate;
    if (reads.fail) throw reads.lost(reads.fail);
    const pixels = new ImageData(720, 720);
    pixels.data.fill(255);
    const picture = await createImageBitmap(pixels);
    reads.pictures.push(picture);
    return {
      plate: { ...PLATE, joins: reads.joins, outline: reads.outline ?? PLATE.outline },
      picture,
    };
  },
}));

afterEach(() => void Object.assign(reads, { fail: null, indexFailures: 0, indexGate: null }));

const RED_NUCLEUS = manifest.regions.find(
  (entry) => entry.id === 'nextbrain:right:10385',
) as unknown as Region;
/** The red nucleus under another NextBrain code, so no test leans on which labels the model draws. */
const coded = (code: number): Region => ({ ...RED_NUCLEUS, source_label_id: code });

const marks = (container: HTMLElement) =>
  [...container.querySelectorAll('.plate-marks > :not(.rule)')].map((mark) =>
    mark.textContent!.trim(),
  );
const outlineBox = (container: HTMLElement) =>
  container.querySelector('.plate-frame > svg')!.getAttribute('viewBox');
const barLabel = (container: HTMLElement) =>
  container.querySelector('.plate-marks .measure')!.textContent!.trim();

test('the red nucleus shows a donor section that says first it is another person’s brain', async () => {
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
  expect(reads.count).toBe(0); // the plate waits for the section to open
  await screen.getByText('Donor tissue').click();
  await expect
    .element(screen.getByRole('img'))
    .toHaveAccessibleName(
      'Luxol fast blue coronal section from donor 3, with the donor’s label outlined.',
    );
  const caption = screen.container.querySelector('figcaption')!.textContent!.replace(/\s+/g, ' ');
  expect(caption).toContain(
    'Not this brain. Donor 3 of NextBrain’s five, a right hemisphere studied after death. The outline is that donor’s own label, drawn on this section.',
  );
  expect(marks(screen.container)).toEqual(['5 mm', 'S', 'R', 'L']);
  // The donor's right is on the right of the picture.
  expect(caption).toContain('Luxol fast blue (myelin) · Coronal section from behind');
  expect(screen.container.textContent).toContain('UCL BrainAtlas P58‑16, block 32, slice 30');

  await screen.rerender({ lang: 'fr' });
  expect(screen.container.querySelector('figcaption')!.textContent).toContain('Pas ce cerveau.');
  expect(screen.container.querySelector('figcaption')!.textContent).toContain(
    'Coupe coronale, vue de derrière',
  );
  expect(marks(screen.container).slice(1)).toEqual(['S', 'D', 'G']);
});

test('a label without a plate has no donor section', async () => {
  const screen = await render(DonorSection, { region: coded(352), lang: 'en' });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.container.querySelector('details')).toBeNull();
  // The same region under a code with a plate does show one, so the code decides.
  await screen.rerender({ region: coded(10385) });
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
});

test('a merged region’s caption says the outline joins the donor’s labels', async () => {
  reads.joins = [352, 310];
  const screen = await render(DonorSection, { region: coded(9001), lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await expect
    .element(screen.getByText(/The outline joins that donor’s own labels for this region’s parts/))
    .toBeVisible();
  reads.joins = undefined;
});

test('the plate opens on its whole field and zooms in and out, to 4×, with its scale bar', async () => {
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
  const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
  // A button at its limit keeps its Tab stop, since the arrow keys work from it.
  await expect.element(zoomOut).toHaveAttribute('aria-disabled', 'true');
  expect((zoomOut.element() as HTMLButtonElement).disabled).toBe(false);
  expect(outlineBox(screen.container)).toBe('0 0 720 720');
  expect(barLabel(screen.container)).toBe('5 mm');
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('180 180 360 360');
  expect(barLabel(screen.container)).toBe('2 mm');
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('270 270 180 180');
  expect(barLabel(screen.container)).toBe('1 mm');
  await expect.element(zoomIn).toHaveAttribute('aria-disabled', 'true');
  await zoomOut.click();
  await zoomOut.click();
  expect(outlineBox(screen.container)).toBe('0 0 720 720');
});

/** Drag the plate sideways by a share of its width. */
function drag(container: HTMLElement, ...shares: number[]) {
  const frame = container.querySelector<HTMLElement>('.plate-frame')!;
  const box = frame.getBoundingClientRect();
  const at = (type: string, share: number) =>
    frame.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        pointerType: 'mouse',
        bubbles: true,
        clientX: box.left + 10 + share * box.width,
        clientY: box.top + 10,
      }),
    );
  at('pointerdown', 0);
  for (const share of shares) at('pointermove', share);
  return () => at('pointerup', shares.at(-1)!);
}

test('the plate is drawn again after the graphics process restarts', async () => {
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await expect.element(screen.getByRole('img')).toBeVisible();
  const canvas = screen.container.querySelector('canvas')!;
  await expect.poll(() => drawnPixels(canvas)).toBeGreaterThan(0);
  resetGraphics(canvas);
  await expect.poll(() => drawnPixels(canvas)).toBe(canvas.width * canvas.height);
});

test('a drag moves the zoomed view and stops at the plate’s edge; a new plate opens whole', async () => {
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await screen.getByRole('button', { name: 'Zoom in' }).click();
  const release = drag(screen.container, -1 / 4);
  await expect.poll(() => outlineBox(screen.container)).toBe('270 180 360 360');
  release();
  drag(screen.container, -4)();
  await expect.poll(() => outlineBox(screen.container)).toBe('360 180 360 360');
  await screen.rerender({ region: coded(9001) });
  await expect.poll(() => outlineBox(screen.container)).toBe('0 0 720 720');
});

test('the buttons zoom on an off-centre label until a drag moves the view', async () => {
  // A label whose box is centred on (500, 200).
  reads.outline = 'M440.0,140.0L560.0,140.0L560.0,260.0Z';
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('320 20 360 360');
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('410 110 180 180');
  await screen.getByRole('button', { name: 'Zoom out' }).click();
  expect(outlineBox(screen.container)).toBe('320 20 360 360');

  drag(screen.container, 1 / 4)();
  await expect.poll(() => outlineBox(screen.container)).toBe('230 20 360 360');
  // The view's own centre, (410, 200), now holds still.
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('320 110 180 180');
  reads.outline = undefined;
});

test('from a zoom button the arrow keys move the zoomed view, at the zoom limit too', async () => {
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
  const press = (key: string) => userEvent.keyboard(`{${key}}`);
  // On the whole plate there is nowhere to go.
  (zoomIn.element() as HTMLElement).focus();
  await press('ArrowRight');
  expect(outlineBox(screen.container)).toBe('0 0 720 720');
  await zoomIn.click();
  await expect
    .element(zoomIn)
    .toHaveAttribute('data-tooltip', expect.stringContaining('arrow keys'));
  await press('ArrowRight');
  expect(outlineBox(screen.container)).toBe('270 180 360 360');
  await press('ArrowDown');
  expect(outlineBox(screen.container)).toBe('270 270 360 360');
  // The view stops at the plate's edge.
  await press('ArrowRight');
  await press('ArrowRight');
  expect(outlineBox(screen.container)).toBe('360 270 360 360');
  // The view has moved, so the button zooms on its centre, (540, 450), and stays focused at 4×.
  await zoomIn.click();
  expect(outlineBox(screen.container)).toBe('450 360 180 180');
  await expect.element(zoomIn).toHaveFocus();
  await press('ArrowLeft');
  await press('ArrowUp');
  expect(outlineBox(screen.container)).toBe('405 315 180 180');
});

test('an index that failed to load keeps the section, says so, and Retry reads it again', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.indexFailures = 2;
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  const alert = screen.getByRole('alert');
  await expect.element(alert).toHaveTextContent('The list of donor sections could not be loaded.');
  const retry = screen.getByRole('button', { name: 'Retry' });
  let release!: () => void;
  reads.indexGate = new Promise((resolve) => (release = resolve));
  await retry.click();
  // The section waits for the second read, so a second failure is said again.
  await expect.element(alert).not.toBeInTheDocument();
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
  release();
  reads.indexGate = null;
  await expect.element(alert).toBeVisible();
  await retry.click();
  await expect.element(screen.getByRole('img')).toBeVisible();
  await expect.element(alert).not.toBeInTheDocument();
  expect(document.activeElement?.tagName).toBe('SUMMARY');
  logged.mockRestore();
});

test('Retry that finds the region has no section removes it and hands its focus to the region’s name', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const title = document.body.appendChild(document.createElement('h2'));
  title.tabIndex = -1;
  const unregister = registerFocusTarget(FOCUS_TARGETS.regionTitle, () => title);
  reads.indexFailures = 1;
  const screen = await render(DonorSection, { region: coded(352), lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await screen.getByRole('button', { name: 'Retry' }).click();
  await expect.element(screen.getByText('Donor tissue')).not.toBeInTheDocument();
  await expect.poll(() => document.activeElement).toBe(title);
  unregister();
  title.remove();
  logged.mockRestore();
});

test('an index that failed to load is read again for the next region, and a cortical one shows none of it', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.indexFailures = 1;
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
  const cortical = manifest.regions.find((entry) => entry.kind === 'cortex') as unknown as Region;
  reads.brainstem = 0;
  await screen.rerender({ region: cortical });
  await expect.element(screen.getByText('Donor tissue')).not.toBeInTheDocument();
  expect(reads.brainstem).toBe(0);
  await screen.rerender({ region: { ...coded(9001), id: 'nextbrain:left:9001' } });
  await screen.getByText('Donor tissue').click();
  await expect.element(screen.getByRole('img')).toBeVisible();
  logged.mockRestore();
});

test('a plate that fails to load says so, and Retry or opening the section again reads it again', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.fail = 'asset-fetch';
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  const heading = screen.getByText('Donor tissue');
  await heading.click();
  const alert = screen.getByRole('alert');
  await expect.element(alert).toHaveTextContent('The donor section could not be loaded.');
  await heading.click();
  await heading.click();
  await expect.poll(() => logged.mock.calls.length).toBe(2);
  reads.fail = null;
  await screen.getByRole('button', { name: 'Retry' }).click();
  await expect.element(screen.getByRole('img')).toBeVisible();
  await expect.element(alert).not.toBeInTheDocument();
  logged.mockRestore();
});

test('a plate replaced on the server since the page loaded offers Reload', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.fail = 'asset-updated';
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await screen.getByRole('button', { name: 'Reload', exact: true }).click();
  expect(reloadPage).toHaveBeenCalledOnce();
  logged.mockRestore();
});

test('a plate that arrives after the section unmounts is closed', async () => {
  let release!: () => void;
  reads.gate = new Promise((resolve) => (release = resolve));
  const pictures = reads.pictures.length;
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  await expect.poll(() => reads.count).toBeGreaterThan(0);
  screen.unmount();
  reads.gate = null;
  release();
  await expect.poll(() => reads.pictures.length).toBe(pictures + 1);
  // A closed ImageBitmap reports a width of 0.
  await expect.poll(() => reads.pictures.at(-1)!.width).toBe(0);
});

test('Compare opens no dialog when another plate was chosen before the dialog downloaded', async () => {
  const regions = manifest.regions as unknown as Region[];
  const screen = await render(DonorSection, { region: RED_NUCLEUS, lang: 'en', regions });
  await screen.getByText('Donor tissue').click();
  await screen.getByRole('button', { name: 'Compare donor sections' }).click();
  await screen.rerender({ region: coded(9001) });
  await expect.element(screen.getByRole('img')).toBeVisible();
  pair.release();
  await import('./DonorPair.svelte');
  await new Promise((done) => setTimeout(done));
  flushSync();
  expect(document.querySelector('dialog[open]')).toBeNull();
  // The dialog did download: Compare now opens it.
  await screen.getByRole('button', { name: 'Compare donor sections' }).click();
  await expect.poll(() => document.querySelector('dialog[open]')).not.toBeNull();
});
