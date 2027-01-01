// The phone sheet in a real browser: its behaviour, the Material 3 standard-sheet and WCAG 2.2 criteria,
// and the desktop to phone transition after load.
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axe from 'axe-core';
import { cdp, page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { expectAxeClean, expectAxeCleanOnce, withMedia } from '../../lib/ui/a11y-test-support.ts';
import '../../app/layout.css';
import { SHEET_RESPONSE, angularFrequency, noOvershoot, springAt } from '../../lib/core/spring.ts';
import { newWorld, type World } from '../workspace/workspace-test-world.ts';
import type Sheet from './Sheet.svelte';
import Fixture from './sheet-test-support.svelte';
import { newRecorded, type Recorded } from './sheet-test-support.ts';

const PHONE: [number, number] = [390, 844];
const SIDEWAYS: [number, number] = [844, 390];
const DESKTOP: [number, number] = [1280, 800];

const el = (id: string) => document.getElementById(id) as HTMLElement;
const sheet = () => el('sheet');
const handle = () => document.querySelector('.sheet-handle') as HTMLButtonElement;
const strip = () => document.querySelector('.sheet-selection') as HTMLButtonElement;
const clearButton = () => document.querySelector('.sheet-selection-clear') as HTMLButtonElement;
const tab = (name: string) => page.getByRole('tab', { name, exact: true });
const tablist = () => document.querySelector('[role=tablist]') as HTMLElement;
const announced = () => document.querySelector('[role=status]')!.textContent;
const focused = () => document.activeElement;
const box = (element: Element) => element.getBoundingClientRect();
const stageBox = () => box(el('viewport'));
/** The sheet's written size along its axis. */
const span = () => parseFloat(sideways() ? sheet().style.width : sheet().style.height);
const sideways = () => innerWidth > innerHeight && innerHeight <= 480;
/** How far the drawn sheet still is from the rest it reported, as the stage chrome reads it. */
const lag = () => el('viewport').style.getPropertyValue('--sheet-lag');
/** The sheet has sprung to where it was told to be: nothing is left between it and its rest. */
const rested = () => vi.waitFor(() => expect(lag()).toBe(''), { timeout: 2000 });
const contrast = (a: string, b: string) => {
  const luminance = (colour: string) => {
    const [r, g, bl] = colour
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map((c) => {
        const v = Number(c) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
/**
 * The window size last asked for. A case that needs the size it already has does not ask again, so a
 * run of phone cases resizes once, not three times each.
 */
let requested: readonly [number, number] | null = null;
async function resize(width: number, height: number) {
  if (requested?.[0] === width && requested[1] === height) return;
  requested = [width, height];
  if (innerWidth === width && innerHeight === height) return;
  // The sheet turns on the window's resize event, which fires in a rendering step after the new size
  // reads back. A case that turned again as soon as the size read back could do so before the event,
  // and the sheet would never see the first turn (on a loaded runner, 4 times in 15).
  const fired = new Promise<void>((resolve) => {
    const onResize = () => {
      if (innerWidth !== width || innerHeight !== height) return;
      removeEventListener('resize', onResize);
      resolve();
    };
    addEventListener('resize', onResize);
  });
  await page.viewport(width, height);
  await fired;
}
/** Reduced motion puts the sheet on its rest at once: every case but the ones that test motion runs so. */
const reduceMotion = (value: 'reduce' | '') =>
  cdp().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }],
  });
const lastInsets = (recorded: Recorded) => recorded.insets.at(-1)!;

interface Mounted {
  world: World;
  stage: { sheetFull: boolean };
  recorded: Recorded;
}

async function mount(
  size = PHONE,
  fields: Partial<World> = {},
  rows = 3,
  holder: { sheet?: Sheet } = {},
  search?: string,
): Promise<Mounted> {
  await resize(...size);
  const world = $state(newWorld(fields));
  const stage = { sheetFull: false };
  const recorded = newRecorded();
  render(Fixture, { world, stage, recorded, rows, holder, search });
  await expect.element(tab(world.lang === 'fr' ? 'Anatomie' : 'Anatomy')).toBeVisible();
  return { world, stage, recorded };
}

/** A pointer event with a controlled time: the release velocity is read from `timeStamp`. */
function pointer(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  target: EventTarget,
  { x = 30, y = 0, at = 0, id = 1, primary = true, button = 0 } = {},
) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: id,
    isPrimary: primary,
    button,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, 'timeStamp', { value: at });
  target.dispatchEvent(event);
}

/**
 * Presses on `target` (the handle) and returns the finger. `grow` is how far the sheet has been pulled
 * open, whichever axis it is on: upward upright, rightward sideways. `time` is the event's time in ms.
 */
function grip(target: Element = handle(), id = 1) {
  const rect = box(target);
  const x = rect.left + rect.width / 2;
  const y = rect.top + 4;
  const at = (grow: number) => (sideways() ? { x: x + grow, y } : { x, y: y - grow });
  pointer('pointerdown', target, { ...at(0), at: 0, id });
  return {
    move: (grow: number, time: number, from = id) =>
      pointer('pointermove', window, { ...at(grow), at: time, id: from }),
    release: (grow: number, time: number) =>
      pointer('pointerup', window, { ...at(grow), at: time, id }),
    cancel: (grow: number, time: number, from = id) =>
      pointer('pointercancel', window, { ...at(grow), at: time, id: from }),
  };
}

/** A pointer's click, as the handle sees one: `detail` 1, where Enter's click has 0. */
const pointerClick = (target: Element) =>
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));

const halfSpan = () => Math.round((sideways() ? innerWidth : stageBox().height) * 0.5);
const fullSpan = () => (sideways() ? Math.round(innerWidth * 0.62) : stageBox().height - 128);
const dragging = () => sheet().dataset.dragging;

beforeEach(async () => {
  // Every change of rest would otherwise wait out the spring.
  await reduceMotion('reduce');
});
afterEach(async () => {
  cleanup();
  await reduceMotion('');
  document.documentElement.removeAttribute('style');
  document.head.querySelectorAll('style[data-test]').forEach((style) => style.remove());
});
afterAll(() => page.viewport(...DESKTOP));

describe('the shell', () => {
  test('on a phone the sheet is a fixed bottom sheet at peek, hugging its tabs, with its panels hidden', async () => {
    const { recorded } = await mount();
    await rested();
    const rect = box(sheet());
    expect(getComputedStyle(sheet()).position).toBe('fixed');
    expect(rect.bottom).toBe(innerHeight);
    expect(sheet().dataset.detent).toBe('peek');
    expect(sheet().hasAttribute('data-own-keys')).toBe(true);
    // Peek ends where the tabs do: nothing of the grip is cut off, and no slack is left under it.
    expect(box(tablist()).bottom).toBeLessThanOrEqual(rect.bottom);
    expect(rect.bottom - box(tablist()).bottom).toBeLessThan(3);
    expect(getComputedStyle(el('navigator')).visibility).toBe('hidden');
    expect(getComputedStyle(el('inspector')).visibility).toBe('hidden');
    // The span reported is the one drawn.
    expect(lastInsets(recorded)).toEqual({
      insets: { top: 0, right: 0, bottom: rect.height, left: 0 },
      settle: true,
    });
  });

  test('on a desktop the sheet is not a box and the grip is gone', async () => {
    const { recorded, stage } = await mount(DESKTOP);
    expect(getComputedStyle(sheet()).display).toBe('contents');
    expect(handle().checkVisibility()).toBe(false);
    expect(sheet().dataset.detent).toBeUndefined();
    expect(sheet().style.height).toBe('');
    expect(lastInsets(recorded).insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    expect(stage.sheetFull).toBe(false);
    expect(getComputedStyle(el('navigator')).visibility).toBe('visible');
  });

  test('a desktop window narrowed to a phone after load sets the sheet up and reports its cover', async () => {
    const { recorded } = await mount(DESKTOP);
    await resize(...PHONE);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBe('peek'));
    // The report that matters is the last one, from a laid-out grip: legacy's first one could stay at 0.
    await vi.waitFor(() => {
      const bottom = lastInsets(recorded).insets.bottom!;
      expect(bottom).toBeGreaterThan(60);
      expect(bottom).toBe(Math.round(box(sheet()).height));
    });
    await resize(...DESKTOP);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBeUndefined());
    expect(lastInsets(recorded).insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    expect(sheet().style.height).toBe('');
  });

  test('a phone held sideways is a side sheet from the stage top, and rotating swaps the axis', async () => {
    const { recorded } = await mount(PHONE);
    await resize(...SIDEWAYS);
    await vi.waitFor(() => expect(sheet().style.width).not.toBe(''));
    await rested();
    expect(sheet().style.height).toBe('');
    expect(sheet().style.top).toBe(`${Math.round(stageBox().top)}px`);
    expect(box(sheet()).left).toBe(0);
    // Peek is as wide as the one row of tabs, and the cover is reported on the left edge.
    expect(box(tablist()).right).toBeLessThanOrEqual(box(sheet()).right);
    expect(box(sheet()).right - box(tablist().lastElementChild!).right).toBeLessThan(40);
    expect(lastInsets(recorded).insets).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: span(),
    });
    // The rail at peek is full height, so it keeps its panel rather than an empty column. The panel
    // follows the media query, which a resize re-evaluates after its own rendering step.
    await vi.waitFor(() => expect(getComputedStyle(el('navigator')).visibility).toBe('visible'));
    expect(box(el('navigator')).height).toBeGreaterThan(100);
    await resize(...PHONE);
    await vi.waitFor(() => expect(sheet().style.height).not.toBe(''));
    expect(sheet().style.width).toBe('');
    expect(sheet().style.top).toBe('');
    await vi.waitFor(() => expect(getComputedStyle(el('navigator')).visibility).toBe('hidden'));
  });

  test('turning the phone moves the panel with the sheet, before the media query reports the turn', async () => {
    await mount(PHONE);
    await rested();
    // The window's resize event runs a rendering step before media queries are evaluated again, so
    // a listener added after the sheet's own sees the sheet as that step leaves it.
    const seen: { rail: boolean; panel: string | undefined }[] = [];
    const look = () =>
      seen.push({ rail: sheet().style.width !== '', panel: sheet().dataset.panel });
    addEventListener('resize', look);
    try {
      await resize(...SIDEWAYS);
      await vi.waitFor(() => expect(sheet().dataset.panel).toBe('shown'));
      await resize(...PHONE);
      await vi.waitFor(() => expect(sheet().dataset.panel).toBe('hidden'));
    } finally {
      removeEventListener('resize', look);
    }
    expect(seen.some(({ rail }) => rail)).toBe(true);
    expect(seen.filter(({ rail, panel }) => rail !== (panel === 'shown'))).toEqual([]);
  });

  test.each([
    [667, 375, 'en', 'peek'],
    [667, 375, 'fr', 'half'],
    [568, 320, 'fr', 'full'],
  ] as const)('all five tabs fit at %i × %i in %s at %s', async (width, height, lang, rest) => {
    await mount([width, height], { lang });
    await rested();
    if (rest !== 'peek') handle().click();
    if (rest === 'full') handle().click();
    await rested();
    expect(sheet().dataset.detent).toBe(rest);
    const tabs = tablist();
    expect(tabs.scrollWidth).toBe(tabs.clientWidth);
    expect(tabs.children).toHaveLength(5);
    expect(box(tabs.firstElementChild!).left).toBe(12);
    expect(box(tabs).right - box(tabs.lastElementChild!).right).toBeCloseTo(12, 0);
    for (const tab of tabs.children) {
      expect(box(tab).width).toBeGreaterThanOrEqual(44);
      expect(box(tab).height).toBeGreaterThanOrEqual(44);
      expect(box(tab).right).toBeLessThanOrEqual(box(tabs).right);
    }
  });

  test('the space between expanded tabs does not widen the collapsed rail', async () => {
    await mount([780, 360]);
    await rested();
    const peek = span();
    handle().click();
    handle().click();
    await rested();
    expect(span()).toBe(fullSpan());
    const tabs = tablist();
    expect(box(tabs).right - box(tabs.lastElementChild!).right).toBeCloseTo(12, 0);
    handle().click();
    await rested();
    expect(span()).toBe(peek);
  });

  test('oversized landscape tabs scroll while the sheet keeps three distinct widths', async () => {
    document.documentElement.style.fontSize = '200%';
    await mount([690, 320]);
    await rested();
    const peek = span();
    expect(peek).toBeLessThan(halfSpan());
    const tabs = tablist();
    expect(tabs.scrollWidth).toBeGreaterThan(tabs.clientWidth);
    const last = tabs.lastElementChild as HTMLElement;
    last.focus();
    expect(box(last).right).toBeLessThanOrEqual(box(tabs).right);
    const finger = grip(last);
    finger.move(60, 10);
    expect(dragging()).toBe('false');
    finger.release(60, 30);
    expect(span()).toBe(peek);
    await expect.poll(() => tabs.hasAttribute('data-scrollable')).toBe(true);
    handle().focus();
    await userEvent.keyboard('{Enter}');
    expect(span()).toBe(halfSpan());
    await userEvent.keyboard('{Enter}');
    expect(span()).toBe(fullSpan());
  });

  test('at 320×256 the rail has three widths and Clear never covers the statement', async () => {
    await mount([320, 256], { selection: { ...SELECTION, label: 'Hippocampal formation' } });
    await rested();
    const statement = () => box(document.querySelector('.sheet-disclaimer')!);
    for (const width of [116, 160, 276]) {
      expect(span()).toBe(width);
      expect(box(clearButton()).bottom).toBeLessThanOrEqual(statement().top);
      expect(box(strip()).right).toBeLessThanOrEqual(box(clearButton()).left);
      strip().focus();
      const side = box(strip().querySelector('.sheet-selection-side')!);
      expect(side.height).toBeGreaterThan(0);
      expect(side.bottom).toBeLessThanOrEqual(box(strip()).bottom);
      expect(
        strip().contains(
          document.elementFromPoint(side.x + side.width / 2, side.y + side.height / 2),
        ),
      ).toBe(true);
      expect(box(handle()).height).toBeGreaterThanOrEqual(44);
      expect(box(handle()).width).toBeGreaterThanOrEqual(44);
      if (width === 276) {
        expect(box(handle()).left).toBeGreaterThanOrEqual(box(tablist()).right);
        expect(box(handle()).top).toBe(box(tablist()).top);
      }
      handle().focus();
      await userEvent.keyboard('{Enter}');
    }
    expect(span()).toBe(116);
  });

  test('a narrow landscape window taller than 480 px keeps the bottom sheet', async () => {
    await mount([780, 700]);
    expect(sheet().style.height).not.toBe('');
    expect(sheet().style.width).toBe('');
    expect(getComputedStyle(sheet()).bottom).toBe('0px');
  });

  test('at 320×256 a truncated name opens the full detail and keeps the statement clear', async () => {
    await mount([320, 256], { selection: { ...SELECTION, label: 'Hippocampal formation' } });
    await rested();
    strip().focus();
    await userEvent.keyboard('{Enter}');
    expect(sheet().dataset.detent).toBe('full');
    await vi.waitFor(() => expect(focused()).toBe(document.querySelector('.detail-back')));
    handle().focus();
    await userEvent.keyboard('{Enter}');
    expect(sheet().dataset.detent).toBe('peek');
    expect(box(document.querySelector('.sheet-disclaimer')!).right).toBeLessThanOrEqual(
      box(handle()).left,
    );
  });
});

describe('the handle', () => {
  test('steps peek, half, full, peek: names, announces, reports and tells the stage about a full sheet', async () => {
    const { recorded, stage } = await mount();
    const vh = stageBox().height;
    const rests: [number, string, string, boolean][] = [
      [Math.round(vh * 0.5), 'Expand panel', 'Panel half open', false],
      [vh - 128, 'Collapse panel', 'Panel fully open', true],
    ];
    const peek = span();
    for (const [expected, name, message, full] of rests) {
      await userEvent.click(handle());
      expect(span()).toBe(expected);
      expect(handle().getAttribute('aria-label')).toBe(name);
      expect(announced()).toBe(message);
      expect(stage.sheetFull).toBe(full);
      expect(lastInsets(recorded).insets.bottom).toBe(expected);
    }
    await userEvent.click(handle());
    expect(span()).toBe(peek);
    expect(handle().getAttribute('aria-label')).toBe('Expand panel');
    expect(announced()).toBe('Panel collapsed');
    expect(stage.sheetFull).toBe(false);
    expect(recorded.detents).toEqual(['half', 'full', 'peek']);
  });

  test('a keyboard activation puts the sheet on its rest at once, a pointer one springs there', async () => {
    await reduceMotion('');
    await mount();
    const peek = span();
    handle().focus();
    await userEvent.keyboard('{Enter}');
    expect(sheet().dataset.detent).toBe('half');
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe('');
    pointerClick(handle());
    expect(sheet().dataset.detent).toBe('full');
    // Nothing has moved before the spring's first frame, and the stage chrome is held where the sheet is.
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe(`${halfSpan() - fullSpan()}px`);
    await rested();
    expect(span()).toBe(fullSpan());
    handle().focus();
    await userEvent.keyboard(' ');
    expect(span()).toBe(peek);
    expect(lag()).toBe('');
  });

  test('it is a named native button, the name is French in French, and Escape leaves the sheet alone', async () => {
    await mount(PHONE, { lang: 'fr' });
    expect(handle().tagName).toBe('BUTTON');
    expect(handle().getAttribute('aria-label')).toBe('Déplier le panneau');
    expect(handle().getAttribute('aria-controls')).toBe('workspace-panel');
    expect(el('workspace-panel')).not.toBeNull();
    expect(handle().hasAttribute('aria-expanded')).toBe(false);
    handle().focus();
    await userEvent.keyboard('{Enter}');
    expect(announced()).toBe('Panneau à moitié ouvert');
    await userEvent.keyboard('{Escape}');
    expect(sheet().dataset.detent).toBe('half');
    expect(document.body.textContent).toContain('Pas une anatomie clinique');
  });
});

describe('dragging the grip', () => {
  test('a slow drag moves only past 8 px, follows the finger unsettled, and settles on the nearest rest', async () => {
    const { recorded } = await mount();
    await rested();
    const peek = span();
    const finger = grip();
    finger.move(7, 10);
    expect(dragging()).toBe('false');
    expect(span()).toBe(peek);
    finger.move(halfSpan() - peek - 30, 50);
    expect(dragging()).toBe('true');
    expect(span()).toBe(halfSpan() - 30);
    expect(lastInsets(recorded)).toMatchObject({ settle: false });
    // Released long after its last move: there is no throw, so position alone decides.
    finger.release(halfSpan() - peek - 30, 400);
    expect(dragging()).toBe('false');
    expect(span()).toBe(halfSpan());
    expect(lastInsets(recorded)).toMatchObject({ settle: true });
    expect(recorded.detents).toEqual(['half']);
    expect(announced()).toBe('Panel half open');
  });

  test('a flick is thrown to the rest it would coast to however little it travelled, and stops at the ends', async () => {
    const { stage } = await mount();
    await rested();
    const peek = span();
    // 30 px in 60 ms is 0.5 px/ms, which coasts 250 px: half, though 30 px is nearer peek.
    let finger = grip();
    finger.move(30, 60);
    finger.release(30, 70);
    expect(span()).toBe(halfSpan());
    finger = grip();
    finger.move(-30, 60);
    finger.release(-30, 70);
    expect(span()).toBe(peek);
    // 30 px in 10 ms, 3 px/ms, crosses half to full in one throw.
    finger = grip();
    finger.move(30, 10);
    finger.release(30, 20);
    expect(span()).toBe(fullSpan());
    expect(stage.sheetFull).toBe(true);
    finger = grip();
    finger.move(40, 10);
    finger.release(40, 20);
    expect(span()).toBe(fullSpan());
    expect(stage.sheetFull).toBe(true);
    // Thrown down from full, it passes half to peek.
    finger = grip();
    finger.move(-30, 10);
    finger.release(-30, 20);
    expect(span()).toBe(peek);
  });

  test('a throw that stopped before the finger lifted is not a flick', async () => {
    await mount();
    await rested();
    const peek = span();
    const finger = grip();
    finger.move(30, 10);
    finger.release(30, 170);
    expect(span()).toBe(peek);
  });

  test('past the ends the sheet resists: it follows less than the finger and never beyond 72 px', async () => {
    await mount();
    await rested();
    const peek = span();
    let finger = grip();
    finger.move(-500, 10);
    expect(span()).toBeLessThan(peek);
    expect(span()).toBeGreaterThanOrEqual(peek - 72);
    finger.release(-500, 400);
    await userEvent.click(handle());
    await userEvent.click(handle());
    await rested();
    finger = grip();
    finger.move(20, 10);
    expect(span() - fullSpan()).toBeGreaterThan(8);
    expect(span() - fullSpan()).toBeLessThan(20);
    finger.move(5000, 20);
    expect(span() - fullSpan()).toBeLessThanOrEqual(72);
    finger.release(5000, 400);
    expect(span()).toBe(fullSpan());
  });

  test('the click that ends a drag on a button is swallowed, a tap that never dragged is not', async () => {
    const { recorded } = await mount();
    await rested();
    let finger = grip();
    finger.move(60, 10);
    finger.release(60, 400);
    handle().click();
    expect(recorded.detents).toEqual(['peek']);
    // Once the release's own click is past, the handle works again.
    await new Promise((resolve) => setTimeout(resolve, 0));
    handle().click();
    expect(span()).toBe(halfSpan());
    finger = grip();
    finger.release(0, 5);
    handle().click();
    expect(span()).toBe(fullSpan());
  });

  test('a press that starts on a tab drags the sheet and does not choose the tab', async () => {
    const { recorded } = await mount();
    await rested();
    const functions = tab('Functions').element() as HTMLElement;
    const finger = grip(functions);
    finger.move(60, 10);
    expect(dragging()).toBe('true');
    finger.release(60, 400);
    functions.click();
    expect(recorded.calls).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    functions.click();
    expect(recorded.calls).toEqual(['mode:functions']);
  });

  test('a press in the panel, a secondary pointer and a second finger do not drag', async () => {
    await mount();
    await userEvent.click(handle());
    await rested();
    const rest = span();
    // In the panel, which scrolls instead.
    let finger = grip(document.querySelector('[data-row]')!);
    finger.move(100, 10);
    expect(dragging()).toBe('false');
    finger.release(100, 20);
    // A mouse's secondary button or a pen's barrel is not isPrimary: only the first contact drags.
    pointer('pointerdown', handle(), { id: 5, primary: false, y: box(handle()).top + 4 });
    pointer('pointermove', window, { id: 5, y: 100, at: 10 });
    expect(dragging()).toBe('false');
    // A second finger mid-drag would make the sheet jump to it.
    finger = grip();
    finger.move(60, 10);
    const dragged = span();
    expect(dragged).toBe(rest + 60);
    pointer('pointerdown', handle(), { id: 2, y: box(handle()).top + 4, at: 20 });
    pointer('pointermove', window, { id: 2, y: 100, at: 30 });
    expect(span()).toBe(dragged);
    finger.cancel(60, 40);
    expect(span()).toBe(rest);
  });

  test('a cancelled pointer settles on the prior rest; one that is not the finger changes nothing', async () => {
    const { recorded } = await mount();
    await userEvent.click(handle());
    await rested();
    const rest = span();
    const finger = grip();
    finger.move(100, 10);
    finger.cancel(100, 20, 2);
    expect(dragging()).toBe('true');
    expect(span()).toBe(rest + 100);
    finger.cancel(100, 30);
    expect(dragging()).toBe('false');
    expect(span()).toBe(rest);
    expect(sheet().dataset.detent).toBe('half');
    expect(lastInsets(recorded)).toMatchObject({ settle: true });
    // The press is over: a fresh drag starts.
    grip().move(100, 10);
    expect(dragging()).toBe('true');
  });

  test('losing the window cancels a drag, and a press that never became one', async () => {
    await mount();
    await userEvent.click(handle());
    await rested();
    const rest = span();
    grip().move(100, 10);
    window.dispatchEvent(new Event('blur'));
    expect(dragging()).toBe('false');
    expect(span()).toBe(rest);
    // A press before the threshold, then the window goes: the next press is the one that counts.
    grip();
    window.dispatchEvent(new Event('blur'));
    grip().move(100, 10);
    expect(dragging()).toBe('true');
  });

  test('a resize or a rotation cancels a drag, and the next one drags along the new axis', async () => {
    await mount();
    await rested();
    grip().move(100, 10);
    expect(dragging()).toBe('true');
    await resize(390, 800);
    await vi.waitFor(() => expect(dragging()).toBe('false'));
    await rested();
    const first = grip();
    first.move(60, 10);
    expect(dragging()).toBe('true');
    await resize(...SIDEWAYS);
    await vi.waitFor(() => expect(sheet().style.width).not.toBe(''));
    expect(dragging()).toBe('false');
    await rested();
    const peek = span();
    const side = grip();
    side.move(10, 10);
    expect(dragging()).toBe('true');
    expect(span()).toBe(peek + 10);
    side.release(10, 400);
    expect(sheet().dataset.detent).toBe('peek');
    expect(span()).toBe(peek);
  });

  test('a side sheet grows with a rightward drag to its own half and full rests', async () => {
    const { stage } = await mount(SIDEWAYS);
    await rested();
    expect(sideways()).toBe(true);
    const peek = span();
    let finger = grip();
    finger.move(halfSpan() - peek, 50);
    finger.release(halfSpan() - peek, 400);
    expect(span()).toBe(halfSpan());
    await rested();
    finger = grip();
    finger.move(fullSpan() - halfSpan(), 50);
    finger.release(fullSpan() - halfSpan(), 400);
    expect(span()).toBe(fullSpan());
    expect(stage.sheetFull).toBe(true);
  });
});

const SELECTION = {
  kind: 'region',
  label: 'Insula',
  side: 'L',
  sideWord: 'left',
  clearable: true,
} as const;

describe('the selection in the grip', () => {
  test('it is named at peek, the side said as a word, with its clear beside it', async () => {
    await mount(PHONE, { selection: SELECTION });
    await expect.element(page.getByRole('button', { name: 'Insula L, left' })).toBeVisible();
    expect(strip().textContent).toContain('Insula');
    expect(strip().textContent).toContain('L');
    await expect.element(page.getByRole('button', { name: 'Clear selection' })).toBeVisible();
  });

  test('at 390 px the name contains the visible text, which it starts with (WCAG 2.5.3)', async () => {
    await mount(PHONE, { selection: SELECTION });
    const visible = strip().innerText.replace(/\s+/g, ' ').trim();
    expect(visible).toBe('Insula L');
    expect(strip().getAttribute('aria-label')!.startsWith(visible)).toBe(true);
    const { violations } = await axe.run(strip(), { runOnly: ['label-content-name-mismatch'] });
    expect(violations).toEqual([]);
  });

  test('the peek follows the name as it arrives and goes', async () => {
    const { world } = await mount();
    await rested();
    const bare = span();
    world.selection = SELECTION;
    await vi.waitFor(() => expect(span()).toBeGreaterThan(bare));
    await rested();
    expect(innerHeight - box(tablist()).bottom).toBeLessThan(3);
    world.selection = {};
    await vi.waitFor(() => expect(span()).toBe(bare));
  });

  test('Enter on the strip raises peek to half at once, opens the detail and moves focus to Back, silently', async () => {
    await reduceMotion('');
    const { recorded } = await mount(PHONE, { selection: SELECTION });
    strip().focus();
    await userEvent.keyboard('{Enter}');
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe('');
    expect(recorded.calls).toContain('selection');
    await vi.waitFor(() => expect(focused()).toBe(document.querySelector('.detail-back')));
    expect(sheet().dataset.view).toBe('detail');
    expect(announced()).toBe('');
    // The detail owns its title and clear button beside the headline; the grip keeps the statement alone.
    expect(strip().checkVisibility()).toBe(false);
    expect(clearButton().checkVisibility()).toBe(false);
    const statement = box(document.querySelector('.sheet-disclaimer')!);
    expect(box(document.querySelector('.sheet-grip-row')!).bottom).toBeGreaterThanOrEqual(
      statement.bottom,
    );
  });

  test('sideways an open detail also names itself, and the statement takes the row of the name', async () => {
    await mount(SIDEWAYS, { selection: SELECTION });
    await rested();
    expect(strip().checkVisibility()).toBe(true);
    strip().click();
    await vi.waitFor(() => expect(sheet().dataset.view).toBe('detail'));
    await rested();
    expect(strip().checkVisibility()).toBe(false);
    expect(clearButton().checkVisibility()).toBe(false);
    const statement = box(document.querySelector('.sheet-disclaimer')!);
    expect(statement.top).toBe(box(sheet()).top);
  });

  test('a pointer activation leaves focus on the handle alone, and a raised sheet is not lowered', async () => {
    const { recorded } = await mount(PHONE, { selection: SELECTION });
    handle().focus();
    strip().click();
    expect(span()).toBe(halfSpan());
    await vi.waitFor(() => expect(sheet().dataset.view).toBe('detail'));
    expect(focused()).toBe(handle());
    await userEvent.click(handle());
    expect(span()).toBe(fullSpan());
    recorded.calls.length = 0;
    document.querySelector<HTMLElement>('.detail-back')!.click();
    await vi.waitFor(() => expect(sheet().dataset.view).toBe('list'));
    // The list has no selection strip now that the region is chosen elsewhere; the sheet stays at full.
    expect(span()).toBe(fullSpan());
  });

  test('the clear clears, and focus goes to the tab in front', async () => {
    const { recorded } = await mount(PHONE, { selection: SELECTION });
    await userEvent.click(clearButton());
    expect(recorded.calls).toEqual(['clear']);
    await vi.waitFor(() => expect(focused()).toBe(tab('Anatomy').element()));
    expect(strip()).toBeNull();
  });

  test('French names the strip and its clear, and says the sheet in French', async () => {
    await mount(PHONE, { lang: 'fr', selection: SELECTION });
    await expect.element(page.getByRole('button', { name: 'Insula L, left' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Effacer la sélection' })).toBeVisible();
  });
});

describe('the search at rest', () => {
  const SEARCH = 'Search regions';
  const searchAtRest = () => document.querySelector('.sheet-search') as HTMLButtonElement;
  const statement = () => document.querySelector('.sheet-disclaimer') as HTMLElement;

  test('upright at peek it is a field-like button under the handle line, the statement its caption', async () => {
    await mount(PHONE, {}, 3, {}, SEARCH);
    await rested();
    await expect.element(page.getByRole('button', { name: SEARCH, exact: true })).toBeVisible();
    const field = box(searchAtRest());
    expect(field.height).toBeGreaterThanOrEqual(44);
    expect(field.top).toBeGreaterThanOrEqual(box(handle()).bottom - 0.5);
    expect(box(statement()).top).toBeGreaterThanOrEqual(field.bottom - 0.5);
    // The peek grows to hold it, so the tabs are still whole.
    expect(innerHeight - box(tablist()).bottom).toBeLessThan(3);
  });

  test('with a selection the name keeps its line above it, the clear beside the name', async () => {
    await mount(PHONE, { selection: SELECTION }, 3, {}, SEARCH);
    await rested();
    const field = box(searchAtRest());
    expect(box(strip()).bottom).toBeLessThanOrEqual(field.top + 0.5);
    expect(box(clearButton()).bottom).toBeLessThanOrEqual(field.top + 0.5);
    expect(box(statement()).top).toBeGreaterThanOrEqual(field.bottom - 0.5);
  });

  test('a tap raises the sheet full, says so, and the list’s field takes focus; raised, it is gone', async () => {
    const { recorded, stage } = await mount(PHONE, {}, 3, {}, SEARCH);
    await userEvent.click(searchAtRest());
    expect(sheet().dataset.detent).toBe('full');
    expect(stage.sheetFull).toBe(true);
    expect(announced()).toBe('Panel fully open');
    expect(recorded.calls).toContain('search');
    expect(focused()).toBe(page.getByRole('textbox', { name: SEARCH }).element());
    expect(getComputedStyle(searchAtRest()).display).toBe('none');
  });

  test('a detail opened from it brings the sheet to half; a tab or a list leaves the sheet full', async () => {
    const holder: { sheet?: Sheet } = {};
    await mount(PHONE, {}, 3, holder, SEARCH);
    await userEvent.click(searchAtRest());
    await userEvent.click(tab('Functions'));
    holder.sheet!.raise();
    expect(span()).toBe(fullSpan());
    holder.sheet!.showDetail();
    expect(span()).toBe(halfSpan());
    expect(announced()).toBe('Panel fully open');
  });

  test('a sheet dragged to full after a search stays full when a detail opens', async () => {
    const holder: { sheet?: Sheet } = {};
    await mount(PHONE, {}, 3, holder, SEARCH);
    await userEvent.click(searchAtRest());
    const finger = grip();
    finger.move(-20, 200);
    finger.release(-20, 1000);
    expect(span()).toBe(fullSpan());
    holder.sheet!.showDetail();
    expect(span()).toBe(fullSpan());
  });

  test('at high zoom sideways a detail keeps the reading width the search opened', async () => {
    const holder: { sheet?: Sheet } = {};
    await mount([320, 256], {}, 3, holder, SEARCH);
    await rested();
    holder.sheet!.expandForSearch();
    holder.sheet!.showDetail();
    expect(sheet().dataset.detent).toBe('full');
  });

  test('a sideways sheet, which shows its panels at rest, does not offer it; nor does a tab without a search', async () => {
    await mount(SIDEWAYS, {}, 3, {}, SEARCH);
    expect(getComputedStyle(searchAtRest()).display).toBe('none');
    cleanup();
    await mount(PHONE);
    expect(searchAtRest()).toBeNull();
  });

  test('axe finds nothing with it at rest', async () => {
    await mount(PHONE, { selection: SELECTION }, 3, {}, SEARCH);
    await expectAxeCleanOnce('light', 390);
    // expectAxeCleanOnce leaves the window at 1280 px.
    requested = null;
  });
});

describe('the tabs and the panels in the sheet', () => {
  test('at high zoom choosing a tab opens the reading width, moving focus leaves the rail alone', async () => {
    const { recorded } = await mount([320, 256]);
    await rested();
    tab('Anatomy').element().focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(tab('Functions')).toHaveFocus();
    expect(span()).toBe(116);
    await userEvent.keyboard('{Enter}');
    expect(span()).toBe(276);
    expect(recorded.detents).toEqual(['full']);
    await expect.element(tab('Functions')).toHaveFocus();
    handle().focus();
    await userEvent.keyboard('{Enter}{Enter}');
    expect(span()).toBe(160);
    await userEvent.click(tab('Functions'));
    expect(span()).toBe(276);
  });

  test('choosing a tab on a regular landscape phone preserves the model width', async () => {
    await mount([568, 320]);
    await rested();
    const peek = span();
    await userEvent.click(tab('Functions'));
    expect(span()).toBe(peek);
    expect(sheet().dataset.detent).toBe('peek');
  });

  test('choosing a tab raises a resting sheet, silently, and never lowers a raised one', async () => {
    const { recorded } = await mount();
    await userEvent.click(tab('Functions'));
    expect(span()).toBe(halfSpan());
    expect(recorded.calls).toEqual(['mode:functions']);
    expect(announced()).toBe('');
    await userEvent.click(handle());
    await userEvent.click(tab('Deficits'));
    expect(span()).toBe(fullSpan());
  });

  test('lowering gives the stage its room back: a raised sheet comes to peek, a resting one stays', async () => {
    const holder: { sheet?: Sheet } = {};
    const { recorded } = await mount(PHONE, {}, 3, holder);
    holder.sheet!.lower();
    expect(recorded.detents).toEqual([]);
    await userEvent.click(tab('Functions'));
    expect(span()).toBe(halfSpan());
    holder.sheet!.lower();
    await vi.waitFor(() => expect(sheet().dataset.detent).toBe('peek'));
    expect(recorded.detents).toEqual(['half', 'peek']);
  });

  test('even the tab already chosen raises a resting sheet', async () => {
    await mount();
    await userEvent.click(tab('Anatomy'));
    expect(span()).toBe(halfSpan());
  });

  test('Tab walks the handle, the name, its clear, the tabs as one stop, then the panel only when it is shown', async () => {
    await mount(PHONE, { selection: SELECTION });
    handle().focus();
    await userEvent.tab();
    expect(focused()).toBe(strip());
    await userEvent.tab();
    expect(focused()).toBe(clearButton());
    await userEvent.tab();
    expect(focused()).toBe(tab('Anatomy').element());
    // At peek the panel is hidden, so nothing in it can take focus.
    await userEvent.tab();
    expect(el('navigator').contains(focused())).toBe(false);
    handle().focus();
    await userEvent.keyboard('{Enter}');
    tab('Anatomy').element().focus();
    await userEvent.tab();
    expect(focused()).toBe(page.getByRole('textbox', { name: 'Search regions' }).element());
  });

  test('settling on peek with focus in a panel moves focus to the handle instead of losing it', async () => {
    await mount();
    await userEvent.click(handle());
    await rested();
    const row = document.querySelector<HTMLElement>('[data-row]')!;
    row.focus();
    const finger = grip();
    finger.move(-30, 10);
    finger.release(-30, 20);
    expect(sheet().dataset.detent).toBe('peek');
    expect(focused()).toBe(handle());
  });

  test('settling on peek leaves focus on a tab, which stays on screen', async () => {
    await mount();
    await userEvent.click(handle());
    const anatomy = tab('Anatomy').element() as HTMLElement;
    anatomy.focus();
    await userEvent.click(handle());
    await userEvent.click(handle());
    anatomy.focus();
    expect(sheet().dataset.detent).toBe('peek');
    expect(focused()).toBe(anatomy);
  });
});

describe('entering and leaving the shell', () => {
  test('with focus in a panel, a resting sheet is lifted to half at once, so the control stays, silently', async () => {
    await reduceMotion('');
    const { recorded } = await mount(DESKTOP);
    const row = document.querySelector<HTMLElement>('[data-row]')!;
    row.focus();
    await resize(...PHONE);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBe('half'));
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe('');
    expect(focused()).toBe(row);
    expect(getComputedStyle(row).visibility).toBe('visible');
    expect(recorded.detents).toEqual([]);
    expect(announced()).toBe('');
  });

  test('with focus elsewhere it rests at peek', async () => {
    await mount(DESKTOP);
    tab('Anatomy').element().focus();
    await resize(...PHONE);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBe('peek'));
  });

  test('a resize on the phone re-measures the rest and says nothing', async () => {
    const { recorded } = await mount();
    await userEvent.click(handle());
    const spoken = announced();
    await resize(390, 700);
    await vi.waitFor(() => expect(span()).toBe(halfSpan()));
    expect(lastInsets(recorded).insets.bottom).toBe(halfSpan());
    expect(announced()).toBe(spoken);
  });

  test('FIG-6 a stage that changes height without a window resize re-measures the rest and reports it', async () => {
    const { recorded } = await mount();
    await userEvent.click(handle());
    await rested();
    const before = span();
    const style = document.head.appendChild(document.createElement('style'));
    style.dataset.test = '';
    style.textContent = '#viewport { height: 400px; }';
    await vi.waitFor(() => expect(span()).toBe(200));
    expect(before).not.toBe(200);
    expect(lastInsets(recorded).insets.bottom).toBe(200);
  });

  test('leaving the shell from a full sheet lets the stage have its dock back', async () => {
    const { stage } = await mount();
    await userEvent.click(handle());
    await userEvent.click(handle());
    expect(stage.sheetFull).toBe(true);
    await resize(...DESKTOP);
    await vi.waitFor(() => expect(stage.sheetFull).toBe(false));
  });
});

describe('text size', () => {
  test('peek follows the text: 200 % text and loosened spacing grow it so the tabs are never cut off', async () => {
    await mount();
    await rested();
    const before = span();
    document.documentElement.style.fontSize = '200%';
    const spacing = document.head.appendChild(document.createElement('style'));
    spacing.dataset.test = '';
    // WCAG 1.4.12 Text Spacing: line height 1.5, letter 0.12, word 0.16, paragraph 2 times the size.
    spacing.textContent =
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }' +
      'p { margin-bottom: 2em !important }';
    await vi.waitFor(() => expect(span()).toBeGreaterThan(before));
    await rested();
    expect(box(tablist()).bottom).toBeLessThanOrEqual(innerHeight);
    expect(innerHeight - box(tablist()).bottom).toBeLessThan(3);
    // Nothing of the grip hides under the tabs.
    expect(box(document.querySelector('.sheet-grip-row')!).bottom).toBeLessThanOrEqual(
      box(tablist()).top + 1,
    );
  });
});

describe('the spring', () => {
  const stub = (name: string) => el('viewport').querySelector<HTMLElement>(`.${name}`)!;
  // The spring runs on a clock the test turns one 60 Hz frame at a time, so a loaded runner skips none.
  const frame = async () => {
    vi.advanceTimersToNextFrame();
    return performance.now();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    return reduceMotion('');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('released, the sheet springs on at the speed of the finger, tells the stage once, and never passes its rest', async () => {
    const { recorded } = await mount();
    await rested();
    const peek = span();
    const finger = grip();
    // 0.5 px/ms coasts to half.
    finger.move(30, 60);
    const reports = recorded.insets.length;
    const began = performance.now();
    finger.release(30, 70);
    const distance = halfSpan() - (peek + 30);
    const start = noOvershoot((0.5 * 1000) / distance, SHEET_RESPONSE);
    expect(start).toBeGreaterThan(0);
    expect(recorded.insets.length).toBe(reports + 1);
    expect(lastInsets(recorded)).toEqual({
      insets: { top: 0, right: 0, bottom: halfSpan(), left: 0 },
      settle: true,
      velocity: start,
    });
    const spans = [];
    for (let at = await frame(); lag() !== ''; at = await frame()) {
      // Where a spring that left at the finger's speed is now; one that started from rest is 5 px behind it.
      const expected =
        peek +
        30 +
        distance * springAt((performance.now() - began) / 1000, SHEET_RESPONSE, start).value;
      expect(Math.abs(span() - expected), `at ${Math.round(at)}`).toBeLessThanOrEqual(2);
      spans.push(span());
    }
    expect(spans.length).toBeGreaterThan(5);
    for (const [index, value] of spans.entries()) {
      expect(value).toBeGreaterThanOrEqual(index ? spans[index - 1]! : peek + 30);
      expect(value).toBeLessThanOrEqual(halfSpan());
    }
    expect(span()).toBe(halfSpan());
    // Each frame moved the sheet; none told the stage again.
    expect(recorded.insets.length).toBe(reports + 1);
  });

  test('a throw faster than the spring is capped so it never overshoots', async () => {
    const { recorded } = await mount();
    await rested();
    // Nearly to half in 10 ms: full is 290 px away, and 28 px/ms would cover it 97 times a second.
    const travel = halfSpan() - span() - 20;
    const finger = grip();
    finger.move(travel, 10);
    finger.release(travel, 20);
    expect(sheet().dataset.detent).toBe('full');
    expect(lastInsets(recorded).velocity).toBe(angularFrequency(SHEET_RESPONSE));
    let highest = 0;
    while (lag() !== '') {
      await frame();
      highest = Math.max(highest, span());
    }
    expect(highest).toBe(fullSpan());
  });

  test('a press mid-spring catches the sheet where it is drawn, and a drag goes on from there', async () => {
    const { recorded } = await mount();
    await rested();
    const peek = span();
    pointerClick(handle());
    for (let i = 0; i < 4; i++) await frame();
    const caught = span();
    expect(caught).toBeGreaterThan(peek);
    expect(caught).toBeLessThan(halfSpan());
    const finger = grip();
    expect(lag()).toBe('');
    expect(lastInsets(recorded)).toEqual({
      insets: { top: 0, right: 0, bottom: caught, left: 0 },
      settle: false,
    });
    for (let i = 0; i < 3; i++) await frame();
    expect(span()).toBe(caught);
    finger.move(20, 10);
    expect(span()).toBe(caught + 20);
    finger.release(20, 400);
    expect(sheet().dataset.detent).toBe('peek');
    await rested();
    expect(span()).toBe(peek);
  });

  test('a tap that catches the sheet still steps the handle, and a press that never drags lets it go on', async () => {
    await mount();
    await rested();
    const peek = span();
    pointerClick(handle());
    for (let i = 0; i < 4; i++) await frame();
    let finger = grip();
    finger.release(0, 5);
    pointerClick(handle());
    expect(sheet().dataset.detent).toBe('full');
    await rested();
    expect(span()).toBe(fullSpan());
    // Caught on its way down by a press on a tab that never drags: it goes on to peek.
    pointerClick(handle());
    for (let i = 0; i < 4; i++) await frame();
    expect(span()).toBeGreaterThan(peek);
    finger = grip(tab('Functions').element());
    finger.release(0, 5);
    await rested();
    expect(span()).toBe(peek);
  });

  test('the dock and the markings on the edge of the sheet ride the spring frame by frame', async () => {
    await mount();
    await rested();
    pointerClick(handle());
    let seen = 0;
    while (lag() !== '') {
      const behind = `${span() - halfSpan()}px`;
      expect(getComputedStyle(stub('stage-dock')).marginBottom).toBe(behind);
      expect(getComputedStyle(stub('orientation')).marginBottom).toBe(behind);
      seen += 1;
      await frame();
    }
    expect(seen).toBeGreaterThan(3);
    expect(getComputedStyle(stub('stage-dock')).marginBottom).toBe('0px');
    // Sideways the sheet grows across, and so does what follows it, the scale bar included.
    await resize(...SIDEWAYS);
    await vi.waitFor(() => expect(sheet().style.width).not.toBe(''));
    pointerClick(handle());
    expect(sheet().dataset.detent).toBe('full');
    const behind = `${span() - fullSpan()}px`;
    expect(behind).not.toBe('0px');
    for (const name of ['stage-dock', 'orientation', 'scale-bar']) {
      expect(getComputedStyle(stub(name)).marginLeft, name).toBe(behind);
      expect(getComputedStyle(stub(name)).marginBottom, name).toBe('0px');
    }
  });

  test('reduced motion puts the sheet on its rest at once', async () => {
    await reduceMotion('reduce');
    await mount();
    pointerClick(handle());
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe('');
  });

  test('a dragged sheet follows the finger with no spring', async () => {
    const { recorded } = await mount();
    await rested();
    const peek = span();
    grip().move(100, 10);
    expect(span()).toBe(peek + 100);
    expect(lag()).toBe('');
    expect(lastInsets(recorded)).toMatchObject({ settle: false });
  });
});

describe('targets and contrast', () => {
  test.each([[PHONE], [SIDEWAYS]] as const)(
    'every control is at least 44 px at %j',
    async (size) => {
      await mount([...size], { selection: SELECTION });
      await rested();
      const controls: [string, Element][] = [
        ['handle', handle()],
        ['name', strip()],
        ['clear', clearButton()],
        ...[...tablist().children].map((tabElement): [string, Element] => [
          tabElement.id,
          tabElement,
        ]),
      ];
      for (const [name, control] of controls) {
        const rect = box(control);
        expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(44);
        expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(44);
      }
    },
  );

  test('the handle bar holds 3:1 against the sheet, and under forced colours it is the system ButtonText', async () => {
    await mount();
    const bar = document.querySelector('.sheet-handle-bar')!;
    expect(
      contrast(getComputedStyle(bar).backgroundColor, getComputedStyle(sheet()).backgroundColor),
    ).toBeGreaterThanOrEqual(3);
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      const probe = document.body.appendChild(document.createElement('span'));
      probe.style.color = 'ButtonText';
      const buttonText = getComputedStyle(probe).color;
      probe.remove();
      expect(getComputedStyle(bar).backgroundColor).toBe(buttonText);
      expect(
        contrast(getComputedStyle(bar).backgroundColor, getComputedStyle(sheet()).backgroundColor),
      ).toBeGreaterThanOrEqual(3);
    });
  });

  test('the handle has its own touch target above search and the selected region', async () => {
    const { recorded } = await mount(PHONE, { selection: SELECTION }, 3, {}, 'Search regions');
    await rested();
    for (const next of ['half', 'full', 'peek']) {
      const rect = box(handle());
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.bottom).toBeLessThanOrEqual(box(strip()).top);
      const centre = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      expect(centre?.closest('button')).toBe(handle());
      await userEvent.click(handle());
      await rested();
      expect(sheet().dataset.detent).toBe(next);
    }
    expect(recorded.calls).toEqual([]);
  });

  test('axe finds nothing in either theme, on a phone and a desktop, with a selection and the sheet raised', async () => {
    await mount(PHONE, { selection: SELECTION });
    handle().click();
    await expectAxeClean();
    // expectAxeClean leaves the window at 1280 px.
    requested = null;
  });

  test('axe finds nothing in French', async () => {
    await mount(PHONE, { lang: 'fr', selection: SELECTION });
    await expectAxeCleanOnce('light', 390);
    // expectAxeCleanOnce leaves the window at 1280 px.
    requested = null;
  });
});

describe('legacy cases ported, and the notice', () => {
  test('returning to the phone shell keeps the detent it left with', async () => {
    await mount();
    await userEvent.click(handle());
    await userEvent.click(handle());
    await resize(...DESKTOP);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBeUndefined());
    await resize(...PHONE);
    await vi.waitFor(() => expect(sheet().dataset.detent).toBe('full'));
    await rested();
    expect(span()).toBe(fullSpan());
  });

  test('a keyboard activation of a tab raises a resting sheet without a glide', async () => {
    await reduceMotion('');
    await mount();
    tab('Functions').element().focus();
    await userEvent.keyboard('{Enter}');
    expect(sheet().dataset.detent).toBe('half');
    expect(span()).toBe(halfSpan());
    expect(lag()).toBe('');
  });

  test('a notice in the grip grows the peek, is on screen, drags the sheet, and shrinks it again', async () => {
    const { world } = await mount();
    await rested();
    const bare = span();
    world.notice = { kind: 'info', text: 'The view was restored' };
    await vi.waitFor(() => expect(span()).toBeGreaterThan(bare));
    await rested();
    const notice = document.querySelector('.notice') as HTMLElement;
    expect(box(notice).bottom).toBeLessThanOrEqual(innerHeight);
    expect(innerHeight - box(notice).bottom).toBeLessThan(3);
    const finger = grip(notice);
    finger.move(30, 10);
    expect(dragging()).toBe('true');
    finger.cancel(30, 20);
    await userEvent.click(page.getByRole('button', { name: 'Dismiss' }));
    await vi.waitFor(() => expect(span()).toBe(bare));
  });

  test('a tall notice scrolls within the open sheet and leaves room for the panel', async () => {
    const { world } = await mount();
    handle().focus();
    await userEvent.keyboard('{Enter}');
    await rested();
    world.notice = { kind: 'info', text: 'The display settings were restored. '.repeat(30) };
    const notice = page.getByRole('button', { name: 'Dismiss' });
    await expect.element(notice).toBeVisible();
    const message = notice.element().closest<HTMLElement>('.notice')!;
    expect(message.scrollHeight).toBeGreaterThan(message.clientHeight);
    expect(el('navigator').clientHeight).toBeGreaterThan(44);
    const finger = grip(message);
    finger.move(24, 30);
    expect(dragging()).toBe('false');
    finger.release(24, 60);
    (notice.element() as HTMLButtonElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => message.scrollTop).toBeGreaterThan(0);
  });

  test('a short landscape rail scrolls a wrapped selection above the focused list row', async () => {
    document.documentElement.style.fontSize = '200%';
    await mount([690, 320], {
      selection: {
        ...SELECTION,
        label: 'A long region name that wraps over two lines in the grip',
      },
      notice: { kind: 'info', text: 'The view was restored' },
    });
    await rested();
    expect(box(strip()).bottom).toBeLessThanOrEqual(
      box(document.querySelector('.sheet-disclaimer')!).top,
    );
    const row = el('navigator').querySelector<HTMLButtonElement>('[data-row]')!;
    row.focus();
    expect(sheet().scrollTop).toBeGreaterThan(0);
    expect(box(row).top).toBeGreaterThanOrEqual(box(sheet()).top);
    expect(box(row).bottom).toBeLessThanOrEqual(box(sheet()).bottom);
  });

  test('only the primary button presses the grip', async () => {
    await mount();
    await rested();
    const rect = box(handle());
    pointer('pointerdown', handle(), { x: rect.left + 30, y: rect.top + 4, button: 1 });
    pointer('pointermove', window, { x: rect.left + 30, y: rect.top - 100, at: 10 });
    expect(dragging()).toBe('false');
  });

  test('a drag that springs back to its rest announces nothing', async () => {
    await mount();
    await rested();
    const finger = grip();
    finger.move(30, 400);
    finger.release(30, 800);
    expect(sheet().dataset.detent).toBe('peek');
    expect(announced()).toBe('');
  });
});

describe('one row of navigation over an open detail', () => {
  const back = () => document.querySelector<HTMLElement>('.detail-back')!;
  const statement = () => document.querySelector<HTMLElement>('.sheet-disclaimer')!;
  const bar = () => document.querySelector<HTMLElement>('.sheet-handle-bar')!;
  const openDetail = async () => {
    strip().click();
    await vi.waitFor(() => expect(sheet().dataset.view).toBe('detail'));
    await rested();
  };

  test('upright the back row takes the tabs’ place; Back, or the sheet at rest, returns them', async () => {
    await mount(PHONE, { selection: SELECTION });
    await openDetail();
    expect(tablist().checkVisibility()).toBe(false);
    expect(box(back()).top).toBe(box(document.querySelector('.sheet-grip-row')!).bottom);
    await userEvent.click(handle());
    expect(sheet().dataset.detent).toBe('full');
    expect(tablist().checkVisibility()).toBe(false);
    await userEvent.click(handle());
    expect(sheet().dataset.detent).toBe('peek');
    expect(tablist().checkVisibility()).toBe(true);
    expect(innerHeight - box(tablist()).bottom).toBeLessThan(3);
    await userEvent.click(handle());
    await userEvent.click(back());
    expect(sheet().dataset.view).toBe('list');
    expect(tablist().checkVisibility()).toBe(true);
  });

  test('the handle keeps its line: the statement shares it, and the back button’s target starts under it', async () => {
    await mount(PHONE, { selection: SELECTION });
    await openDetail();
    expect(box(statement()).right).toBeLessThan(box(bar()).left);
    expect(box(statement()).top).toBeLessThan(box(bar()).bottom);
    expect(box(handle()).height).toBeGreaterThanOrEqual(24);
    const row = box(back());
    expect(row.height).toBeGreaterThanOrEqual(44);
    for (const y of [row.top + 1, row.top + row.height / 2])
      expect(document.elementFromPoint(row.left + 20, y)?.closest('button')).toBe(back());
  });

  test('a statement too long for the handle’s line takes the next one whole', async () => {
    await mount([320, 640], { lang: 'fr', selection: SELECTION });
    await openDetail();
    expect(box(statement()).top).toBeGreaterThanOrEqual(box(bar()).bottom);
    expect(box(statement()).right).toBeLessThanOrEqual(innerWidth);
    expect(box(back()).top).toBeGreaterThanOrEqual(box(statement()).bottom);
  });

  test('focus on a tab that gives way goes to Back; a tab the keyboard is on stays', async () => {
    await mount(PHONE, { selection: SELECTION });
    await userEvent.click(tab('Anatomy'));
    await openDetail();
    await vi.waitFor(() => expect(focused()).toBe(back()));
    // At rest the tabs are back; the keyboard reaches the one in front and the sheet rises under it.
    await userEvent.click(handle());
    await userEvent.click(handle());
    expect(sheet().dataset.detent).toBe('peek');
    const anatomy = tab('Anatomy').element() as HTMLElement;
    for (let i = 0; i < 6 && focused() !== anatomy; i += 1) await userEvent.keyboard('{Tab}');
    expect(anatomy.matches(':focus-visible')).toBe(true);
    handle().click();
    await rested();
    expect(sheet().dataset).toMatchObject({ detent: 'half', view: 'detail' });
    expect(anatomy.checkVisibility()).toBe(true);
    expect(focused()).toBe(anatomy);
  });

  test('a notice dismissed there leaves focus on Back', async () => {
    await mount(PHONE, {
      selection: SELECTION,
      notice: { kind: 'info', text: 'Out of sight from this view.' },
    });
    await openDetail();
    await userEvent.click(document.querySelector('.notice-dismiss')!);
    await vi.waitFor(() => expect(focused()).toBe(back()));
  });

  test('held sideways the tabs stay over the back row', async () => {
    await mount(SIDEWAYS, { selection: SELECTION });
    await openDetail();
    expect(tablist().checkVisibility()).toBe(true);
    expect(box(back()).top).toBeGreaterThanOrEqual(box(tablist()).bottom);
  });
});

describe('the tab row matches the legacy sheet tabs', () => {
  test('ground, label column, underline and whole labels, measured at 390 px', async () => {
    await mount();
    await rested();
    const tabs = [...tablist().children] as HTMLElement[];
    expect(getComputedStyle(tablist()).backgroundColor).toBe(
      getComputedStyle(sheet()).backgroundColor,
    );
    // The first label stands at the panel inset, under the words above it, as the last ends at 16 px from the edge.
    expect(box(tabs[0]!).left + 4).toBe(16);
    expect(box(tabs.at(-1)!).right).toBe(innerWidth - 12);
    const selected = tabs.find((t) => t.getAttribute('aria-selected') === 'true')!;
    const underline = getComputedStyle(selected, '::before');
    expect([underline.left, underline.right]).toEqual(['0px', '0px']);
    // Labels stay whole: at enlarged text sizes the strip scrolls rather than wrapping them.
    expect(getComputedStyle(selected).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(tablist()).overflowX).toBe('auto');
  });

  test('held sideways the one row of tabs is 352 px from the label column, and a label never wraps', async () => {
    await mount(SIDEWAYS);
    await rested();
    const first = tablist().children[0]!;
    expect(box(first).left + parseFloat(getComputedStyle(first).paddingLeft)).toBe(16);
    // The row is as wide as its labels, which each platform's text shaping measures a little
    // differently (369 px on Linux): the sheet hugs the row it has, to the next whole pixel.
    const row =
      box(tablist().lastElementChild!).right +
      parseFloat(getComputedStyle(tablist()).paddingRight) -
      box(sheet()).left +
      parseFloat(getComputedStyle(sheet()).borderRightWidth);
    expect(span()).toBe(Math.ceil(row));
    expect(Math.abs(span() - 352)).toBeLessThanOrEqual(1);
    expect(getComputedStyle(tablist().children[0]!).whiteSpace).toBe('nowrap');
    // Raised, the row's rule runs to the sheet's edge with the labels still packed at the start.
    handle().click();
    await rested();
    expect(box(tablist()).right).toBe(
      box(sheet()).right - parseFloat(getComputedStyle(sheet()).borderRightWidth),
    );
    expect(box(first).left + parseFloat(getComputedStyle(first).paddingLeft)).toBe(16);
  });
});

describe('WCAG 2.4.11 Focus Not Obscured, inside the sheet', () => {
  /** Every Tab stop from the handle until focus leaves the sheet. */
  async function stops() {
    // Each box is read as focus arrives: the list scrolls under the next stop.
    const seen = (element: HTMLElement) => ({ element, rect: box(element) });
    handle().focus();
    const found = [seen(handle())];
    for (let step = 0; step < 50; step += 1) {
      await userEvent.tab();
      const active = focused() as HTMLElement;
      if (!sheet().contains(active)) break;
      found.push(seen(active));
    }
    return found;
  }

  test.each(['half', 'full'])(
    'at %s every stop is fully on screen and below the grip',
    async (rest) => {
      await mount(PHONE, { selection: SELECTION, notice: { kind: 'info', text: 'A notice' } }, 30);
      handle().click();
      if (rest === 'full') handle().click();
      await rested();
      const grip = [
        document.querySelector('.sheet-grip-row')!,
        tablist(),
        document.querySelector('.notice')!,
      ];
      const floor = Math.max(...grip.map((part) => box(part).bottom));
      const inPanel = (await stops()).filter(({ element }) => el('navigator').contains(element));
      // The search field and every row: the list scrolled, so most began out of view.
      expect(inPanel.length).toBeGreaterThanOrEqual(31);
      for (const { element, rect } of inPanel) {
        const name = element.textContent || element.tagName;
        expect(rect.top, name).toBeGreaterThanOrEqual(floor - 0.5);
        expect(rect.bottom, name).toBeLessThanOrEqual(innerHeight + 0.5);
      }
    },
  );

  test('at peek every stop is in the grip', async () => {
    await mount(PHONE, { selection: SELECTION }, 30);
    await rested();
    const found = await stops();
    expect(found.length).toBeGreaterThanOrEqual(4);
    for (const { element, rect } of found) {
      expect(el('navigator').contains(element)).toBe(false);
      expect(rect.bottom).toBeLessThanOrEqual(innerHeight);
      expect(rect.top).toBeGreaterThanOrEqual(box(sheet()).top);
    }
  });
});

describe('the notice in the grip, once shown', () => {
  test('a notice that grows taller grows the peek with it', async () => {
    const { world } = await mount(PHONE, { notice: { kind: 'info', text: 'Short' } });
    await rested();
    const short = span();
    world.notice = {
      kind: 'info',
      text: 'A much longer message that has to wrap over several lines here. '.repeat(4),
    };
    // The settle allowance `rested` gives: under a full browser run the first frame can come after 1 s.
    await vi.waitFor(() => expect(span()).toBeGreaterThan(short), { timeout: 2000 });
    await rested();
    expect(innerHeight - box(document.querySelector('.notice')!).bottom).toBeLessThan(3);
  });
});
