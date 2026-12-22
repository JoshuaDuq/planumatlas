// The detail view as the app mounts it, over the fake engine and the published catalogues: the search
// of the tab in front is an icon in its location bar (WORK-29), so the subject's title follows the
// navigation, and the region's sheet says what the region does first (INSP-61).
import '../../styles/index.css'; // The page's styles: a hidden panel takes no focus, as in the app.
import { flushSync } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import boundaryFile from '../../../../public/models/cdmd/boundary-certainty.json';
import { createShell } from '../../app/regions/shell-test-support.ts';
import type { BoundaryCertainty } from '../../lib/core/catalog/boundary-certainty.ts';
import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
import { expectAxeCleanOnce, withMedia } from '../../lib/ui/a11y-test-support.ts';

// The reports' chunk, refused as a dropped connection refuses it. A failed import stays failed for the
// page, so this file never loads the reports.
vi.mock('../lesion/reports.ts', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
vi.mock('../../lib/core/assets/published-assets.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-assets.ts')>()),
  reloadWithoutStoredModels: vi.fn(),
}));

vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const REGION = 'destrieux:left:30';
const shell = createShell();
afterEach(() => shell.close());

const state = () => shell.app.world!.view.current;
const list = () => document.getElementById('navigator')!;
const detail = () => document.getElementById('inspector')!;
/** The location bar's search icon. */
const searchIcon = (name = 'Search regions') =>
  page.getByRole('button', { name, exact: true }).element() as HTMLButtonElement;
const listField = () => page.getByRole('combobox', { name: 'Search regions' }).element();

async function pick(id = REGION) {
  shell.engine.emit('pick', { id, point: null });
  flushSync();
  await expect.poll(() => detail().hidden).toBe(false);
}

describe('a region’s detail', () => {
  test('the region search is an icon in the location bar; it shows the list with its field in focus', async () => {
    await shell.open();
    await pick();
    expect(detail().querySelector('input[type="search"]')).toBeNull();
    const icon = searchIcon();
    expect(detail().querySelector('.detail-location')!.contains(icon)).toBe(true);
    expect(icon.getAttribute('aria-keyshortcuts')).toBe('/');
    // The region's title comes right after the navigation.
    const bar = detail().querySelector('.detail-location')!.getBoundingClientRect();
    const title = page.getByRole('heading', { level: 2, name: /./ }).first().element();
    expect(title.getBoundingClientRect().top - bar.bottom).toBeLessThan(40);

    await userEvent.click(icon);
    expect(list().hidden).toBe(false);
    expect(detail().hidden).toBe(true);
    expect(document.activeElement).toBe(listField());
    // `c` is Cortex and `a` nothing; in the field they are letters.
    await userEvent.keyboard('broca');
    expect(state().query).toBe('broca');
    expect(state().cortexVisible).toBe(true);
    expect(state().selectedRegion?.id).toBe(REGION);
  });

  test('`/` from the detail still focuses the list’s own search', async () => {
    await shell.open();
    await pick();
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(listField());
  });

  test('INSP-61 · says what the region does before how it was measured, each thing once', async () => {
    await shell.open();
    // The left precentral gyrus, whose functions are listed by the share its HCP-MMP areas cover.
    await pick('destrieux:left:29');
    const summaries = [...detail().querySelectorAll('.region-detail summary')].filter((summary) =>
      summary.checkVisibility(),
    );
    const rows = summaries.map((summary) => summary.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows.slice(0, 3)).toEqual([
      'Functions, Motor functions 100%, Touch (somatosensation) 80%',
      expect.stringMatching(/^Linked deficits, Post-stroke hemiparesis, ./),
      expect.stringMatching(/^Network, Somatomotor 69\s?%$/),
    ]);
    expect(rows.slice(-2)).toEqual([expect.stringMatching(/^Measurements, /), 'Research data']);
    const headings = rows.map((row) => row.split(',')[0]);
    expect(new Set(headings).size).toBe(headings.length);
    // The commands come first.
    const focus = page.getByRole('button', { name: 'Focus', exact: true }).element();
    expect(
      focus.compareDocumentPosition(summaries[0]!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('axe is clean with the search icon above the detail, in both themes', async () => {
    await shell.open();
    await pick();
    await expectAxeCleanOnce('light', 1280);
    await expectAxeCleanOnce('dark', 1280);
  });
});

describe('boundary certainty', () => {
  test('a neighbour without a 3D model is shown on a cut', async () => {
    await shell.open({
      hash: '#detail=nextbrain&region=nextbrain:right:10048',
      boundaryCertainty: boundaryFile as unknown as BoundaryCertainty,
    });
    // The head of caudate borders the medial orbitofrontal cortex, which only cuts draw.
    const press = async (selector: string, text: string) => {
      const element = () =>
        [...detail().querySelectorAll<HTMLElement>(selector)].find((candidate) =>
          candidate.textContent!.includes(text),
        );
      await expect.poll(element).toBeDefined();
      element()!.click();
    };
    await press('summary', 'Research data');
    await press('summary', 'Boundary certainty');
    await press('.boundary-neighbour', 'Medial orbitofrontal cortex');
    await expect.poll(() => state().selectedRegion?.id).toBe('nextbrain:right:12014');
    expect(state().cutActive).toBe(true);
  });
});

describe('a unit’s parts', () => {
  test('INSP-63 · the thalamus shows its nuclei alone at the NextBrain level, the list in front; a cortical area offers nothing', async () => {
    await shell.open();
    await pick();
    expect(detail().querySelector('.show-parts')).toBeNull();
    await pick('learning:left:thalamus');
    await page.getByRole('button', { name: 'Parts', exact: true }).click();
    await expect.poll(() => state().internalSystem).toBe('Thalamus');
    expect(state()).toMatchObject({
      detail: 'nextbrain',
      cortexVisible: false,
      selectedRegion: null,
    });
    await expect.poll(() => list().hidden).toBe(false);
    expect(detail().hidden).toBe(true);
    // The button left with the sheet: focus is handed on, not dropped on the page.
    await expect.poll(() => document.activeElement).not.toBe(document.body);
  });
});

describe('other tabs', () => {
  test('a function’s profile has the Functions search icon', async () => {
    await shell.open({ hash: '#tab=functions&function=language' });
    await expect.poll(() => detail().hidden).toBe(false);
    await userEvent.click(searchIcon('Search functions'));
    expect(list().hidden).toBe(false);
    await userEvent.keyboard('memory');
    expect(state().functionQuery).toBe('memory');
    expect((document.activeElement as HTMLInputElement).value).toBe('memory');
  });

  test('BUILD-15 · a link that names a function with its atlas shows its profile once the chunk arrives', async () => {
    await shell.open({ hash: '#atlas=hcp-mmp&tab=functions&function=language&lang=en' });
    await expect
      .poll(() => detail().querySelector('[data-function-title]')?.textContent?.trim())
      .toBe('Language');
  });

  test('BUILD-15 · a link that opens on a deficit shows its evidence under its name once the chunk arrives', async () => {
    await shell.open({ hash: '#tab=deficits&deficit=hemiparesis&lang=en' });
    await expect
      .poll(() => detail().querySelector('[data-deficit]')?.textContent?.trim())
      .toBe('Post-stroke hemiparesis');
    await expect
      .poll(() => detail().querySelectorAll('article.association summary').length)
      .toBe(4);
  });

  test('a lesson’s notes stay as the reader left them from landmark to landmark, and while another region is open', async () => {
    await shell.open({ hash: '#tab=circuits&circuit=vision&step=3&lang=en' });
    const note = () =>
      [...detail().querySelectorAll<HTMLDetailsElement>('.circuit-notes details')].find((details) =>
        details.textContent!.trim().startsWith('Connections and scope'),
      );
    await expect.poll(() => note()?.open).toBe(false);
    await userEvent.click(note()!.querySelector('summary')!);
    expect(note()!.open).toBe(true);
    const sheet = () => detail().querySelector('[data-index=about]')!;
    // The lesson comes before its landmark's data sheet.
    expect(note()!.compareDocumentPosition(sheet())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(page.getByRole('button', { name: 'Next landmark' }));
    await expect.poll(() => state().lesson.step).toBe(3);
    expect(note()!.open).toBe(true);
    // Another region's sheet is read whole first; the lesson goes on after it.
    const other = 'hcp-mmp:left:4';
    shell.engine.emit('pick', { id: other, point: null });
    await expect.poll(() => state().selectedRegion?.id).toBe(other);
    flushSync();
    expect(note()!.compareDocumentPosition(sheet())).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    expect(note()!.open).toBe(true);
    await userEvent.click(page.getByRole('button', { name: 'Return to landmark' }));
    await expect.poll(() => state().selectedRegion?.id).not.toBe(other);
    expect(note()!.open).toBe(true);
  });

  test('the Circuits search icon shows the list and puts focus in its search field', async () => {
    await shell.open();
    const world = shell.app.world!;
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    await world.excursions.openCircuit(world.circuits.all[0]!.id);
    flushSync();
    await expect.poll(() => detail().hidden).toBe(false);
    await userEvent.click(searchIcon('Search circuits and maps'));
    expect(list().hidden).toBe(false);
    expect(document.activeElement).toBe(
      page.getByRole('searchbox', { name: 'Search circuits and maps' }).element(),
    );
  });
});

describe('a circuit’s diagram', () => {
  test('CIRC-30 · a pressed box stays where it stands when the notes are drawn again for its landmark', async () => {
    await page.viewport(1280, 520);
    await shell.open();
    const world = shell.app.world!;
    await userEvent.click(page.getByRole('tab', { name: 'Circuits' }));
    await world.excursions.openCircuit('motor');
    flushSync();
    const box = () => document.getElementById('circuit-box-gpe');
    await expect.poll(box).not.toBeNull();
    const pressed = box()!;
    pressed.scrollIntoView({ block: 'center' });
    const scrolled = () => {
      let parent = box()!.parentElement!;
      while (!parent.scrollTop && parent.parentElement) parent = parent.parentElement;
      return parent.scrollTop;
    };
    expect(scrolled()).toBeGreaterThan(0);
    const top = pressed.getBoundingClientRect().top;
    await userEvent.click(pressed);
    await expect.poll(() => state().lesson.step).toBe(4);
    await expect.poll(() => document.activeElement).toBe(box());
    // The route's notes left the page with the pressed box; its successor stands where it stood.
    expect(pressed.isConnected).toBe(false);
    expect(Math.abs(box()!.getBoundingClientRect().top - top)).toBeLessThanOrEqual(1);
    expect(scrolled()).toBeGreaterThan(0);
  });
});

describe('the phone sheet', () => {
  // The app's first paint can hold frames back for over a second, longer than a poll waits. What the
  // app does on a frame is awaited on that frame: its own callbacks run before one asked for later.
  const nextFrame = () => new Promise(requestAnimationFrame);

  test('opening a section at the bottom shows its first row and keeps the summary in reach', async () => {
    await shell.open();
    await page.viewport(375, 667);
    await nextFrame(); // The sheet takes its phone shell.
    // Reduced motion puts the raised sheet on its rest at once, so the panel measured below is still.
    await withMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }], async () => {
      await pick('learning:right:hippocampus');
      await pick('learning:right:hippocampus');
    });
    const body = detail().querySelector<HTMLElement>('.detail-body')!;
    expect(body.getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight);
    expect(body.clientHeight).toBeGreaterThan(120);
    // The last of the linked sections, with enough above it to stand at the panel's bottom.
    const summary = [
      ...detail().querySelectorAll<HTMLElement>('.region-index .related summary'),
    ].at(-1)!;
    const section = summary.closest('details')!;
    summary.scrollIntoView({ block: 'end' });
    const frame = body.getBoundingClientRect();
    expect(summary.getBoundingClientRect().bottom).toBeCloseTo(frame.bottom, 0);
    const before = body.scrollTop;
    await userEvent.click(summary);
    await nextFrame();
    expect(body.scrollTop).toBeGreaterThan(before);
    const row = section.querySelector('button')!;
    expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(frame.bottom + 1);
    expect(summary.getBoundingClientRect().top).toBeGreaterThanOrEqual(frame.top - 1);
    expect(document.activeElement).toBe(summary);
    const open = body.scrollTop;
    // The closed panel scrolls no further than about here: the browser may take back a
    // fraction of a pixel, which reads as one. The summary must not jump.
    const moved = () => Math.abs(body.scrollTop - open);
    await userEvent.keyboard('{Enter}');
    expect(section.open).toBe(false);
    expect(moved()).toBeLessThanOrEqual(1);
    await userEvent.keyboard('{Enter}');
    await nextFrame();
    expect(moved()).toBeLessThanOrEqual(1);
  });

  test('the search icon is on screen and takes a tap', async () => {
    await shell.open();
    await page.viewport(375, 812);
    // A pick at peek names the region in the grip; picking it again raises the sheet (REGION-25).
    await pick();
    await pick();
    const icon = searchIcon();
    await expect.poll(() => icon.checkVisibility()).toBe(true);
    // Once the sheet the second pick raised has come to rest.
    await expect.poll(() => icon.getBoundingClientRect().bottom).toBeLessThanOrEqual(812);
    expect(icon.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await userEvent.click(icon);
    expect(document.activeElement).toBe(listField());
    expect(list().hidden).toBe(false);
  });
});

describe('a placed lesion', () => {
  test('BUILD-15 · its report is a chunk of its own; a refused download says so and offers Reload', async () => {
    await shell.open();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    shell.app.world!.lesion.place([-40, 20, 10]);
    shell.app.ports.showDetail();
    const failed = () => detail().querySelector('[role="alert"].report-failed');
    await expect
      .poll(() => failed()?.textContent?.trim())
      .toBe('A file could not be downloaded. Check the connection and try again.');
    expect(detail().querySelector('.lesion-report')).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Reload', exact: true }));
    expect(reloadWithoutStoredModels).toHaveBeenCalledOnce();
  });
});
