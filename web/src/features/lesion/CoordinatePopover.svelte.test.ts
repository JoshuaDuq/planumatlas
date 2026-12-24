// The coordinate entry: every published space and the unstated choice are offered, and what cannot
// be read or lies beyond the template's brain is said under the field instead of being placed.
import { tick } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import type { CoordinateSpaces } from '../../lib/types/index.ts';
import CoordinatePopover from './CoordinatePopover.svelte';

const metadata = {
  spaces: [
    { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym', description: 'fMRIPrep' },
    { id: 'spm12', label: 'SPM12 (TPM)', description: 'SPM12' },
  ],
} as unknown as CoordinateSpaces;

const lesion = {
  kind: 'lesion',
  sphere: null,
  coordinate: null,
  remove() {},
} as unknown as LesionStore;

afterEach(() => cleanup());

function mount(
  place: (entered: number[], space: string) => Promise<boolean>,
  spaces: CoordinateSpaces = metadata,
  typed?: string,
) {
  const spy = vi.fn(place);
  render(CoordinatePopover, {
    lesion,
    placement: { metadata: spaces, place: spy },
    typed,
    lang: 'en',
    reportShown: () => false,
    onReport() {},
  });
  const field = document.querySelector<HTMLInputElement>('input[type="text"]')!;
  const select = document.querySelector('select')!;
  const button = [...document.querySelectorAll('button')].find((b) => b.type === 'submit')!;
  return { spy, field, select, button };
}

const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null;

test('offers each published space by its label, then the unstated choice, which it starts on', () => {
  const { select } = mount(async () => true);
  expect([...select.options].map((option) => [option.value, option.text])).toEqual([
    ['mni152nlin2009casym', 'MNI152NLin2009cAsym'],
    ['spm12', 'SPM12 (TPM)'],
    ['unstated', 'MNI, template not stated'],
  ]);
  expect(select.value).toBe('unstated');
  expect(document.body.textContent).toContain(
    'MNI152 coordinates only; Talairach and other spaces are not accepted.',
  );
});

test('links its English methods page', async () => {
  mount(async () => true);
  const methods = page.getByRole('link', {
    name: 'Method and limits (opens in a new tab)',
    exact: true,
  });
  await expect
    .element(methods)
    .toHaveAttribute('href', '/docs/features/published-coordinates.html');
  await expect.element(methods).toHaveAttribute('hreflang', 'en');
});

test('opens with the numbers typed in the search, for the reader to choose their template', () => {
  const { spy, field, select } = mount(async () => true, metadata, '-44, 22, 18');
  expect(field.value).toBe('-44, 22, 18');
  expect(select.value).toBe('unstated');
  expect(spy).not.toHaveBeenCalled();
});

test('places a pasted coordinate in the chosen space', async () => {
  const { spy, field, select, button } = mount(async () => true);
  await userEvent.fill(field, '(−42\t22\t6)');
  await userEvent.selectOptions(select, 'spm12');
  await userEvent.click(button);
  expect(spy).toHaveBeenCalledWith([-42, 22, 6], 'spm12');
  expect(alert()).toBe(null);
});

test('says what it could not read, and does not place it', async () => {
  const { spy, field, select, button } = mount(async () => true);
  await userEvent.fill(field, '-42, 22');
  await userEvent.click(button);
  expect(alert()).toBe('Enter three numbers, x, y, z, in millimetres.');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(document.activeElement).toBe(field);
  expect(field.nextElementSibling).toBe(document.querySelector('[role="alert"]'));
  await userEvent.selectOptions(select, 'spm12');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(alert()).toBe('Enter three numbers, x, y, z, in millimetres.');
  await userEvent.fill(field, '-42, 22,');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(alert()).toBe('Enter three numbers, x, y, z, in millimetres.');
  await userEvent.fill(field, '-42, 22, 6');
  expect(field.getAttribute('aria-invalid')).toBe('false');
  expect(alert()).toBeNull();
  expect(spy).not.toHaveBeenCalled();
});

test('refuses a position copied from this brain, which is not MNI', async () => {
  const { spy, field, button } = mount(async () => true);
  await userEvent.fill(field, '−44.0, +22.0, +18.0\u202fmm surface RAS');
  await userEvent.click(button);
  expect(alert()).toBe('This position is in surface RAS, not an MNI coordinate.');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(spy).not.toHaveBeenCalled();
});

test('says when the coordinate lies beyond the template’s brain', async () => {
  const { field, button } = mount(async () => false);
  await userEvent.fill(field, '90, 0, 0');
  await userEvent.click(button);
  await expect
    .poll(alert)
    .toBe('This coordinate lies beyond the template’s brain, so it is not placed.');
});

test('a late answer does not speak for a coordinate typed since', async () => {
  let answer!: (inside: boolean) => void;
  const { spy, field, button } = mount(() => new Promise((resolve) => (answer = resolve)));
  await userEvent.fill(field, '90, 0, 0');
  await userEvent.click(button);
  await userEvent.fill(field, '-42, 22, 6');
  answer(false);
  await spy.mock.results[0]!.value;
  await tick();
  expect(alert()).toBe(null);
  expect(button.disabled).toBe(false);
});

test('the landing names its millimetres: surface RAS on a person, MNI on the template', async () => {
  const placed = {
    kind: 'coordinate',
    sphere: { centre: [-38, 44, 26], radius: 5 },
    coordinate: null,
  } as unknown as LesionStore;
  const show = (spaces: CoordinateSpaces) =>
    render(CoordinatePopover, {
      lesion: placed,
      placement: { metadata: spaces, place: async () => true },
      lang: 'en',
      reportShown: () => false,
      onReport() {},
    });
  const centre = () => document.querySelector('.centre')!.textContent!.trim();
  show(metadata);
  expect(centre()).toMatch(/^Lands at −38\.0, \+44\.0, \+26\.0.mm surface\u00a0RAS$/);
  cleanup();
  await loadTemplateCopy('mni152');
  const native = {
    scale: 0.9,
    template_to_surface_ras_mm: [
      [0.9, 0, 0, -0.45],
      [0, 0.9, 0, 15.75],
      [0, 0, 0.9, -16.65],
      [0, 0, 0, 1],
    ],
  };
  show({
    spaces: [{ ...metadata.spaces[0], native }, metadata.spaces[1]],
  } as unknown as CoordinateSpaces);
  expect(centre()).toMatch(/^Lands at −41\.7, \+31\.4, \+47\.4.mm in MNI152NLin2009cAsym$/);
});

test('Remove leaves focus on the field, not the page', async () => {
  const placed = $state({
    kind: 'coordinate',
    sphere: { centre: [-38, 44, 26], radius: 5 } as { centre: number[]; radius: number } | null,
    coordinate: null,
    remove: () => (placed.sphere = null),
  });
  render(CoordinatePopover, {
    lesion: placed as unknown as LesionStore,
    placement: { metadata, place: async () => true },
    lang: 'en',
    reportShown: () => false,
    onReport() {},
  });
  await page.getByRole('button', { name: 'Remove' }).click();
  expect(placed.sphere).toBeNull();
  await expect
    .poll(() => document.activeElement)
    .toBe(document.querySelector('input[type="text"]'));
});

test('on the reader’s scan it asks for a scanner coordinate and no template, and says what lies beyond the brain', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const own = {
    spaces: [
      { id: 'scanner', label: 'This scan’s space', description: '', native: { scanner: true } },
    ],
    unstated: { reads_as: 'scanner', alternatives: [] },
  } as unknown as CoordinateSpaces;
  const { spy, field, select, button } = mount(async () => false, own);
  expect(select).toBe(null);
  expect(document.querySelector(`label[for="${field.id}"]`)!.textContent).toBe(
    'Scanner coordinate, mm',
  );
  expect(document.querySelector('.hint')!.textContent).toContain('Not MNI.');
  await userEvent.fill(field, '3, -4, 5');
  await userEvent.click(button);
  // The scan's one space is what a coordinate with no template stated reads as.
  expect(spy).toHaveBeenCalledWith([3, -4, 5], 'unstated');
  await expect.poll(alert).toBe('This coordinate lies beyond the brain, so it is not placed.');
});

/** A FreeSurfer folder's scan: its own space, then MNI152NLin2009cAsym from the folder's warp. */
const folder = {
  spaces: [
    {
      id: 'scanner',
      label: 'This scan’s space',
      description: 'Scanner RAS',
      native: { scanner: true },
    },
    {
      id: 'mni152nlin2009casym',
      label: 'MNI152NLin2009cAsym',
      description: 'fMRIPrep',
      field: {},
      registration: {},
    },
  ],
  unstated: { reads_as: 'scanner', alternatives: [] },
} as unknown as CoordinateSpaces;

test('on a FreeSurfer folder registered to MNI it offers the scan’s own space first and chosen, then the template, each with its note', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const { spy, field, select, button } = mount(async () => false, folder);
  expect([...select.options].map((option) => [option.value, option.text])).toEqual([
    ['unstated', 'This scan’s space'],
    ['mni152nlin2009casym', 'MNI152NLin2009cAsym'],
  ]);
  expect(select.value).toBe('unstated');
  expect(document.querySelector(`label[for="${select.id}"]`)!.textContent).toBe('Space');
  const label = () => document.querySelector(`label[for="${field.id}"]`)!.textContent;
  const hint = () => document.querySelector('.hint')!.textContent;
  expect(label()).toBe('Scanner coordinate, mm');
  expect(hint()).toContain('Not MNI.');
  await userEvent.selectOptions(select, 'mni152nlin2009casym');
  expect(label()).toBe('MNI coordinate, mm');
  expect(hint()).toBe(
    'MNI152NLin2009cAsym millimetres, placed by this folder’s own SynthMorph registration (FreeSurfer 8.2’s), which Planum reads and does not run.',
  );
  await userEvent.fill(field, '-42, 22, 6');
  await userEvent.click(button);
  expect(spy).toHaveBeenCalledWith([-42, 22, 6], 'mni152nlin2009casym');
  await expect
    .poll(alert)
    .toBe(
      'This coordinate lies beyond what the folder’s registration carries, so it is not placed.',
    );
});

test('on a folder whose warp was refused it offers the scan’s own space alone and says why', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const refused = {
    spaces: folder.spaces.slice(0, 1),
    unstated: folder.unstated,
    warp_refused: { reason: 'folded', cells: 1234 },
  } as unknown as CoordinateSpaces;
  const { select } = mount(async () => false, refused);
  expect(select).toBe(null);
  expect(document.querySelector('.hint')!.textContent).toContain(
    'Not MNI. The folder’s SynthMorph warp to MNI152NLin2009cAsym is not read: it folds 1 234 cells of the grid.',
  );
});
