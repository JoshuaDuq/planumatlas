import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import manifest from '../../../../public/models/cdmd/manifest.json';
import type { Region } from '../../lib/types/index.ts';
import type { DonorPlate } from '../../lib/core/catalog/donor-sections.ts';
import { expectInkKept } from '../../lib/ui/a11y-test-support.ts';
import { drawnPixels, resetGraphics } from '../../lib/ui/canvas-test-support.ts';
import DonorPair from './DonorPair.svelte';
import DonorWindow from './DonorWindow.svelte';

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

const index = vi.hoisted(() => ({ fail: false }));
vi.mock('../../lib/core/catalog/donor-sections.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/catalog/donor-sections.ts')>()),
  donorDirectory: async () => {
    if (index.fail) throw new TypeError('Failed to fetch');
    return new Map([[385, 3]]);
  },
}));

test('an index that fails to load says so, and opening the dialog again retries', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  index.fail = true;
  const screen = await render(DonorPair, {
    open: true,
    lang: 'en',
    regions: manifest.regions as unknown as Region[],
    code: 385,
    plate: PLATE,
    picture: await createImageBitmap(new ImageData(720, 720)),
  });
  await expect
    .element(screen.getByRole('alert'))
    .toHaveTextContent('The donor section could not be loaded.');
  expect(logged).toHaveBeenCalledWith(new TypeError('Failed to fetch'));
  index.fail = false;
  await screen.rerender({ open: false });
  await screen.rerender({ open: true });
  await expect.element(screen.getByText('Choose another section')).toBeVisible();
  expect(screen.container.querySelector('[role="alert"]')).toBeNull();
  logged.mockRestore();
});

test('forced colours keep the ink of the plate’s letters on their dark halo', async () => {
  const screen = await render(DonorWindow, {
    lang: 'en',
    plate: PLATE,
    code: 385,
    name: 'Red nucleus',
    picture: await createImageBitmap(new ImageData(720, 720)),
    field: PLATE.field_mm,
    outlines: true,
    ruler: false,
  });
  const marks = screen.container.querySelectorAll('.frame span');
  expect(marks).toHaveLength(4);
  await expectInkKept(marks);
});

test('a compared coronal section says it is seen from behind', async () => {
  const screen = await render(DonorWindow, {
    lang: 'en',
    plate: PLATE,
    code: 385,
    name: 'Red nucleus',
    picture: await createImageBitmap(new ImageData(720, 720)),
    field: PLATE.field_mm,
    outlines: true,
    ruler: false,
  });
  expect(screen.container.querySelector('figcaption')!.textContent).toContain(
    'Coronal section from behind',
  );
});

test('the section is drawn again after the graphics process restarts', async () => {
  const pixels = new ImageData(720, 720);
  pixels.data.fill(255);
  const screen = await render(DonorWindow, {
    lang: 'en',
    plate: PLATE,
    code: 385,
    name: 'Red nucleus',
    picture: await createImageBitmap(pixels),
    field: PLATE.field_mm,
    outlines: true,
    ruler: false,
  });
  const canvas = screen.container.querySelector('canvas')!;
  await expect.poll(() => drawnPixels(canvas)).toBe(720 * 720);
  resetGraphics(canvas);
  await expect.poll(() => drawnPixels(canvas)).toBe(720 * 720);
});
