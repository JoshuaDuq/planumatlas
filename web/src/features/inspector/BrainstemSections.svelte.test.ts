import { expect, test, vi } from 'vitest';
import { createRawSnippet, tick } from 'svelte';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import type { Region } from '../../lib/types/index.ts';
import type { BrainstemLevel } from '../../lib/core/catalog/brainstem-sections.ts';
import '../../styles/index.css';
import DonorSection from './DonorSection.svelte';
import PlateFrame from './PlateFrame.svelte';
import { sectionRequest } from '../../lib/state/section-request.svelte.ts';

const reads = vi.hoisted(() => ({
  levels: [] as string[],
  fail: false,
  indexFailures: 0,
  lost: () => Object.assign(new Error('The file did not arrive.'), { code: 'asset-fetch' }),
  gates: new Map<string, Promise<void>>(),
  pictures: new Map<string, ImageBitmap>(),
}));

const level = (section: number, ...ids: string[]): BrainstemLevel => ({
  donor: 3,
  case: 'P58-16',
  side: 'right',
  block: 39,
  section,
  pixels: 720,
  field_mm: 16.2,
  structures: ids.map((id, index) => ({
    id,
    outline: `M${index * 100}.0,10.0L${index * 100 + 50}.0,10.0L${index * 100}.0,60.0Z`,
    at: [index * 100 + 15, 25],
  })),
});
const LEVELS: Record<string, BrainstemLevel> = {
  'superior-colliculus': level(3, 'red_nucleus'),
  trigeminal: level(33, 'motor_trigeminal'),
  'open-medulla': level(6, 'hypoglossal', 'ambiguus'),
};

vi.mock('../../lib/core/catalog/brainstem-sections.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/catalog/brainstem-sections.ts')>()),
  brainstemIndex: async () => {
    if (reads.indexFailures-- > 0) throw reads.lost();
    return {
      levels: ['superior-colliculus', 'trigeminal', 'open-medulla'],
      regions: { 'learning:medulla': 'open-medulla', 'nextbrain:580': 'trigeminal' },
    };
  },
  readBrainstemLevel: async (id: string) => {
    reads.levels.push(id);
    await reads.gates.get(id);
    if (reads.fail) throw reads.lost();
    const picture = await createImageBitmap(new ImageData(720, 720));
    reads.pictures.set(id, picture);
    return { level: LEVELS[id], picture };
  },
}));
vi.mock('../../lib/core/catalog/donor-sections.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/catalog/donor-sections.ts')>()),
  donorSectionCodes: async () => new Set([385]),
}));

const find = (id: string) => manifest.regions.find((entry) => entry.id === id) as unknown as Region;
const MEDULLA = find('learning:left:medulla');
const PONS = find('nextbrain:right:10580');

async function openOn(region: Region) {
  reads.levels.length = 0;
  const screen = await render(DonorSection, { region, lang: 'en' });
  await screen.getByText('Donor tissue').click();
  return screen;
}
const marked = (container: HTMLElement) =>
  [...container.querySelectorAll('path.marked')].map((path) => path.getAttribute('d'));

test('the medulla opens on its own level and says first that it is another person’s brain', async () => {
  const screen = await openOn(MEDULLA);
  await expect
    .element(screen.getByRole('img'))
    .toHaveAccessibleName(
      'Luxol fast blue axial section from donor 3: Open medulla. The structures listed below are outlined and numbered.',
    );
  await expect.element(screen.getByText('3 of 3')).toBeVisible();
  expect(reads.levels).toEqual(['open-medulla']);
  expect(screen.container.querySelector('figcaption')!.textContent!.trim()).toMatch(
    /^Not this brain\.\s+Donor 3 of NextBrain’s five, a right hemisphere/,
  );
  expect(screen.container.textContent).toContain('UCL BrainAtlas P58‑16, block 39, slice 6');
  await screen.rerender({ lang: 'fr' });
  await expect.element(screen.getByText('Bulbe rachidien ouvert')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: '2 Noyau ambigu' })).toBeVisible();
});

test('the numbers on the picture are those of the list', async () => {
  const screen = await openOn(MEDULLA);
  await expect.element(screen.getByRole('button', { name: '1 Hypoglossal nucleus' })).toBeVisible();
  const rows = [...screen.container.querySelectorAll('ol button')].map((row) =>
    row.textContent!.replace(/\s+/g, ' ').trim(),
  );
  expect(rows).toEqual(['1 Hypoglossal nucleus', '2 Nucleus ambiguus']);
  const numbers = [...screen.container.querySelectorAll('.plate-frame text')];
  expect(numbers.map((text) => [text.textContent, text.getAttribute('x')])).toEqual([
    ['1', '15'],
    ['2', '115'],
  ]);
});

test('pressing a structure marks its outline, and pressing it again clears it', async () => {
  const screen = await openOn(MEDULLA);
  const row = screen.getByRole('button', { name: '2 Nucleus ambiguus' });
  await row.click();
  await expect.element(row).toHaveAttribute('aria-pressed', 'true');
  expect(marked(screen.container)).toEqual([LEVELS['open-medulla']!.structures[1]!.outline]);
  await row.click();
  await expect.element(row).toHaveAttribute('aria-pressed', 'false');
});

const frameOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.plate-frame')!;
const viewOf = (container: HTMLElement) =>
  container.querySelector('.plate-frame > svg')!.getAttribute('viewBox');
/** Where a picture pixel of the whole plate stands in its frame. */
const inFrame = (container: HTMLElement, x: number, y: number) => {
  const scale = frameOf(container).clientWidth / 720;
  return { x: x * scale, y: y * scale };
};

test('a click on an outline presses its structure, whose name stands beside its number', async () => {
  const screen = await openOn(MEDULLA);
  const row = screen.getByRole('button', { name: '2 Nucleus ambiguus' });
  await expect.element(row).toHaveAttribute('aria-pressed', 'false');
  const click = (x: number, y: number) =>
    userEvent.click(frameOf(screen.container), { position: inFrame(screen.container, x, y) });
  await click(115, 25);
  await expect.element(row).toHaveAttribute('aria-pressed', 'true');
  const name = screen.container.querySelector<HTMLElement>('.plate-marks .name')!;
  expect(name.textContent!.trim()).toBe('Nucleus ambiguus');
  const inside = name.getBoundingClientRect();
  const frame = frameOf(screen.container).getBoundingClientRect();
  expect(inside.left).toBeGreaterThanOrEqual(frame.left);
  expect(inside.top - frame.top).toBeGreaterThan(inFrame(screen.container, 0, 25).y);
  // Bare tissue leaves it marked; the outline itself clears it.
  await click(400, 400);
  await expect.element(row).toHaveAttribute('aria-pressed', 'true');
  await click(115, 25);
  await expect.element(row).toHaveAttribute('aria-pressed', 'false');
  expect(screen.container.querySelector('.plate-marks .name')).toBeNull();
});

test('the name of a structure low on the section stays in the frame, clear of the zoom', async () => {
  const picture = await createImageBitmap(new ImageData(720, 720));
  const screen = await render(PlateFrame, {
    props: {
      lang: 'en',
      label: 'Section',
      picture,
      plate: { pixels: 720, field_mm: 16.2, up: 'A', right: 'R' },
      target: null,
      name: { text: 'Superior cerebellar peduncle', x: 560, y: 660 },
      outlines: createRawSnippet(() => ({ render: () => '<g></g>' })),
    },
  });
  const box = (selector: string) =>
    screen.container.querySelector(selector)!.getBoundingClientRect();
  // A phone's width.
  screen.container.style.width = '330px';
  await expect.poll(() => box('.plate-frame').width).toBe(330);
  expect(box('.name').right).toBeLessThanOrEqual(box('.plate-frame').right);
  expect(box('.name').bottom).toBeLessThanOrEqual(box('.plate-zoom').top);
});

test('a drag or a pinch that starts on an outline presses nothing, and a shaky tap does', async () => {
  const screen = await openOn(MEDULLA);
  const row = screen.getByRole('button', { name: '2 Nucleus ambiguus' });
  await expect.element(row).toBeVisible();
  const frame = frameOf(screen.container);
  const point = (type: string, pointerId: number, right = 0) => {
    const box = frame.getBoundingClientRect();
    const { x, y } = inFrame(screen.container, 110, 20);
    frame.dispatchEvent(
      new PointerEvent(type, {
        pointerId,
        bubbles: true,
        clientX: box.left + x + right,
        clientY: box.top + y,
      }),
    );
  };
  // Only a pointer the browser knows can be captured.
  vi.spyOn(frame, 'setPointerCapture').mockImplementation(() => {});
  const nothingPressed = async () => {
    await tick();
    expect(row.element().getAttribute('aria-pressed')).toBe('false');
  };
  point('pointerdown', 1);
  point('pointermove', 1, 30);
  point('pointermove', 1);
  point('pointerup', 1);
  await nothingPressed();
  point('pointerdown', 1);
  point('pointerdown', 2, 60);
  point('pointerup', 2, 60);
  point('pointerup', 1);
  await nothingPressed();
  point('pointerdown', 1);
  point('pointercancel', 1);
  await nothingPressed();
  point('pointerdown', 1);
  point('pointermove', 1, 2);
  point('pointerup', 1, 2);
  await expect.element(row).toHaveAttribute('aria-pressed', 'true');
});

test('the zoom goes to the structure pressed, and to the next one after a drag', async () => {
  const screen = await openOn(MEDULLA);
  const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
  await zoomIn.click();
  expect(viewOf(screen.container)).toBe('180 180 360 360');
  await screen.getByRole('button', { name: 'Zoom out' }).click();
  // Its number is at (115, 25); the view stops at the plate's edge.
  await screen.getByRole('button', { name: '2 Nucleus ambiguus' }).click();
  await zoomIn.click();
  expect(viewOf(screen.container)).toBe('0 0 360 360');
  await zoomIn.click();
  expect(viewOf(screen.container)).toBe('25 0 180 180');
  await userEvent.keyboard('{ArrowRight}{ArrowRight}');
  await expect.poll(() => viewOf(screen.container)).toBe('115 0 180 180');
  await screen.getByRole('button', { name: 'Zoom out' }).click();
  expect(viewOf(screen.container)).toBe('25 0 360 360');
  await screen.getByRole('button', { name: '1 Hypoglossal nucleus' }).click();
  await zoomIn.click();
  expect(viewOf(screen.container)).toBe('0 0 180 180');
});

test('a pressed structure is unmarked on the next level, and none there is faint', async () => {
  const screen = await openOn(MEDULLA);
  await screen.getByRole('button', { name: '2 Nucleus ambiguus' }).click();
  expect(screen.container.querySelectorAll('.faint').length).toBeGreaterThan(0);
  await screen.getByRole('button', { name: 'More rostral section' }).click();
  await expect
    .element(screen.getByRole('button', { name: '1 Motor trigeminal nucleus' }))
    .toHaveAttribute('aria-pressed', 'false');
  expect(marked(screen.container)).toEqual([]);
  expect(screen.container.querySelectorAll('.faint')).toHaveLength(0);
});

test('a structure the search found opens its level with its outline marked, until the region is left', async () => {
  const request = { region: PONS.id, level: 'open-medulla', structure: 'ambiguus' };
  sectionRequest.ask(request);
  const screen = await render(DonorSection, { region: PONS, lang: 'en' });
  const row = screen.getByRole('button', { name: '2 Nucleus ambiguus' });
  await expect.element(row).toHaveAttribute('aria-pressed', 'true');
  expect(marked(screen.container)).toEqual([LEVELS['open-medulla']!.structures[1]!.outline]);
  await screen.getByRole('button', { name: 'More rostral section' }).click();
  await expect
    .element(screen.getByRole('button', { name: '1 Motor trigeminal nucleus' }))
    .toHaveAttribute('aria-pressed', 'false');
  expect(marked(screen.container)).toEqual([]);
  expect(screen.container.querySelectorAll('.faint')).toHaveLength(0);
  // Asked again, it comes back to the section.
  sectionRequest.ask({ ...request, structure: 'hypoglossal' });
  await expect
    .element(screen.getByRole('button', { name: '1 Hypoglossal nucleus' }))
    .toHaveAttribute('aria-pressed', 'true');
  await screen.rerender({ region: MEDULLA });
  await expect.poll(() => sectionRequest.for(PONS.id)).toBeNull();
  expect(marked(screen.container)).toEqual([]);
});

test('the link carries the level on screen and the structure marked, while the section is open', async () => {
  const screen = await render(DonorSection, { region: MEDULLA, lang: 'en' });
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
  expect(sectionRequest.shown).toBeNull();
  await screen.getByText('Donor tissue').click();
  const at = (level: string, structure: string | null = null) =>
    expect.poll(() => sectionRequest.shown).toEqual({ region: MEDULLA.id, level, structure });
  await at('open-medulla');
  await screen.getByRole('button', { name: '2 Nucleus ambiguus' }).click();
  await at('open-medulla', 'ambiguus');
  await screen.getByRole('button', { name: 'More rostral section' }).click();
  await at('trigeminal');
  // The row around it is closed, then opened again.
  await screen.rerender({ visible: false });
  await expect.poll(() => sectionRequest.shown).toBeNull();
  await screen.rerender({ visible: true });
  await at('trigeminal');
  await screen.unmount();
  expect(sectionRequest.shown).toBeNull();
});

test('the arrows step along the brainstem and stop at its ends', async () => {
  const screen = await openOn(MEDULLA);
  const next = screen.getByRole('button', { name: 'More caudal section' });
  const previous = screen.getByRole('button', { name: 'More rostral section' });
  await expect.element(next).toHaveAttribute('aria-disabled', 'true');
  (next.element() as HTMLElement).click(); // Playwright does not click a control that is aria-disabled
  await expect.element(screen.getByText('3 of 3')).toBeVisible();
  await previous.click();
  await expect.element(screen.getByText('Mid-pons, trigeminal nuclei')).toBeVisible();
  await expect
    .element(screen.getByRole('button', { name: '1 Motor trigeminal nucleus' }))
    .toBeVisible();
  // A closed ImageBitmap reports a width of 0.
  expect(reads.pictures.get('open-medulla')!.width).toBe(0);
  await previous.click();
  await expect.element(screen.getByText('1 of 3')).toBeVisible();
  await expect.element(previous).toHaveAttribute('aria-disabled', 'true');
});

test('a level that arrives after the reader stepped on is not shown', async () => {
  let release!: () => void;
  reads.gates.set('trigeminal', new Promise((resolve) => (release = resolve)));
  const screen = await openOn(MEDULLA);
  const previous = screen.getByRole('button', { name: 'More rostral section' });
  await expect.element(screen.getByRole('img')).toBeVisible();
  await previous.click();
  await previous.click();
  await expect.element(screen.getByRole('button', { name: '1 Red nucleus' })).toBeVisible();
  reads.pictures.delete('trigeminal');
  release();
  await expect.poll(() => reads.pictures.get('trigeminal')?.width).toBe(0);
  // Shown even for a moment, it would have the level on the picture read a second time.
  expect(reads.levels).toEqual(['open-medulla', 'trigeminal', 'superior-colliculus']);
  await expect.element(screen.getByRole('button', { name: '1 Red nucleus' })).toBeVisible();
  reads.gates.clear();
});

test('another region opens on its own level', async () => {
  const screen = await openOn(MEDULLA);
  await screen.rerender({ region: PONS });
  await expect.element(screen.getByText('2 of 3')).toBeVisible();
});

test('a level that fails to load says so, and Retry or opening the section again reads it again', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.fail = true;
  const screen = await openOn(MEDULLA);
  const alert = screen.getByRole('alert');
  await expect.element(alert).toHaveTextContent('The donor section could not be loaded.');
  await screen.getByText('Donor tissue').click();
  await screen.getByText('Donor tissue').click();
  await expect.poll(() => reads.levels.length).toBe(2);
  reads.fail = false;
  await screen.getByRole('button', { name: 'Retry' }).click();
  await expect.element(screen.getByRole('img')).toBeVisible();
  await expect.element(alert).not.toBeInTheDocument();
  logged.mockRestore();
});

test('a brainstem index that failed to load keeps the section, and Retry opens it on the region’s level', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  reads.indexFailures = 1;
  const screen = await openOn(PONS);
  await expect
    .element(screen.getByRole('alert'))
    .toHaveTextContent('The list of donor sections could not be loaded.');
  await screen.getByRole('button', { name: 'Retry' }).click();
  await expect.element(screen.getByText('2 of 3')).toBeVisible();
  logged.mockRestore();
});

test('a region with a plate of its own keeps it, and one outside the brainstem has neither', async () => {
  const screen = await render(DonorSection, { region: find('nextbrain:right:10385'), lang: 'en' });
  await expect.element(screen.getByText('Donor tissue')).toBeVisible();
  expect(screen.container.querySelector('.level')).toBeNull();
  await screen.rerender({ region: find('learning:left:thalamus') });
  await expect.element(screen.getByText('Donor tissue')).not.toBeInTheDocument();
});
