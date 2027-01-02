// The Section popover and the section row against the APG Toolbar, Slider, Spinbutton and Disclosure
// patterns and WCAG 2.2 (1.4.4, 2.1.1, 2.4.3, 2.5.3, 2.5.8, 3.3.1, 4.1.3), inside the stage dock over the fake
// engine in a real browser. The controller's queue, overtaking and busy rules are proved in
// section-controls.test.ts; here what the reader sees, hears and presses.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Mock } from 'vitest';
import { flushSync } from 'svelte';
import { cdp, page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import { createFakeEngine } from '../../lib/engine/fake.ts';
import type { FakeEngine } from '../../lib/engine/fake.ts';
import { createEngineSync } from '../../lib/state/engine-sync.svelte.ts';
import { createStageLayout } from '../../lib/state/stage-layout.svelte.ts';
import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type {
  CoordinateSpaces,
  CutMode,
  Language,
  Manifest,
  Paint,
  SurfaceColor,
} from '../../lib/types/index.ts';
import { expectAxeClean, withMedia } from '../../lib/ui/a11y-test-support.ts';
import { whilePressed } from '../../lib/ui/press-test-support.ts';
import { createSectionControls } from './section-controls.svelte.ts';
import type { SectionControls, SectionControlsDeps } from './section-controls.svelte.ts';
import Fixture from './sections-test-support.svelte';

const published = manifest as unknown as Manifest;

/** The MNI template's own space: drawn at 0.9, shifted onto surface RAS. */
const templateSpaces = {
  spaces: [
    {
      id: 'mni152nlin2009casym',
      native: {
        scale: 0.9,
        template_to_surface_ras_mm: [
          [0.9, 0, 0, -0.449997],
          [0, 0.9, 0, 15.75],
          [0, 0, 0.9, -16.649994],
          [0, 0, 0, 1],
        ],
      },
    },
  ],
} as unknown as CoordinateSpaces;

interface Live {
  lang: Language;
  phone: boolean;
  tractReference: boolean;
  view: { surfaceColor: SurfaceColor; paint: Paint | null };
}

let engine: FakeEngine;
let stage: StageLayout;
let controls: SectionControls;
let live: LiveState;
let cut: Mock<(plane: CutMode, current: () => boolean) => Promise<boolean>>;
let openLinkedMri: Mock<SectionControlsDeps['openLinkedMri']>;
let cleanups: (() => void)[];

/** What the app hands the row. Its language is read from a view that is replaced at every engine change. */
class LiveState implements Live {
  words = $state.raw<{ lang: Language }>({ lang: 'en' });
  phone = $state(false);
  tractReference = $state(false);
  view = $state<Live['view']>({ surfaceColor: 'atlas', paint: null });

  constructor(overrides: Partial<Live>) {
    Object.assign(this, overrides);
  }
  get lang() {
    return this.words.lang;
  }
  set lang(lang: Language) {
    this.words = { lang };
  }
}

async function mount(
  overrides: Partial<Live> = {},
  {
    width = 900,
    height = 600,
    anatomy = published,
  }: { width?: number; height?: number; anatomy?: Manifest } = {},
) {
  engine = createFakeEngine({ manifest: anatomy, hostSize: { width, height } });
  live = new LiveState(overrides);
  cut = vi.fn(async (plane: CutMode) => {
    await engine.sections.setMode(plane);
    return true;
  });
  openLinkedMri = vi.fn(async () => {});
  cleanups.push(
    $effect.root(() => {
      stage = createStageLayout({
        media: {
          get phone() {
            return live.phone;
          },
        },
      });
      const engineState = createEngineSync(engine);
      controls = createSectionControls({
        engine,
        engineState,
        commands: { begin: () => () => true, cut },
        session: { setView: () => true },
        onClosed: async () => {},
        openLinkedMri,
      });
    }),
  );
  const result = await render(Fixture, { stage, controls, live, width, height });
  stage.setGutter(20);
  stage.setViewport(engine.camera.visibleRect, engine.camera.hostSize);
  flushSync();
  return result;
}

/** A plane cut as the controller cuts it, with the row up. */
async function cutPlane(plane: CutMode) {
  await controls.choose(plane);
  flushSync();
}

const locate = (
  role: 'button' | 'slider' | 'textbox' | 'checkbox' | 'group' | 'toolbar',
  name: string,
) => page.getByRole(role, { name, exact: true });
const control = (role: Parameters<typeof locate>[0], name: string) =>
  locate(role, name).element() as HTMLElement;
const tool = (name: string) => control('button', name);
const bar = () => document.querySelector<HTMLElement>('.section-bar')!;
const group = () => bar().querySelector<HTMLElement>('[role="group"]');
const said = () => bar().querySelector('[role="status"] .visually-hidden')!.textContent;
const shown = () =>
  bar().querySelector('[role="status"] [aria-hidden="true"]')?.textContent ?? null;
const position = () => bar().querySelector<HTMLInputElement>('input[type="range"]')!;
const exact = () => bar().querySelector<HTMLInputElement>('.cut-number')!;
const active = () => document.activeElement;

async function openSection() {
  tool('Section').focus();
  await userEvent.keyboard('{Enter}');
  await vi.waitFor(() => expect(tool('Section').getAttribute('aria-expanded')).toBe('true'));
}

/** Types into the exact field and commits it, as Enter does. */
async function typeExact(text: string) {
  exact().focus();
  await userEvent.clear(exact());
  if (text) await userEvent.type(exact(), text);
  await userEvent.keyboard('{Enter}');
  flushSync();
}

beforeEach(async () => {
  cleanups = [];
  await page.viewport(1280, 800);
});

afterEach(async () => {
  cleanup();
  for (const stop of cleanups.splice(0)) stop();
  await page.viewport(1280, 800);
});

describe('the Section popover', () => {
  test('offers five planes as a labelled toolbar of toggles, Whole brain pressed and focused', async () => {
    await mount();
    await openSection();
    const planes = locate('toolbar', 'Cutting plane');
    const buttons = planes.getByRole('button').elements() as HTMLElement[];
    expect(buttons.map((button) => button.textContent!.trim())).toEqual([
      'Whole brain',
      'Sagittal',
      'Coronal',
      'Axial',
      'Oblique',
    ]);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(active()).toBe(buttons[0]);
    // The names are the words; nothing repeats them as a tooltip.
    expect(buttons.some((button) => button.hasAttribute('title'))).toBe(false);
  });

  test('the arrows only move; Enter chooses, closes the popover and gives focus back to the Section tool', async () => {
    await mount();
    await openSection();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(active()).toBe(control('button', 'Coronal'));
    expect(cut).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(tool('Section').getAttribute('aria-expanded')).toBe('false'));
    expect(active()).toBe(tool('Section'));
    expect(cut.mock.calls.map(([plane]) => plane)).toEqual(['coronal']);
    await vi.waitFor(() => expect(group()?.getAttribute('aria-label')).toBe('Coronal section'));
  });

  test('a pointer press on a plane takes the thumb fill on the stage plate at once, and cuts nothing', async () => {
    await mount();
    await openSection();
    const [full, sagittal] = locate('toolbar', 'Cutting plane').getByRole('button').elements();
    const raised = getComputedStyle(full!).backgroundColor;
    const style = getComputedStyle(sagittal!);
    expect(style.backgroundColor).not.toBe(raised);
    await whilePressed(sagittal!, () => expect(style.backgroundColor).toBe(raised));
    expect(cut).not.toHaveBeenCalled();
    expect(tool('Section').getAttribute('aria-expanded')).toBe('true');
  });

  test('a pointer choice of the plane on screen closes the popover and cuts nothing', async () => {
    await mount();
    await cutPlane('axial');
    await locate('button', 'Section').click();
    await locate('button', 'Axial').click();
    await vi.waitFor(() => expect(tool('Section').getAttribute('aria-expanded')).toBe('false'));
    expect(cut.mock.calls.map(([plane]) => plane)).toEqual(['axial']);
  });

  test('the chosen plane is pressed while its anatomy is prepared, and the row names it with nothing to move', async () => {
    await mount();
    let land!: (kept: boolean) => void;
    cut.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)));
    await openSection();
    await userEvent.keyboard('{ArrowRight}{Enter}');
    flushSync();
    expect(bar().dataset.pending).toBe('true');
    expect(group()!.getAttribute('aria-label')).toBe('Sagittal section');
    expect(group()!.querySelectorAll('input')).toHaveLength(0);
    expect(
      [...group()!.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Close section and show the whole brain']);
    await openSection();
    expect(control('button', 'Sagittal').getAttribute('aria-pressed')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await engine.sections.setMode('sagittal');
    land(true);
    await vi.waitFor(() => expect(bar().dataset.pending).toBe('false'));
    expect(position()).not.toBeNull();
  });

  test('CUT-5: a narrow phone spells out the cutting planes in a single row', async () => {
    await page.viewport(320, 740);
    await mount({ phone: true }, { width: 320, height: 700 });
    await openSection();
    expect(control('button', 'Whole brain').textContent!.trim()).toBe('Whole');
    const planes = [...locate('toolbar', 'Cutting plane').element().querySelectorAll('button')];
    expect(planes.map((plane) => plane.textContent!.trim())).toEqual([
      'Whole',
      'Sagittal',
      'Coronal',
      'Axial',
      'Oblique',
    ]);
    for (const plane of planes) {
      expect(plane.offsetHeight).toBeGreaterThanOrEqual(44);
      expect(plane.offsetWidth).toBeGreaterThanOrEqual(44);
      expect(plane.scrollWidth).toBeLessThanOrEqual(plane.clientWidth);
    }
    // One row of five: every plane on the same line.
    expect(new Set(planes.map((plane) => Math.round(plane.getBoundingClientRect().top))).size).toBe(
      1,
    );
  });

  test('offers no cut labels: the bar names those the atlas puts on the cut', async () => {
    await mount();
    await cutPlane('axial');
    await openSection();
    expect(page.getByRole('combobox', { name: 'Cut labels' }).elements()).toEqual([]);
    await engine.model.setAtlas('hcp-mmp');
    await vi.waitFor(() => expect(controls.state.cutAtlas).toBe('hcp-mmp'));
    await expect.element(page.getByText(/derived HCP labels/).first()).toBeInTheDocument();
  });

  test('is French in French', async () => {
    await mount({ lang: 'fr' });
    tool('Coupe').focus();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(locate('toolbar', 'Plan de coupe').element()).toBeTruthy());
    expect(control('button', 'Cerveau entier').getAttribute('aria-pressed')).toBe('true');
    expect(page.getByRole('combobox').elements()).toEqual([]);
    const methods = page.getByRole('link', {
      name: 'Méthode et limites (en anglais) (s’ouvre dans un nouvel onglet)',
      exact: true,
    });
    await expect.element(methods).toHaveAttribute('href', '/docs/features/sections-and-cuts.html');
    await expect.element(methods).toHaveAttribute('hreflang', 'en');
  });
});

describe('the section row', () => {
  test('is a group named by the plane, inside the dock after its tools, with its slider named by the axis', async () => {
    await mount();
    expect(group()).toBeNull();
    await cutPlane('sagittal');
    expect(group()!.getAttribute('aria-label')).toBe('Sagittal section');
    const dock = document.querySelector('.stage-dock')!;
    expect(bar().parentElement).toBe(dock);
    expect(dock.querySelector('.stage-toolbar')!.compareDocumentPosition(bar())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // Drawn above the tools.
    expect(bar().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      dock.querySelector('.stage-toolbar')!.getBoundingClientRect().top + 0.5,
    );
    const slider = control('slider', 'R coordinate (mm): − left / + right');
    expect(slider).toBe(position());
    expect([
      slider.getAttribute('min'),
      slider.getAttribute('max'),
      slider.getAttribute('step'),
    ]).toEqual(['-128', '128', '0.5']);
    expect(slider.getAttribute('aria-valuetext')).toBe('0.0 mm');
    expect(control('textbox', 'Exact cut position in millimetres')).toBe(exact());
    const ends = [...bar().querySelectorAll('.cut-end')];
    expect(ends.map((end) => [end.textContent, end.getAttribute('aria-hidden')])).toEqual([
      ['L', 'true'],
      ['R', 'true'],
    ]);
    expect(shown()).toBe('1\u202fmm grid, native Destrieux labels, surface RAS coordinates');
  });

  test('on the MNI template the position is typed, stepped and said in MNI millimetres', async () => {
    await loadTemplateCopy('mni152');
    await mount({}, { anatomy: { ...published, coordinate_spaces: templateSpaces } });
    await cutPlane('coronal');
    const slider = control('slider', 'MNI y (mm): − posterior / + anterior');
    expect([slider.getAttribute('min'), slider.getAttribute('max')]).toEqual(['-159', '124']);
    expect(control('textbox', 'Exact cut position in MNI millimetres')).toBe(exact());
    expect(bar().textContent).toContain('MNI mm');
    await typeExact('-18.6');
    expect(exact().value).toBe('-18.6');
    expect(engine.sections.offset).toBeCloseTo(-0.99, 5);
    await vi.waitFor(() => expect(said()).toMatch(/^Tissue cut at −18\.6.mm MNI, /));
    expect(shown()).toMatch(/, MNI152NLin2009cAsym coordinates$/);
  });

  test('in French the ends are G and D and the position is said with a comma', async () => {
    await mount({ lang: 'fr' });
    await cutPlane('sagittal');
    controls.setOffset(-12.5);
    flushSync();
    expect([...bar().querySelectorAll('.cut-end')].map((end) => end.textContent)).toEqual([
      'G',
      'D',
    ]);
    expect(position().getAttribute('aria-valuetext')).toBe('−12,5 mm');
    expect(exact().value).toBe('−12,5');
    expect(said()).toMatch(/^Coupe tissulaire à −12,5 mm/);
    const setOffset = vi.spyOn(engine.sections, 'setOffset');
    for (const value of ['7,5', '−3,5', '-2.5']) await typeExact(value);
    expect(setOffset.mock.calls).toEqual([[7.5], [-3.5], [-2.5]]);
  });

  test('the slider builds the cut as it moves; the sentence waits until the slider is left', async () => {
    await mount();
    await cutPlane('axial');
    const before = said();
    position().focus();
    await userEvent.keyboard('{ArrowRight}');
    await vi.waitFor(() => expect(controls.offset).toBe(1));
    expect(position().getAttribute('aria-valuetext')).toBe('+1.0 mm');
    expect(exact().value).toBe('1.0');
    expect(said()).toBe(before);
    await userEvent.keyboard('{Tab}');
    await vi.waitFor(() => expect(said()).toMatch(/^Tissue cut at \+1\.0 mm/));
  });

  test('the slider keeps the reader’s value while they hold it, and catches up when left', async () => {
    await mount();
    await cutPlane('axial');
    position().focus();
    controls.setOffset(20);
    flushSync();
    expect(position().value).toBe('0');
    position().blur();
    flushSync();
    expect(position().value).toBe('20');
  });

  /** Holds each cut `method` builds until its turn to land. */
  function slowCuts(method: 'setOffsetReady' | 'setAnglesReady') {
    const landings: (() => void)[] = [];
    const original = engine.sections[method].bind(engine.sections) as (
      ...values: number[]
    ) => Promise<void>;
    vi.spyOn(engine.sections, method).mockImplementation(async (...values: number[]) => {
      await new Promise<void>((resolve) => landings.push(resolve));
      return original(...values);
    });
    return landings;
  }

  /** A finger on a slider: Chrome on Android sends its input events without ever focusing it. */
  function touchTo(slider: HTMLInputElement, value: string) {
    slider.value = value;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(active()).not.toBe(slider);
  }

  test('a touch drag keeps its place while slower cuts land behind it', async () => {
    await mount();
    await cutPlane('axial');
    const landings = slowCuts('setOffsetReady');
    touchTo(position(), '5');
    touchTo(position(), '9');
    landings[0]!();
    await vi.waitFor(() => expect(landings).toHaveLength(2));
    flushSync();
    expect(controls.offset).toBe(5);
    expect([position().value, exact().value]).toEqual(['9', '9.0']);

    touchTo(position(), '12');
    position().dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    landings[1]!();
    await vi.waitFor(() => expect(landings).toHaveLength(3));
    flushSync();
    expect(controls.offset).toBe(9);
    expect([position().value, exact().value]).toEqual(['12', '12.0']);

    landings[2]!();
    await vi.waitFor(() => expect(controls.sliding).toBeNull());
    controls.setOffset(20);
    flushSync();
    expect([position().value, exact().value]).toEqual(['20', '20.0']);
  });

  test('a touch drag whose cut fails gives the slider back the position of the cut', async () => {
    await mount();
    await cutPlane('axial');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(engine.sections, 'setOffsetReady').mockRejectedValue(new Error('cut failed'));
    touchTo(position(), '5');
    position().dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.waitFor(() => expect(controls.failure).not.toBeNull());
    await vi.waitFor(() => expect([position().value, exact().value]).toEqual(['0', '0.0']));
  });

  test('a touch drag of an angle keeps its place while slower cuts land behind it', async () => {
    await mount();
    await cutPlane('oblique');
    const tilt = control('slider', 'Tilt') as HTMLInputElement;
    const landings = slowCuts('setAnglesReady');
    touchTo(tilt, '40');
    touchTo(tilt, '50');
    landings[0]!();
    await vi.waitFor(() => expect(landings).toHaveLength(2));
    flushSync();
    expect(controls.state.tilt).toBe(40);
    expect(tilt.value).toBe('50');

    touchTo(tilt, '55');
    tilt.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    landings[1]!();
    await vi.waitFor(() => expect(landings).toHaveLength(3));
    flushSync();
    expect(controls.state.tilt).toBe(50);
    expect(tilt.value).toBe('55');

    landings[2]!();
    await vi.waitFor(() => expect(controls.sliding).toBeNull());
    engine.sections.setAngles(60, -90);
    flushSync();
    expect(tilt.value).toBe('60');
  });

  test('the exact field: empty puts the position back without moving the cut; valid values move it', async () => {
    await mount();
    await cutPlane('axial');
    controls.setOffset(37.5);
    flushSync();
    const setOffset = vi.spyOn(engine.sections, 'setOffset');
    await typeExact('');
    expect(setOffset).not.toHaveBeenCalled();
    expect(exact().value).toBe('37.5');
    for (const value of ['-12.5', '0', '18.75']) await typeExact(value);
    expect(setOffset.mock.calls).toEqual([[-12.5], [0], [18.75]]);
  });

  test('the exact field explains a value outside the range and does not apply it', async () => {
    await mount();
    await cutPlane('axial');
    const setOffset = vi.spyOn(engine.sections, 'setOffset');
    await typeExact('900');
    expect(setOffset).not.toHaveBeenCalled();
    const field = exact();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    const message = document.getElementById(field.getAttribute('aria-describedby')!)!;
    expect(message.textContent).toBe('Enter a position from −128 to 128 mm.');
    expect(message.checkVisibility()).toBe(true);
    // Kept for correcting, also once the field is left.
    await userEvent.keyboard('{Tab}');
    expect(field.value).toBe('900');
    field.focus();
    await userEvent.fill(field, '901');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    await userEvent.fill(field, '12');
    expect(field.getAttribute('aria-invalid')).toBe('false');
    expect(field.hasAttribute('aria-describedby')).toBe(false);
    expect(setOffset).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(setOffset.mock.calls).toEqual([[12]]);
  });

  test('CUT-4 an entered 18.75 mm keeps its digits in the field, the slider and the sentence; an arrow steps 1 mm from it', async () => {
    await mount();
    await cutPlane('coronal');
    await typeExact('18.75');
    await userEvent.keyboard('{Tab}');
    expect(exact().value).toBe('18.75');
    expect(position().value).toBe('18.75');
    expect(position().getAttribute('aria-valuetext')).toBe('+18.75\u202fmm');
    expect(said()).toMatch(/^Tissue cut at \+18\.75\u202fmm/);
    position().focus();
    await userEvent.keyboard('{ArrowRight}');
    await vi.waitFor(() => expect(controls.offset).toBe(19.75));
    expect(position().getAttribute('aria-valuetext')).toBe('+19.75\u202fmm');
    expect(exact().value).toBe('19.75');
  });

  test('CUT-4 a step from an entered position lands at its digits, not on float noise', async () => {
    await mount();
    await cutPlane('axial');
    const ready = vi.spyOn(engine.sections, 'setOffsetReady');
    for (const [text, key, value, signed] of [
      ['1.23', '{ArrowLeft}', 0.23, '+0.23'],
      ['-12.7', '{PageUp}', -2.7, '−2.7'],
      ['4.35', '{ArrowLeft}', 3.35, '+3.35'],
    ] as const) {
      await typeExact(text);
      position().focus();
      await userEvent.keyboard(key);
      await vi.waitFor(() => expect(controls.current?.exactOffset, text).toBe(value));
      expect(ready, text).toHaveBeenLastCalledWith(value);
      expect(exact().value, text).toBe(signed.replace('+', ''));
      expect(position().getAttribute('aria-valuetext'), text).toBe(`${signed} mm`);
      await userEvent.keyboard('{Tab}');
      await vi.waitFor(() => expect(said(), text).toContain(`Tissue cut at ${signed} mm`));
    }
  });

  test('CUT-4 an oblique Home or End from an entered position is the range end, read to a tenth', async () => {
    await mount();
    await cutPlane('oblique');
    const [minimum, maximum] = controls.offsetRange;
    for (const [key, end] of [
      ['{End}', maximum],
      ['{Home}', minimum],
    ] as const) {
      await typeExact('1.23');
      expect(controls.current?.exactOffset).toBe(1.23);
      position().focus();
      await userEvent.keyboard(key);
      await vi.waitFor(() => expect(controls.offset, key).toBeCloseTo(end, 9));
      expect(Number.isInteger(end * 10), key).toBe(false);
      expect(controls.current?.exactOffset, key).toBeUndefined();
      expect(exact().value, key).toMatch(/^−?\d+\.\d$/);
      expect(position().getAttribute('aria-valuetext'), key).toMatch(/^[−+]\d+\.\d mm$/);
    }
  });

  test('CUT-4 the exact field shows where the reader moved while the cut builds', async () => {
    await mount();
    await cutPlane('coronal');
    await typeExact('18.75');
    await userEvent.keyboard('{Tab}');
    // A change elsewhere on the stage re-reads the cut with the field left.
    engine.model.setCortexOpacity(0.5);
    flushSync();
    expect(exact().value).toBe('18.75');
    let land!: () => void;
    const building = new Promise<void>((resolve) => (land = resolve));
    const original = engine.sections.setOffsetReady.bind(engine.sections);
    vi.spyOn(engine.sections, 'setOffsetReady').mockImplementationOnce(async (offset) => {
      await building;
      return original(offset);
    });
    position().focus();
    await userEvent.keyboard('{ArrowRight}');
    flushSync();
    expect(controls.offset).toBe(18.75);
    expect(exact().value).toBe('19.75');
    position().value = '25';
    position().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(controls.offset).toBe(18.75);
    expect(exact().value).toBe('25.0');
    land();
    await vi.waitFor(() => expect(controls.offset).toBe(25));
    expect(exact().value).toBe('25.0');
  });

  test('CUT-4 French takes 18,75 and gives it back with its comma', async () => {
    await mount({ lang: 'fr' });
    await cutPlane('coronal');
    await typeExact('18,75');
    await userEvent.keyboard('{Tab}');
    expect(exact().value).toBe('18,75');
    expect(position().getAttribute('aria-valuetext')).toBe('+18,75\u202fmm');
  });

  test('an oblique drag reads its position to a tenth of a millimetre', async () => {
    await mount();
    await cutPlane('oblique');
    const slider = position();
    expect(Number.isInteger(Number(slider.min) * 10)).toBe(false);
    slider.focus();
    slider.value = String(Number(slider.min) + 10);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(slider.getAttribute('aria-valuetext')).toMatch(/^[−+]\d+\.\d\u202fmm$/);
    expect(exact().value).toMatch(/^−?\d+\.\d$/);
  });

  test('MRI-2 a Linked MRI that fails to download on a prepared cut is shown and said as the MRI’s', async () => {
    await mount();
    await cutPlane('coronal');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    openLinkedMri.mockRejectedValueOnce(Object.assign(new Error('503'), { code: 'asset-fetch' }));
    await locate('button', 'Linked MRI').click();
    await vi.waitFor(() => expect(shown()).toMatch(/^Could not open the linked MRI\. /));
    expect(said()).toBe(shown());
  });

  test('Reverse side is named by its words and keeps the other half', async () => {
    await mount();
    await cutPlane('coronal');
    const reverse = control('checkbox', 'Reverse side');
    await userEvent.click(reverse);
    await vi.waitFor(() => expect(controls.state.reverse).toBe(true));
    expect(reverse.closest('[data-tooltip]')!.getAttribute('data-tooltip')).toBe(
      'Reverse retained side',
    );
  });

  test('Linked MRI is named by its words, has M, opens at once from the keyboard and waits while it loads', async () => {
    await mount();
    await cutPlane('axial');
    const opener = control('button', 'Linked MRI');
    expect(opener.getAttribute('aria-keyshortcuts')).toBe('M');
    let loaded!: () => void;
    openLinkedMri.mockImplementationOnce(() => new Promise<void>((resolve) => (loaded = resolve)));
    opener.focus();
    await userEvent.keyboard('{Enter}');
    flushSync();
    expect(opener.getAttribute('aria-disabled')).toBe('true');
    await userEvent.keyboard('{Enter}');
    expect(openLinkedMri.mock.calls).toEqual([[{ instant: true }]]);
    loaded();
    await vi.waitFor(() => expect(opener.hasAttribute('aria-disabled')).toBe(false));
    await locate('button', 'Linked MRI').click();
    expect(openLinkedMri.mock.calls).toEqual([[{ instant: true }], [{ instant: false }]]);
  });

  test('Close hands focus to the Section tool at once, and the closed section is still said', async () => {
    await mount();
    await cutPlane('axial');
    let restored!: () => void;
    const setMode = engine.sections.setMode.bind(engine.sections);
    vi.spyOn(engine.sections, 'setMode').mockImplementationOnce(
      (mode) => new Promise<void>((resolve) => (restored = () => resolve(setMode(mode)))),
    );
    control('button', 'Close section and show the whole brain').focus();
    await userEvent.keyboard('{Enter}');
    // Before the whole brain is back and the row goes.
    expect(group()).not.toBeNull();
    expect(active()).toBe(tool('Section'));
    restored();
    await vi.waitFor(() => expect(group()).toBeNull());
    expect(controls.state.mode).toBe('off');
    const status = bar().querySelector('[role="status"]')!;
    expect(status.isConnected).toBe(true);
    expect(said()).toBe('Whole brain, no cut');
  });

  test('focus inside the row goes to the Section tool when the cut is closed elsewhere', async () => {
    await mount();
    await cutPlane('axial');
    position().focus();
    await engine.sections.setMode('off');
    flushSync();
    expect(group()).toBeNull();
    expect(active()).toBe(tool('Section'));
  });

  test('over the tract reference, which has no dock tools, the row goes and focus inside it goes to the model', async () => {
    await mount();
    await cutPlane('axial');
    exact().focus();
    live.tractReference = true;
    flushSync();
    expect(group()).toBeNull();
    expect(active()).toBe(document.getElementById('stage-canvas'));
  });

  test('an oblique cut adds tilt and azimuth sliders, named by their words, in degrees', async () => {
    await mount();
    await cutPlane('oblique');
    const tilt = control('slider', 'Tilt');
    const azimuth = control('slider', 'Azimuth');
    expect(tilt.getAttribute('aria-valuetext')).toBe('30°');
    expect(azimuth.getAttribute('aria-valuetext')).toBe('+30°');
    expect(azimuth.closest('[data-tooltip]')!.getAttribute('data-tooltip')).toBe(
      'Rotation around superior axis',
    );
    expect([...bar().querySelectorAll('.cut-end')].map((end) => end.textContent)).toEqual([
      '−',
      '+',
    ]);
    azimuth.focus();
    await userEvent.keyboard('{End}');
    await vi.waitFor(() => expect(controls.state.azimuth).toBe(180));
    expect(azimuth.getAttribute('aria-valuetext')).toBe('+180°');
    expect(controls.state.tilt).toBe(30);
  });
});

describe('the sliders’ steps', () => {
  /** A wheel notch over `target`; true when the slider took it (the page did not). */
  const wheel = (target: Element, init: WheelEventInit) =>
    !target.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init }));

  test('the position slider’s keys step 1 mm, Page Up and Page Down 10 mm, Home and End to its ends', async () => {
    await mount();
    await cutPlane('axial');
    position().focus();
    const steps: [string, number][] = [
      ['{ArrowRight}', 1],
      ['{ArrowUp}', 2],
      ['{PageUp}', 12],
      ['{ArrowLeft}', 11],
      ['{PageDown}', 1],
      ['{ArrowDown}', 0],
      ['{Home}', -128],
      ['{PageDown}', -128],
      ['{End}', 128],
    ];
    for (const [key, offset] of steps) {
      await userEvent.keyboard(key);
      await vi.waitFor(() => expect(controls.offset, key).toBe(offset));
    }
    expect(position().getAttribute('aria-valuetext')).toBe('+128.0\u202fmm');
    expect(exact().value).toBe('128.0');
  });

  test('the angle sliders’ keys step 1°, Page Up and Page Down 10°, Home and End to their ends', async () => {
    await mount();
    await cutPlane('oblique');
    control('slider', 'Tilt').focus();
    await userEvent.keyboard('{PageUp}{ArrowRight}');
    await vi.waitFor(() => expect(controls.state.tilt).toBe(41));
    control('slider', 'Azimuth').focus();
    await userEvent.keyboard('{PageDown}{PageDown}{ArrowDown}');
    await vi.waitFor(() => expect(controls.state.azimuth).toBe(9));
    await userEvent.keyboard('{Home}');
    await vi.waitFor(() => expect(controls.state.azimuth).toBe(-180));
    expect(controls.state.tilt).toBe(41);
  });

  test('a wheel over a slider steps it 1 unit a notch, 10 with Shift, and leaves the page what it cannot use', async () => {
    await mount();
    await cutPlane('oblique');
    // An oblique range is not whole millimetres; the ends are still reached.
    const [minimum] = controls.offsetRange;
    expect(wheel(position(), { deltaY: -100 })).toBe(true);
    await vi.waitFor(() => expect(controls.offset).toBe(1));
    expect(wheel(position(), { deltaY: 4, shiftKey: true })).toBe(true);
    await vi.waitFor(() => expect(controls.offset).toBe(-9));
    // Where Shift turns the wheel sideways.
    expect(wheel(position(), { deltaX: -100, shiftKey: true })).toBe(true);
    await vi.waitFor(() => expect(controls.offset).toBe(1));
    expect(exact().value).toBe('1.0');
    // Ctrl and Meta are the browser's zoom; a sideways wheel and the end of the range are the page's.
    for (const init of [
      { deltaY: -100, ctrlKey: true },
      { deltaY: -100, metaKey: true },
      { deltaX: 100 },
    ]) {
      expect(wheel(position(), init)).toBe(false);
    }
    for (let notch = 0; notch < 16; notch += 1) wheel(position(), { deltaY: 100, shiftKey: true });
    await vi.waitFor(() => expect(controls.offset).toBe(minimum));
    expect(wheel(position(), { deltaY: 100 })).toBe(false);
    // Over the rest of the row the wheel is the page's.
    expect(wheel(exact(), { deltaY: -100 })).toBe(false);
    expect(wheel(bar(), { deltaY: -100 })).toBe(false);
    const tilt = control('slider', 'Tilt');
    expect(wheel(tilt, { deltaY: -100, shiftKey: true })).toBe(true);
    await vi.waitFor(() => expect(controls.state.tilt).toBe(40));
    expect(wheel(control('slider', 'Azimuth'), { deltaY: 100 })).toBe(true);
    await vi.waitFor(() => expect(controls.state.azimuth).toBe(29));
    expect(controls.state.tilt).toBe(40);
  });

  test('a wheel holds the slider like a hand: the cut and the sentence wait until the pointer leaves', async () => {
    await mount();
    await cutPlane('axial');
    const before = said();
    wheel(position(), { deltaY: -100 });
    await vi.waitFor(() => expect(controls.offset).toBe(1));
    controls.setOffset(20);
    flushSync();
    expect(position().value).toBe('1');
    expect(said()).toBe(before);
    position().dispatchEvent(new PointerEvent('pointerleave'));
    flushSync();
    expect(position().value).toBe('20');
    await vi.waitFor(() => expect(said()).toMatch(/^Tissue cut at \+20\.0/));
  });

  test('a wheeled slider removed under the pointer lets go: the next slider follows the cut and the sentence is said', async () => {
    await mount();
    await cutPlane('axial');
    wheel(position(), { deltaY: -100 });
    await vi.waitFor(() => expect(controls.offset).toBe(1));
    let land!: (kept: boolean) => void;
    cut.mockImplementationOnce(async (plane) => {
      const kept = await new Promise<boolean>((resolve) => (land = resolve));
      await engine.sections.setMode(plane);
      return kept;
    });
    void controls.choose('coronal');
    flushSync();
    expect(bar().querySelector('input[type="range"]')).toBeNull();
    land(true);
    await vi.waitFor(() => expect(bar().dataset.pending).toBe('false'));
    controls.setOffset(20);
    flushSync();
    expect(position().value).toBe('20');
    await vi.waitFor(() => expect(said()).toMatch(/^Tissue cut at \+20\.0/));
  });

  test('a disabled slider ignores the wheel', async () => {
    await mount();
    await cutPlane('axial');
    vi.spyOn(engine.sections, 'active', 'get').mockReturnValue(false);
    controls.setOffset(5);
    flushSync();
    expect(position().disabled).toBe(true);
    expect(wheel(position(), { deltaY: -100 })).toBe(false);
    expect(controls.offset).toBe(5);
  });
});

describe('the section row’s guards', () => {
  test.each([
    ['on a desktop', false],
    ['on a phone', true],
  ])('a first cut that fails leaves no row, and its failure stays drawn %s', async (_, phone) => {
    if (phone) await page.viewport(390, 844);
    await mount({ phone }, phone ? { width: 390, height: 600 } : {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    cut.mockRejectedValueOnce(new Error('download failed'));
    await controls.choose('sagittal');
    flushSync();
    expect(group()).toBeNull();
    expect(said()).toBe('Could not prepare the section.');
    expect(shown()).toBe('Could not prepare the section.');
    const status = bar().querySelector('[role="status"]')!.getBoundingClientRect();
    expect(status.width).toBeGreaterThan(1);
    expect(status.height).toBeGreaterThan(1);
    // The reader choosing again is the next news: the line goes with the failure.
    await controls.choose('sagittal');
    flushSync();
    expect(shown()).not.toBe('Could not prepare the section.');
  });

  test('a failure is dropped when the cut changes: a plane away and back does not bring it back', async () => {
    await mount();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    cut.mockRejectedValueOnce(new Error('download failed'));
    await controls.choose('sagittal');
    flushSync();
    expect(shown()).toBe('Could not prepare the section.');
    await engine.sections.setMode('coronal');
    flushSync();
    await engine.sections.setMode('off');
    flushSync();
    expect(said()).toBe('Whole brain, no cut');
    expect(shown()).toBeNull();
  });

  test('leaving Tilt for Azimuth while the tilt is still building keeps the reader’s tilt', async () => {
    await mount();
    await cutPlane('oblique');
    let land!: () => void;
    const building = new Promise<void>((resolve) => (land = resolve));
    const original = engine.sections.setAnglesReady.bind(engine.sections);
    const ready = vi
      .spyOn(engine.sections, 'setAnglesReady')
      .mockImplementationOnce(async (tilt, azimuth) => {
        await building;
        return original(tilt, azimuth);
      });
    const tilt = control('slider', 'Tilt') as HTMLInputElement;
    const azimuth = control('slider', 'Azimuth') as HTMLInputElement;
    tilt.focus();
    tilt.value = '45';
    tilt.dispatchEvent(new Event('input', { bubbles: true }));
    azimuth.focus();
    flushSync();
    expect(tilt.value).toBe('45');
    land();
    await vi.waitFor(() => expect(controls.state.tilt).toBe(45));
    azimuth.value = '40';
    azimuth.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() =>
      expect(ready.mock.calls).toEqual([
        [45, 30],
        [45, 40],
      ]),
    );
    expect(tilt.value).toBe('45');
  });

  test('the longer meanings describe the checkbox and the sliders while the tooltip is shown', async () => {
    await mount();
    await cutPlane('oblique');
    const reverse = locate('checkbox', 'Reverse side');
    const tilt = locate('slider', 'Tilt');
    const azimuth = locate('slider', 'Azimuth');
    reverse.element().focus();
    await expect.element(reverse).toHaveAccessibleDescription('Reverse retained side');
    tilt.element().focus();
    await expect.element(tilt).toHaveAccessibleDescription('Tilt from axial');
    azimuth.element().focus();
    await expect.element(azimuth).toHaveAccessibleDescription('Rotation around superior axis');
  });

  test('the sentence waits while an angle slider is dragged, and is said at the release', async () => {
    await mount();
    await cutPlane('oblique');
    const before = said();
    const tilt = control('slider', 'Tilt') as HTMLInputElement;
    tilt.value = '45';
    tilt.dispatchEvent(new Event('input', { bubbles: true }));
    controls.setOffset(5);
    flushSync();
    await vi.waitFor(() => expect(controls.offset).toBe(5));
    expect(active()).not.toBe(tilt);
    expect(said()).toBe(before);
    tilt.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.waitFor(() => expect(said()).toMatch(/^Tissue cut at \+5\.0\u202fmm/));
  });

  test('an angle slider keeps the reader’s value while they hold it, and both catch up when left', async () => {
    await mount();
    await cutPlane('oblique');
    const tilt = control('slider', 'Tilt') as HTMLInputElement;
    const azimuth = control('slider', 'Azimuth') as HTMLInputElement;
    tilt.focus();
    engine.sections.setAngles(60, -90);
    flushSync();
    expect([tilt.value, azimuth.value]).toEqual(['30', '30']);
    tilt.blur();
    flushSync();
    expect([tilt.value, azimuth.value]).toEqual(['60', '-90']);
  });

  test('the slider, the field and Reverse side cannot be used while the engine has no cut', async () => {
    await mount();
    await cutPlane('oblique');
    expect([position().disabled, exact().disabled]).toEqual([false, false]);
    vi.spyOn(engine.sections, 'active', 'get').mockReturnValue(false);
    controls.setOffset(1);
    flushSync();
    expect(position().disabled).toBe(true);
    expect(exact().disabled).toBe(true);
    expect((control('checkbox', 'Reverse side') as HTMLInputElement).disabled).toBe(true);
  });
});

describe('the compact row', () => {
  /**
   * With exactly the measured width in sight (and the 20 px gutters), the row stays unfolded and its first
   * line sits on one line inside the dock: a measure that missed a control would push Close out of it.
   */
  function expectFirstLineFitsItsNeed() {
    const need = stage.sectionNeed;
    const host = stage.hostSize!;
    stage.setViewport({ x: 0, y: 0, width: need + 40, height: host.height }, host);
    flushSync();
    expect(bar().dataset.compact).toBe('false');
    const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
    const line = [
      '.section-bar-name',
      '.cut-number',
      'label.check',
      '.stage-command',
      '.cut-close',
    ].map((selector) => bar().querySelector(selector)!.getBoundingClientRect());
    expect(Math.max(...line.map((box) => box.right))).toBeLessThanOrEqual(dock.right);
    expect(new Set(line.map((box) => Math.round(box.top + box.height / 2))).size).toBe(1);
    stage.setViewport({ x: 0, y: 0, width: host.width, height: host.height }, host);
    flushSync();
  }

  test('writes its first line’s width to the stage layout, again in French, and nothing once gone', async () => {
    await mount({}, { width: 1280, height: 700 });
    expect(stage.sectionNeed).toBe(0);
    await cutPlane('coronal');
    await vi.waitFor(() => expect(stage.sectionNeed).toBeGreaterThan(0));
    expect(bar().dataset.compact).toBe('false');
    expectFirstLineFitsItsNeed();
    const english = stage.sectionNeed;
    live.lang = 'fr';
    flushSync();
    await vi.waitFor(() => expect(stage.sectionNeed).not.toBe(english));
    expectFirstLineFitsItsNeed();
    await controls.close();
    flushSync();
    expect(stage.sectionNeed).toBe(0);
  });

  test('is not measured again when a cut lands: a touch then would be read on the unfolded slider', async () => {
    await mount({ phone: true }, { width: 390, height: 600 });
    await cutPlane('axial');
    await document.fonts.ready;
    flushSync();
    const measures = new MutationObserver(() => {});
    measures.observe(bar(), { attributeFilter: ['data-measure'] });
    await engine.sections.setOffsetReady(5);
    live.words = { ...live.words };
    flushSync();
    expect(controls.offset).toBe(5);
    expect(measures.takeRecords()).toEqual([]);
    live.lang = 'fr';
    flushSync();
    expect(measures.takeRecords().length).toBeGreaterThan(0);
    measures.disconnect();
  });

  test('is measured whole while it is folded, so it unfolds once the stage has room', async () => {
    await mount({}, { width: 1280, height: 600 });
    // The sheet or a key band leaves 400 px of the stage in sight.
    stage.setViewport({ x: 0, y: 0, width: 400, height: 600 }, { width: 1280, height: 600 });
    await cutPlane('coronal');
    await vi.waitFor(() => expect(bar().dataset.compact).toBe('true'));
    // New words are measured while the row is folded.
    const english = stage.sectionNeed;
    live.lang = 'fr';
    flushSync();
    await vi.waitFor(() => expect(stage.sectionNeed).not.toBe(english));
    const folded = stage.sectionNeed;
    expect(bar().dataset.compact).toBe('true');
    stage.setViewport({ x: 0, y: 0, width: 1280, height: 600 }, { width: 1280, height: 600 });
    flushSync();
    expect(bar().dataset.compact).toBe('false');
    // Unfolded, the first line fits the width measured while folded.
    expect(stage.sectionNeed).toBe(folded);
    expectFirstLineFitsItsNeed();
  });

  test('where one line would not fit, Linked MRI stays visible and Reverse side folds behind More', async () => {
    await mount({}, { width: 400, height: 600 });
    await cutPlane('coronal');
    await vi.waitFor(() => expect(bar().dataset.compact).toBe('true'));
    const more = control('button', 'More section controls');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(more.getAttribute('aria-controls')!)!.checkVisibility()).toBe(
      false,
    );
    expect(page.getByRole('checkbox', { name: 'Reverse side' }).query()).toBeNull();
    await expect.element(locate('button', 'Linked MRI')).toBeVisible();
    more.focus();
    await userEvent.keyboard('{Enter}');
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(control('checkbox', 'Reverse side').checkVisibility()).toBe(true);
    await userEvent.keyboard('{Tab}');
    expect(active()).toBe(control('checkbox', 'Reverse side'));
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(active()).toBe(more);
    // The row stays inside the stage.
    const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
    expect(dock.right).toBeLessThanOrEqual(400);
  });

  test('focus follows Reverse side to More and back as the row changes width', async () => {
    await mount({}, { width: 900, height: 600 });
    await cutPlane('coronal');
    await vi.waitFor(() => expect(bar().dataset.compact).toBe('false'));
    control('checkbox', 'Reverse side').focus();
    stage.setViewport({ x: 0, y: 0, width: 400, height: 600 }, { width: 900, height: 600 });
    flushSync();
    expect(bar().dataset.compact).toBe('true');
    await vi.waitFor(() => expect(active()).toBe(control('button', 'More section controls')));
    stage.setViewport({ x: 0, y: 0, width: 900, height: 600 }, { width: 900, height: 600 });
    flushSync();
    expect(bar().dataset.compact).toBe('false');
    await vi.waitFor(() => expect(active()).toBe(control('checkbox', 'Reverse side')));
  });

  test('a phone always folds the row, under the plane’s full name', async () => {
    await page.viewport(390, 844);
    await mount({ phone: true }, { width: 390, height: 700 });
    await cutPlane('sagittal');
    expect(bar().dataset.compact).toBe('true');
    const name = bar().querySelector<HTMLElement>('.section-bar-name')!;
    expect(name.textContent).toBe('Sagittal');
    expect(name.checkVisibility()).toBe(true);
    // The dock takes the stage's width less its gutters.
    const dock = document.querySelector<HTMLElement>('.stage-dock')!;
    const gutter = parseFloat(getComputedStyle(dock).getPropertyValue('--stage-gutter'));
    expect(dock.getBoundingClientRect().width).toBeCloseTo(390 - 2 * gutter, 0);
  });

  test('a focused oblique angle stays visible when the phone layout folds the section', async () => {
    await mount();
    await cutPlane('oblique');
    const tilt = control('slider', 'Tilt');
    tilt.focus();
    live.phone = true;
    await page.viewport(390, 844);
    const more = control('button', 'More section controls');
    await expect.poll(() => more.getAttribute('aria-expanded')).toBe('true');
    expect(more.ariaControlsElements).toEqual([
      bar().querySelector('.cut-details'),
      tilt.closest('.cut-angles'),
    ]);
    expect(tilt.checkVisibility()).toBe(true);
    expect(active()).toBe(tilt);
    more.focus();
    await userEvent.keyboard('{Enter}');
    expect(tilt.checkVisibility()).toBe(false);
    expect(active()).toBe(more);
  });

  test('a sideways French phone keeps the slider on the first line, so the dock stays one row tall', async () => {
    await page.viewport(844, 390);
    await mount({ phone: true, lang: 'fr' }, { width: 844, height: 390 });
    // The sideways sheet leaves the bar 420 px of content width, between 26 and 28 rem.
    stage.setViewport({ x: 0, y: 0, width: 466, height: 390 }, { width: 844, height: 390 });
    await cutPlane('coronal');
    const middle = (box: DOMRect) => Math.round(box.top + box.height / 2);
    const rows = [position(), exact(), control('button', 'IRM liée')].map((node) =>
      middle(node.getBoundingClientRect()),
    );
    expect(new Set(rows).size).toBe(1);
  });

  test('a sideways phone insets the Linked MRI label from the button’s edges, inside the bar', async () => {
    await page.viewport(844, 390);
    await mount({ phone: true }, { width: 844, height: 390 });
    stage.setViewport({ x: 0, y: 0, width: 492, height: 390 }, { width: 844, height: 390 });
    await cutPlane('oblique');
    const mri = control('button', 'Linked MRI');
    const label = document.createRange();
    label.selectNodeContents(mri);
    const [button, words] = [mri.getBoundingClientRect(), label.getBoundingClientRect()];
    expect(words.left - button.left).toBeGreaterThanOrEqual(8);
    expect(button.right - words.right).toBeGreaterThanOrEqual(8);
    expect(bar().scrollWidth).toBeLessThanOrEqual(bar().clientWidth);
  });

  test('a narrow landscape stage keeps Linked MRI clear of the cut slider', async () => {
    await page.viewport(740, 400);
    await mount({ phone: true }, { width: 345, height: 348 });
    await cutPlane('coronal');
    const mri = control('button', 'Linked MRI').getBoundingClientRect();
    const range = position().getBoundingClientRect();
    expect(mri.bottom).toBeLessThanOrEqual(range.top);
  });

  test('the position slider has a line of its own under the first, a pixel to each 0.5 mm step', async () => {
    await mount({}, { width: 1280, height: 700 });
    await cutPlane('coronal');
    // The thumb's 14 px (the computed style of a slider's thumb reads as the slider's own width).
    const travel = () => position().getBoundingClientRect().width - 14;
    expect(position().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      exact().getBoundingClientRect().bottom,
    );
    // 256 mm in 0.5 mm steps; it shared the first line at 160 px, some 1.7 mm a pixel.
    expect(travel()).toBeGreaterThanOrEqual(512);
    // A stage too narrow for that length but not for the first line: unfolded, the slider takes what is left.
    stage.setViewport({ x: 0, y: 0, width: stage.sectionNeed + 60, height: 700 }, stage.hostSize!);
    flushSync();
    expect(bar().dataset.compact).toBe('false');
    const ends = bar().querySelectorAll('.cut-end');
    const row = bar().getBoundingClientRect();
    expect(ends[0]!.getBoundingClientRect().left - row.left).toBeLessThan(24);
    expect(row.right - ends[1]!.getBoundingClientRect().right).toBeLessThan(24);
    expect(travel()).toBeLessThan(512);
    // The angle sliders under it keep their own length and do not widen the row (the end letters differ).
    stage.setViewport({ x: 0, y: 0, width: 1280, height: 700 }, stage.hostSize!);
    flushSync();
    const width = bar().offsetWidth;
    await cutPlane('oblique');
    expect(Math.abs(bar().offsetWidth - width)).toBeLessThan(8);
  });

  test('a phone gives the position slider a line of its own, below the exact field', async () => {
    await page.viewport(390, 844);
    await mount({ phone: true }, { width: 390, height: 700 });
    await cutPlane('coronal');
    const slider = position().getBoundingClientRect();
    expect(slider.top).toBeGreaterThanOrEqual(exact().getBoundingClientRect().bottom);
    // Shared with the field, it was ~80 px: some 3 mm of cut a pixel.
    const dock = document.querySelector<HTMLElement>('.stage-dock')!.getBoundingClientRect();
    expect(slider.width).toBeGreaterThan(dock.width * 0.7);
  });
});

describe('size and media', () => {
  const targets = () =>
    [...bar().querySelectorAll<HTMLElement>('button, input, label.check')]
      .filter(
        (node) =>
          node.checkVisibility() && !(node instanceof HTMLInputElement && node.type === 'checkbox'),
      )
      .map((node) => ({
        name: node.getAttribute('aria-label') ?? node.textContent!.trim() ?? node.tagName,
        box: node.getBoundingClientRect(),
      }));

  test('every control is 24 px tall, and 44 px on a coarse pointer', async () => {
    await mount();
    await cutPlane('oblique');
    for (const { name, box } of targets()) expect(box.height, name).toBeGreaterThanOrEqual(24);
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true);
      for (const { name, box } of targets()) expect(box.height, name).toBeGreaterThanOrEqual(44);
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test('forced colours draw the sliders and the tick box in system colours', async () => {
    await mount();
    await cutPlane('axial');
    const resolve = (colour: string) => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.color = colour;
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    };
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      expect(getComputedStyle(position()).forcedColorAdjust).toBe('none');
      expect(getComputedStyle(position(), '::-webkit-slider-thumb').borderTopColor).toBe(
        resolve('CanvasText'),
      );
      const box = bar().querySelector<HTMLElement>('input[type="checkbox"]')!;
      expect(getComputedStyle(box).appearance).toBe('auto');
    });
  });

  test.each(['en', 'fr'] as const)(
    '%s: axe finds nothing with the row, its error and the popover open',
    async (lang) => {
      await mount({ lang });
      await cutPlane('oblique');
      await typeExact('900');
      await expectAxeClean();
      tool(lang === 'fr' ? 'Coupe' : 'Section').focus();
      await userEvent.keyboard('{Enter}');
      await vi.waitFor(() => expect(document.querySelector('.cut-mode')).not.toBeNull());
      await expectAxeClean();
    },
  );

  test.each(['en', 'fr'] as const)(
    '%s: at 200 %% text a plane takes a whole row rather than break its name',
    async (lang) => {
      await mount({ lang });
      document.documentElement.style.fontSize = '200%';
      try {
        tool(lang === 'fr' ? 'Coupe' : 'Section').focus();
        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() => expect(document.querySelector('.cut-mode')).not.toBeNull());
        for (const button of document.querySelectorAll<HTMLElement>('.cut-mode button')) {
          // Each plane name is one word (Sagittal, Coronal…): its text runs on one line.
          const text =
            [...button.childNodes].find(
              (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim(),
            ) ?? button.lastElementChild!;
          const range = document.createRange();
          range.selectNodeContents(text);
          const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
          expect(lines.size, button.textContent!.trim()).toBe(1);
          expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 0.5);
        }
      } finally {
        document.documentElement.style.fontSize = '';
      }
    },
  );

  test('at 200 % text on a French touch phone, Linked MRI and Close take their own line and the tools keep one row', async () => {
    await page.viewport(390, 844);
    await mount({ phone: true, lang: 'fr' }, { width: 390, height: 700 });
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    document.documentElement.style.fontSize = '200%';
    try {
      await cutPlane('coronal');
      const box = (selector: string) => bar().querySelector(selector)!.getBoundingClientRect();
      const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
      for (const selector of ['.cut-mri', '.cut-close', '.cut-more']) {
        expect(box(selector).right, selector).toBeLessThanOrEqual(dock.right);
      }
      expect(box('.cut-mri').bottom).toBeLessThanOrEqual(position().getBoundingClientRect().top);
      // The dock's tools still share one row, so the dock stays clear of Reset view above it.
      const tools = [...document.querySelectorAll<HTMLElement>('.stage-toolbar .stage-tool')];
      expect(tools.length).toBeGreaterThan(1);
      expect(new Set(tools.map((tool) => Math.round(tool.getBoundingClientRect().top))).size).toBe(
        1,
      );
    } finally {
      document.documentElement.style.fontSize = '';
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test('axe finds nothing in the folded and unfolded phone row', async () => {
    await page.viewport(390, 844);
    await mount({ phone: true }, { width: 390, height: 700 });
    await cutPlane('coronal');
    await expectAxeClean();
    control('button', 'More section controls').click();
    flushSync();
    await expectAxeClean();
  });
});
