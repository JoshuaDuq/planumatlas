// The data bar against the APG Disclosure table, as behaviour in a real browser.
import { tick } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { cdp, page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import type { ManifestAnatomy } from '../../lib/types/index.ts';
import axe from 'axe-core';
import type { ComponentProps } from 'svelte';
import { withMedia } from '../../lib/ui/a11y-test-support.ts';
import { loadLists } from './data-lists.svelte.ts';
import { ScanError, type RegistrationFailure } from '../../lib/core/user-scan/scan-error.ts';
import type { LobuleRefusal } from '../../lib/core/user-scan/cerebnet/lobules.ts';
import type { ScanProgress } from '../../lib/core/user-scan/scan.ts';
import type { LicenceState, UserScanState } from '../../lib/state/user-scan.svelte.ts';
import Fixture from './data-bar-test-support.svelte';

type Bar = ComponentProps<typeof Fixture>['bar'];
const WIDE = [1600, 900] as const;
const PHONE = [390, 844] as const;

const anatomy = (id: string, individual = true): ManifestAnatomy => ({
  id,
  subject: id,
  display_name: `CDMD “${id}”`,
  label: id,
  individual,
});
const subjects = [anatomy('sub_013'), anatomy('sub_014')];
/** A scan store that keeps nothing in this browser. */
const NOT_KEPT = {
  kept: null,
  keepsOpen: false,
  keeping: null,
  keep: async () => {},
  forget: async () => {},
} satisfies Partial<Bar['scan']>;

function barProps(overrides: Record<string, unknown> = {}) {
  const props: Bar = {
    lang: 'en' as const,
    status: 'ready' as const,
    progress: null,
    atlas: 'destrieux',
    surfaceColor: 'tissue' as const,
    detail: 'learning',
    paint: null,
    atlases: ['destrieux', 'hcp-mmp', 'aseg'],
    detailLevels: ['learning', 'nextbrain'],
    colourings: {
      networks: {
        networks: ['Vis', 'Default'],
        colors: { Vis: [120, 18, 134], Default: [205, 62, 78] },
      },
      cabNp: { atlas: 'hcp-mmp', networks: ['Visual1'], colors: { Visual1: [0, 0, 255] } },
    } as never,
    anatomy: subjects[0],
    anatomies: subjects,
    reference: null,
    borrowed: null,
    scan: {
      state: { status: 'idle' },
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
    },
    scanOutsideTested: false,
    scanNeedsReview: false,
    scanCortex: null,
    scanFile: null,
    ...overrides,
  };
  return props;
}

/** The reader's scan part-way: the stage it is in and how far the whole has run. */
const working = (progress: ScanProgress, share: number, opened = false): UserScanState => ({
  status: 'working',
  opened,
  name: 'T1w.nii.gz',
  progress,
  share,
  stages: ['reading', 'segmenting', 'fitting', 'registering', 'building'],
  took: {},
  stageSeconds: 0,
  elapsed: 0,
  input: null,
  fitFailed: false,
  licensed: true,
  subject: false,
  lobules: null,
  view: { t1: null, labels: null, surfaces: {} },
  review: null,
  reviewed: false,
});
const failed = (): UserScanState => ({
  status: 'error',
  error: new ScanError('series'),
  name: 'T1w.nii.gz',
});

const el = (locator: { element(): Element }) => locator.element() as HTMLElement;
const list = (name: string) => page.getByRole('toolbar', { name, exact: true });
const options = (name: string) => [...el(list(name)).querySelectorAll<HTMLButtonElement>('button')];
const nameOf = (button: HTMLElement) => button.querySelector('.data-option-name')!.textContent;
const asideOf = (button: HTMLElement) =>
  button.querySelector('.data-option-aside')?.textContent ?? null;
const names = (name: string) => options(name).map(nameOf);
const option = (name: string, text: string) =>
  options(name).find((button) => nameOf(button) === text)!;
const pressed = (name: string) =>
  options(name).filter((button) => button.getAttribute('aria-pressed') === 'true');
// The pressed option as the summary reads it: its name, then how far it has loaded.
const chosen = (name: string) => {
  const [button] = pressed(name);
  return [nameOf(button), asideOf(button)].filter(Boolean).join(' · ');
};
// What an option says under its name.
const noteOf = (button: HTMLElement) =>
  button.querySelector('.data-option-note')?.textContent ?? null;
const note = (name: string) => noteOf(pressed(name)[0])!;
const notes = (name: string) => options(name).map(noteOf);
// What the chosen colour is, under its list.
const colourNote = () => bar().querySelector('.data-colour-note')?.textContent ?? null;
// Named for what it draws first: the subject's kind (FR « Sujet »), or the atlas where that is unknown.
const summary = () => page.getByRole('button', { name: /^(Subject|Sujet|Atlas) / });
const more = () => page.getByRole('button', { name: 'More settings', exact: true });
const bar = () => document.querySelector<HTMLElement>('.data-bar')!;
const announced = () => document.getElementById('announcer')!.textContent;
const commands = (calls: string[]) => calls.filter((call) => call !== 'atlas-intent');
// axe in both themes at desktop and phone width, once the measured collapse has caught up with each size.
async function withTouch(check: () => Promise<void>) {
  const session = cdp();
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  try {
    await check();
  } finally {
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
}

async function expectAxeClean(
  sizes: (readonly [number, number])[] = [WIDE, PHONE],
  themes: string[] = ['light', 'dark'],
) {
  const still = document.head.appendChild(document.createElement('style'));
  still.textContent = '*, *::before, *::after { transition: none !important; }';
  try {
    for (const theme of themes) {
      document.documentElement.dataset.theme = theme;
      for (const [width, height] of sizes) {
        // A new size reaches the frame in a later rendering step, which a loaded machine can hold
        // past a poll's one second: wait for the resize itself, then for the bar to refit.
        if (innerWidth !== width || innerHeight !== height) {
          const resized = new Promise((resolve) =>
            addEventListener('resize', resolve, { once: true }),
          );
          await page.viewport(width, height);
          await resized;
        }
        // The summary refits in the frame after its size changes.
        await settle();
        const results = await axe.run(document.body, {
          runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          rules: { region: { enabled: false } },
        });
        expect(
          results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`),
          `${theme} ${width}px`,
        ).toEqual([]);
      }
    }
  } finally {
    still.remove();
    delete document.documentElement.dataset.theme;
    await page.viewport(...WIDE);
  }
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
// Svelte has applied the change and the bar's size observer has seen the layout it left: the
// observer reports in the frame after a change, so two frames cover a refit it triggers.
const settle = async () => {
  await tick();
  await frame();
  await frame();
};

/** A wide window, with the summary's popover open on its fields; `fields: false` leaves it closed. */
async function wide(
  props = barProps(),
  { fields = true, ...extra }: Record<string, unknown> & { fields?: boolean } = {},
) {
  await page.viewport(...WIDE);
  const view = await render(Fixture, { bar: props, ...extra });
  await settle();
  if (fields && !props.reference) {
    el(summary()).click();
    // Opening waits for the lists' chunk.
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('true');
    await settle();
  }
  return view;
}
async function phone(props = barProps(), extra: Record<string, unknown> = {}) {
  await page.viewport(...PHONE);
  const view = await render(Fixture, { bar: props, ...extra });
  await settle();
  return view;
}

// The lists are a chunk the bar fetches on the first intent; fetched once here, a press opens them at once.
beforeAll(() => loadLists());
beforeEach(() => page.viewport(...WIDE));
afterEach(() => {
  cleanup();
});

describe('DataBar lists', () => {
  test('four named lists, the chosen option described by its note; subject is offered only with a choice', async () => {
    await wide();
    await expect
      .element(pressed('Colour')[0]!)
      .toHaveAccessibleDescription('Tissue colours, shaded by T1 brightness');
    for (const name of ['Subject', 'Atlas', 'Colour', 'Internal anatomy']) {
      if (name !== 'Colour') expect(note(name).length, name).toBeGreaterThan(0);
      expect(el(list(name)).getAttribute('aria-orientation'), name).toBe('vertical');
    }
    expect(note('Atlas')).toBe('Sulcal and gyral regions, 74 per hemisphere');
    expect(names('Subject')).toEqual(['CDMD sub_013', 'CDMD sub_014']);
  });

  test('every atlas, level and subject says what it is, the same chosen or not; an option is named by all it shows', async () => {
    const view = await wide(barProps({ atlas: 'hcp-mmp' }));
    expect(notes('Atlas')).toEqual([
      'Sulcal and gyral regions, 74 per hemisphere',
      'Multimodal parcellation, 180 areas per hemisphere',
      'Standard subcortical segmentation',
    ]);
    expect(notes('Internal anatomy')).toEqual([
      'Overview structures for teaching',
      'Histology-based atlas at 0.4\u202fmm',
    ]);
    expect(notes('Colour').filter(Boolean)).toEqual([
      'Atlas becomes Destrieux',
      'Atlas becomes Destrieux',
      'On HCP-MMP areas',
    ]);
    expect(notes('Subject')).toEqual(Array(2).fill('One individual’s MRI reconstruction'));
    // Named by all it shows, the note too, so the visible text is the name (WCAG 2.5.3).
    await expect
      .element(list('Atlas').getByRole('button', { name: /^HCP-MMP / }))
      .toHaveAccessibleName('HCP-MMP Multimodal parcellation, 180 areas per hemisphere');
    await view.rerender({ bar: barProps({ atlas: 'destrieux', lang: 'fr' }) });
    expect(notes('Atlas').slice(0, 2)).toEqual([
      'Sillons et gyrus, 74 par hémisphère',
      'Parcellisation multimodale, 180 aires par hémisphère',
    ]);
  });

  test('the subject note says what the brain on screen is: one person, or the MNI average', async () => {
    await wide();
    expect(note('Subject')).toBe('One individual’s MRI reconstruction');
    cleanup();
    await loadTemplateCopy('mni152');
    const template = anatomy('mni152', false);
    await wide(barProps({ anatomy: template, anatomies: [subjects[0], template] }));
    expect(note('Subject')).toBe('Average of 152 young adults’ MRI');
  });

  test('one subject and one detail level offer no list at all', async () => {
    await wide(barProps({ anatomies: [subjects[0]], detailLevels: ['learning'] }));
    expect(page.getByRole('toolbar', { name: 'Subject' }).elements()).toHaveLength(0);
    expect(page.getByRole('toolbar', { name: 'Internal anatomy' }).elements()).toHaveLength(0);
    // One published subject is not a choice: the colophon names it.
    expect(bar().querySelector('.study-name')).toBeNull();
    const captions = [...bar().querySelectorAll('.masthead-data .data-label')];
    expect(captions.map((caption) => caption.textContent)).toEqual(['Atlas', 'Colour']);
    // The summary says so before the lists are drawn: the guided tour stops only at a list it holds.
    expect(el(summary()).dataset.offers).toBe('atlas colour');
    cleanup();
    await wide(barProps(), { fields: false });
    expect(el(summary()).dataset.offers).toBe('atlas colour subject detail');
  });

  test('every option is listed, colours in named groups, each saying what else it changes', async () => {
    const view = await wide();
    // The opening atlas, colour and internal anatomy say so; no other option does. A detail level
    // says how fine it is only beside aseg's level, so aseg as an atlas carries no tag, and
    // neither does NextBrain here.
    expect(names('Atlas')).toEqual(['Destrieux (Default)', 'HCP-MMP', 'FreeSurfer aseg']);
    expect(names('Internal anatomy')).toEqual(['Teaching set (Default)', 'NextBrain']);
    // No paint option while no tab paints: assistive technology lists only real choices.
    expect(names('Colour')).toEqual([
      'Tissue',
      'T1 MRI',
      'Lobes',
      'Regions (Default)',
      'Regions by lobe',
      'Yeo 7 networks',
      'CAB-NP networks',
    ]);
    expect(notes('Colour')).toEqual([
      null,
      null,
      null,
      null,
      'Muted colours, one hue per lobe',
      null,
      'Atlas becomes HCP-MMP',
    ]);
    expect(
      [...el(list('Colour')).querySelectorAll('[role=group]')].map(
        (group) => document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent,
      ),
    ).toEqual(['Functional maps']);
    // Colour defined on HCP-MMP areas: the option for another atlas names the colour it drops.
    await view.rerender({ bar: barProps({ atlas: 'hcp-mmp', surfaceColor: 'cab-np' }) });
    expect(notes('Atlas')).toEqual([
      'Colour becomes Regions',
      'Multimodal parcellation, 180 areas per hemisphere',
      'Colour becomes Regions',
    ]);
    expect(notes('Colour')[0]).toBeNull();
    // The teaching set is the default wherever it is listed; without it, the first level is.
    await view.rerender({ bar: barProps({ detailLevels: ['nextbrain', 'learning'] }) });
    expect(names('Internal anatomy')).toEqual(['NextBrain', 'Teaching set (Default)']);
    await view.rerender({ bar: barProps({ detailLevels: ['aseg', 'nextbrain'] }) });
    expect(names('Internal anatomy')).toEqual([
      'FreeSurfer aseg (Default) (coarser)',
      'NextBrain (finer)',
    ]);
    // A scan's aseg has no NextBrain to be coarser than.
    await view.rerender({ bar: barProps({ detailLevels: ['aseg', 'subregions'] }) });
    expect(names('Internal anatomy')).toEqual(['FreeSurfer aseg (Default)', 'CerebNet lobules']);
  });

  test('a colouring with colours of its own draws them beside its name, unannounced', async () => {
    await wide();
    const strip = (name: string) =>
      [...(option('Colour', name).querySelector('.data-option-palette')?.children ?? [])].map(
        (segment) => getComputedStyle(segment).backgroundColor,
      );
    expect(strip('Yeo 7 networks')).toEqual(['rgb(120, 18, 134)', 'rgb(205, 62, 78)']);
    expect(strip('CAB-NP networks')).toEqual(['rgb(0, 0, 255)']);
    expect(strip('Lobes')).toHaveLength(9);
    for (const name of ['Tissue', 'T1 MRI', 'Regions (Default)'])
      expect(strip(name), name).toEqual([]);
    const yeo = option('Colour', 'Yeo 7 networks');
    expect(yeo.querySelector('.data-option-palette')!.getAttribute('aria-hidden')).toBe('true');
    await expect
      .element(list('Colour').getByRole('button', { name: 'Yeo 7 networks', exact: true }))
      .toBeInTheDocument();
  });

  test('the chosen option alone is pressed and marked by a check, not by colour alone (WCAG 1.4.1)', async () => {
    await wide();
    for (const name of ['Subject', 'Atlas', 'Colour', 'Internal anatomy']) {
      expect(pressed(name), name).toHaveLength(1);
      for (const button of options(name)) {
        const marked = button.getAttribute('aria-pressed') === 'true';
        expect(button.querySelector('.data-option-check svg') !== null, nameOf(button)).toBe(
          marked,
        );
      }
    }
    expect(chosen('Atlas')).toBe('Destrieux (Default)');
    expect(chosen('Colour')).toBe('Tissue');
  });

  test('a choice downloading stays pressed with its progress, and reverts if it does not land', async () => {
    const bar = $state(barProps());
    let land!: () => void;
    await wide(bar, {
      onCommand: () => {
        bar.status = 'switching';
        return new Promise<void>((resolve) => (land = resolve));
      },
    });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(() => chosen('Atlas')).toBe('HCP-MMP · Loading…');
    bar.progress = { loaded: 34, total: 100 };
    await expect.poll(() => chosen('Atlas')).toMatch(/^HCP-MMP · Loading 34/);
    bar.status = 'ready';
    land();
    // The lists close over the notice; opened again, they show the atlas still drawn.
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('false');
    await summary().click();
    await expect.poll(() => chosen('Atlas')).toBe('Destrieux (Default)');
  });

  test('a choice stays pressed before its download has begun', async () => {
    // The app turns to switching only once a download starts, a moment after the press.
    const bar = $state(barProps());
    let land!: () => void;
    await wide(bar, { onCommand: () => new Promise<void>((resolve) => (land = resolve)) });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await settle();
    expect(chosen('Atlas')).toBe('HCP-MMP · Loading…');
    bar.status = 'switching';
    await settle();
    expect(chosen('Atlas')).toBe('HCP-MMP · Loading…');
    Object.assign(bar, { status: 'ready', atlas: 'hcp-mmp' });
    land();
    await expect.poll(() => chosen('Atlas')).toBe('HCP-MMP');
  });

  test('a choice that lands during another download shows its name, the other its progress', async () => {
    const bar = $state(barProps());
    await wide(bar, {
      onCommand: () => {
        bar.status = 'switching';
        return new Promise(() => {});
      },
    });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await userEvent.click(option('Internal anatomy', 'NextBrain'));
    await expect.poll(() => chosen('Internal anatomy')).toMatch(/ · Loading…$/);
    bar.atlas = 'hcp-mmp';
    await expect.poll(() => chosen('Atlas')).toBe('HCP-MMP');
    expect(chosen('Internal anatomy')).toMatch(/ · Loading…$/);
  });

  test('each list calls its command and the popover stays open; the pressed option calls nothing', async () => {
    const calls: string[] = [];
    await wide(barProps(), { calls });
    await userEvent.click(option('Atlas', 'Destrieux (Default)'));
    await userEvent.click(option('Atlas', 'FreeSurfer aseg'));
    await userEvent.click(option('Colour', 'T1 MRI'));
    await userEvent.click(option('Internal anatomy', 'NextBrain'));
    await userEvent.click(option('Subject', 'CDMD sub_014'));
    expect(commands(calls)).toEqual([
      'atlas:aseg',
      'colour:mri',
      'detail:nextbrain',
      'anatomy:sub_014',
    ]);
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
  });

  test('BORDER-03 one field under Atlas draws the borders of any other atlas the shown one can, or none', async () => {
    const calls: string[] = [];
    const bordersOver = new Map([
      ['destrieux', new Set(['hcp-mmp'])],
      ['hcp-mmp', new Set(['destrieux'])],
    ]);
    const view = await wide(barProps({ bordersOver }), { calls });
    const field = page.getByRole('combobox', { name: 'Compare borders', exact: true });
    const offered = () => [...(el(field) as HTMLSelectElement).options].map(({ label }) => label);
    // Not the shown atlas, nor aseg, whose borders Destrieux's cortex cannot draw.
    expect(offered()).toEqual(['None', 'HCP-MMP']);
    expect((el(field) as HTMLSelectElement).value).toBe('');
    await userEvent.selectOptions(field, 'HCP-MMP');
    await view.rerender({ bar: barProps({ bordersOver, atlasBorders: 'hcp-mmp' }) });
    expect((el(field) as HTMLSelectElement).value).toBe('hcp-mmp');
    await expectAxeClean();
    await userEvent.selectOptions(field, 'None');
    expect(commands(calls)).toEqual(['borders:hcp-mmp', 'borders:null']);
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
    // With HCP-MMP shown, Destrieux's are offered, in French too.
    await view.rerender({ bar: barProps({ bordersOver, atlas: 'hcp-mmp', lang: 'fr' }) });
    expect(
      [...bar().querySelectorAll('.data-borders option')].map((option) => option.textContent),
    ).toEqual(['Aucune', 'Destrieux']);
    // Without published borders there is no field.
    await view.rerender({ bar: barProps() });
    expect(bar().querySelector('.data-borders')).toBeNull();
  });

  test('choosing a colour moves no other option, and its note stands under the list', async () => {
    const view = await wide();
    const tops = () => options('Colour').map((button) => button.getBoundingClientRect().top);
    const before = tops();
    for (const surfaceColor of ['mri', 'lobe', 'network'] as const) {
      await view.rerender({ bar: barProps({ surfaceColor }) });
      expect(tops(), surfaceColor).toEqual(before);
      expect(colourNote(), surfaceColor).toBeTruthy();
    }
  });

  test('arrows move between options without choosing; Enter chooses (decision 0003)', async () => {
    const calls: string[] = [];
    await wide(barProps(), { calls });
    option('Atlas', 'Destrieux (Default)').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(option('Atlas', 'HCP-MMP'));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(option('Atlas', 'FreeSurfer aseg'));
    expect(commands(calls)).toEqual([]);
    await userEvent.keyboard('{Enter}');
    expect(commands(calls)).toEqual(['atlas:aseg']);
    // Across the colour groups, as one list.
    option('Colour', 'T1 MRI').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(option('Colour', 'Lobes'));
  });

  test('pointing at or focusing an Atlas option is an intent to switch atlas; other lists are not', async () => {
    const calls: string[] = [];
    await wide(barProps(), { calls });
    calls.length = 0;
    await userEvent.hover(option('Colour', 'T1 MRI'));
    option('Colour', 'T1 MRI').focus();
    expect(calls).toEqual([]);
    await userEvent.hover(option('Atlas', 'HCP-MMP'));
    expect(calls).toEqual(['atlas-intent']);
    option('Atlas', 'HCP-MMP').focus();
    expect(calls).toEqual(['atlas-intent', 'atlas-intent']);
  });

  test('a tab painting the brain is the pressed Colour option while it paints', async () => {
    const paint = { id: 'function:memory', colors: new Map() };
    const view = await wide(barProps());
    // The option is added when a tab starts painting and leaves when it stops.
    await view.rerender({ bar: barProps({ paint }) });
    expect(chosen('Colour')).toBe('Functions');
    expect(names('Colour')[0]).toBe('Functions');
    expect(colourNote()).toContain('The Functions tab highlights regions');
    expect(colourNote()).not.toContain('HCP-MMP');
    await view.rerender({ bar: barProps() });
    expect(chosen('Colour')).toBe('Tissue');
    expect(names('Colour')).not.toContain('Functions');
  });

  test('STAGE-74 · a paint a region’s sheet asks for names itself in the Colour list, its note and the summary', async () => {
    const view = await wide(barProps());
    for (const [id, name, set] of [
      ['disorder:scz', 'Disorder', /^Set by a region’s sheet: one disorder’s/],
      ['connectivity:julich:left:1', 'Connectivity', /connectivity with the area named in the key/],
    ] as const) {
      await view.rerender({ bar: barProps({ paint: { id, colors: new Map() } }) });
      expect(chosen('Colour')).toBe(name);
      expect(colourNote()).toMatch(set);
      expect(el(summary()).getAttribute('aria-label')).toContain(`Colour ${name},`);
    }
    await view.rerender({
      bar: barProps({ lang: 'fr', paint: { id: 'disorder:scz', colors: new Map() } }),
    });
    expect(chosen('Couleur')).toBe('Trouble');
  });

  test('an atlas a function set names the tab beside it, and its note the atlas that comes back', async () => {
    const view = await wide(barProps({ atlas: 'hcp-mmp' }));
    expect(chosen('Atlas')).toBe('HCP-MMP');
    expect(note('Atlas')).toMatch(/^Multimodal parcellation/);

    await view.rerender({
      bar: barProps({ atlas: 'hcp-mmp', borrowed: { own: 'destrieux', by: 'functions' } }),
    });
    expect(chosen('Atlas')).toBe('HCP-MMP · via Functions');
    expect(note('Atlas')).toBe('Destrieux returns when the function closes');
    // The note is printed under its list, so the list carries no tooltip saying it twice.
    expect(el(list('Atlas')).hasAttribute('data-tooltip')).toBe(false);
  });

  test('another subject waits while switching, and focus stays where it was', async () => {
    const calls: string[] = [];
    const props = $state(barProps());
    await wide(props, { calls });
    option('Subject', 'CDMD sub_014').focus();
    props.status = 'switching';
    await expect
      .poll(() => option('Subject', 'CDMD sub_014').getAttribute('aria-disabled'))
      .toBe('true');
    expect(document.activeElement).toBe(option('Subject', 'CDMD sub_014'));
    await userEvent.keyboard('{Enter}');
    expect(commands(calls)).toEqual([]);
    expect(option('Atlas', 'HCP-MMP').hasAttribute('aria-disabled')).toBe(false);
  });

  test('under Subject, the opener shows the scan dialog; its progress and failure are said; it waits as a subject does, and holds the other subjects', async () => {
    const calls: string[] = [];
    const scan = $state({ state: { status: 'idle' } as UserScanState });
    const props = $state(barProps({ scan }));
    const view = await wide(props, { calls });
    const opened = () => calls.filter((call) => call === 'scan').length;
    const opener = bar().querySelector<HTMLButtonElement>('.data-scan-open')!;
    expect(opener.textContent!.trim()).toBe('Open your scan…');
    await expect
      .element(opener)
      .toHaveAccessibleDescription('Processed on this device, not uploaded');
    // The dialog takes the file: the list holds no file input of its own.
    expect(bar().querySelector('input[type="file"]')).toBeNull();
    opener.click();
    expect(opened()).toBe(1);

    // The whole scan's share, in the status line and the summary; only the stage is announced.
    const status = () => bar().querySelector('.data-scan-status')!;
    scan.state = working({ stage: 'segmenting', fraction: 0.9 }, 0.12);
    await expect.poll(() => status().textContent!.trim()).toMatch(/^Segmenting…\s+12\s?%$/);
    expect(status().querySelector('[role="status"]')!.textContent).toBe('Segmenting…');
    await expect.element(summary()).toHaveAccessibleName(/^Subject Your scan · 12\s?%, Atlas /);
    scan.state = working({ stage: 'registering', fraction: 0.3 }, 0.63);
    await expect
      .poll(() => status().textContent!.trim())
      .toMatch(/^Registering the cortex…\s+63\s?%$/);
    // While an outline waits for the reader, the summary says so in place of a share that stands still.
    scan.state = Object.assign(working({ stage: 'outlining', fraction: 1 }, 0.48), {
      review: {},
    }) as unknown as UserScanState;
    await expect
      .element(summary())
      .toHaveAccessibleName(/^Subject Your scan · Check outline, Atlas /);
    scan.state = working({ stage: 'registering', fraction: 0.3 }, 0.63);
    expect(bar().querySelector('.data-scan-note')).toBeNull();
    // Another subject would drop the scan mid-way.
    expect(option('Subject', 'CDMD sub_014').getAttribute('aria-disabled')).toBe('true');
    // The opener shows the dialog again meanwhile, where the scan can be cancelled.
    expect(opener.textContent!.trim()).toBe('Show processing…');
    expect(opener.hasAttribute('aria-disabled')).toBe(false);
    opener.focus();
    opener.click();
    expect(opened()).toBe(2);
    scan.state = { status: 'idle' };
    await expect.poll(() => opener.textContent!.trim()).toBe('Open your scan…');
    expect(document.activeElement).toBe(opener);

    scan.state = failed();
    await expect
      .poll(() => option('Subject', 'CDMD sub_014').hasAttribute('aria-disabled'))
      .toBe(false);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('This file holds a series of volumes. Open one T1-weighted 3-D scan.');
    await view.rerender({ bar: { ...props, lang: 'fr' } });
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'Ce fichier contient une série de volumes. Ouvrez une seule IRM 3D pondérée en T1.',
      );
    await view.rerender({ bar: props });
    props.touring = true;
    await expect.poll(() => opener.getAttribute('aria-disabled')).toBe('true');
    opener.click();
    expect(opened()).toBe(2);
  });

  test('the summary names the reader’s scan, and says a failure until the lists are open', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const scan = $state({ state: { status: 'idle' } as UserScanState });
    const props = $state(barProps({ scan, anatomies: [...subjects, yours] }));
    await wide(props, { fields: false });
    await expect.element(summary()).toHaveAccessibleName(/^Subject Individual, /);
    scan.state = failed();
    await expect.element(summary()).toHaveAccessibleName(/^Subject Your scan · Failed, /);
    el(summary()).click();
    await expect.element(summary()).toHaveAccessibleName(/^Subject Individual, /);
    props.anatomy = yours;
    await expect.element(summary()).toHaveAccessibleName(/^Subject Your scan, /);
    // A scan open is offered again as another.
    expect(bar().querySelector('.data-scan-open:last-of-type')!.textContent!.trim()).toBe(
      'Open another scan…',
    );
  });

  test('NextBrain on the reader’s scan says where it is from, and no level is called finer', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const levels = { detailLevels: ['aseg', 'nextbrain'] };
    const view = await wide(
      barProps({ anatomies: [...subjects, yours], anatomy: yours, ...levels }),
    );
    expect(names('Internal anatomy')).toEqual(['FreeSurfer aseg (Default)', 'NextBrain']);
    expect(notes('Internal anatomy')[1]).toBe(
      'From your folder; positions estimated from the atlas',
    );
    await view.rerender({ bar: barProps(levels) });
    expect(notes('Internal anatomy')[1]).toMatch(/^Histology-based atlas/);
  });

  test('a failure while the lists are open leaves the summary arranged as without one', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const scan = $state({ state: { status: 'idle' } as UserScanState });
    const props = $state(barProps({ scan, anatomy: yours, anatomies: [...subjects, yours] }));
    // Room for the scan's name and the atlas, not for its failure as well.
    await page.viewport(420, 800);
    await render(Fixture, { bar: props });
    await settle();
    const node = bar().querySelector<HTMLElement>('.data-summary')!;
    const arranged = node.dataset.short;
    expect(arranged).toBe('detail colour');
    el(summary()).click();
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('true');
    scan.state = working({ stage: 'reading', fraction: null }, 0);
    await settle();
    scan.state = failed();
    await settle();
    expect(node.dataset.short).toBe(arranged);
  });

  test('a dialog opened from the lists closes them, even where the click moved no focus', async () => {
    const calls: string[] = [];
    await render(Fixture, { bar: barProps(), calls, dialogs: true });
    await settle();
    el(summary()).click();
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('true');
    const opener = page.getByRole('button', { name: 'Open your scan…' });
    await expect.element(opener).toBeVisible();
    // A scripted click focuses nothing, as a click on a button in Safari.
    el(opener).click();
    expect(calls).toContain('scan');
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('false');
  });

  test('while the reader’s scan is the subject, Statistics… opens its sheet', async () => {
    const calls: string[] = [];
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const props = $state(barProps({ anatomies: [...subjects, yours] }));
    await wide(props, { calls });
    const statistics = page.getByRole('button', { name: 'Statistics…' });
    await expect.element(statistics).not.toBeInTheDocument();
    props.anatomy = yours;
    await expect.element(statistics).toBeVisible();
    el(statistics).click();
    expect(calls).toContain('statistics');
    expect(el(statistics).hasAttribute('aria-describedby')).toBe(false);
    props.scanNeedsReview = true;
    await expect
      .element(statistics)
      .toHaveAccessibleDescription(
        'Review the warnings in Statistics before using these measurements.',
      );
    const status = () => bar().querySelector('.data-scan-status')!.textContent!.trim();
    expect(status()).toBe('');
    props.scanOutsideTested = true;
    await expect
      .poll(status)
      .toBe(
        'The cortex registration left more distance error or folds than expected. The atlases may fit your scan less well.',
      );
  });

  test('while the reader’s scan is the subject, Statistics… says why its sheet could not open', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const props = $state(barProps({ anatomy: yours, anatomies: [...subjects, yours] }));
    // A folder whose measures failed: the sheet's file is refused with their reason.
    let opens: () => Promise<void> = () => Promise.reject(new ScanError('worker'));
    await wide(props, { statistics: () => opens() });
    const said = () => bar().querySelector('.data-scan-error')?.textContent?.trim() ?? null;
    el(page.getByRole('button', { name: 'Statistics…' })).click();
    await expect
      .poll(said)
      .toBe(
        'Statistics could not be opened. The browser stopped the worker processing the scan. Open the scan again, or in another browser.',
      );
    expect(error).toHaveBeenCalledWith(expect.any(ScanError));
    props.lang = 'fr';
    await expect.element(page.getByRole('button', { name: 'Statistiques…' })).toBeVisible();
    el(page.getByRole('button', { name: 'Statistiques…' })).click();
    await expect
      .poll(said)
      .toBe(
        'Les statistiques n’ont pas pu être ouvertes. Le navigateur a arrêté le processus qui traitait l’IRM. Rouvrez l’IRM, ou dans un autre navigateur.',
      );
    // Asked for again, the sheet opens and the reason goes.
    opens = async () => {};
    el(page.getByRole('button', { name: 'Statistiques…' })).click();
    await expect.poll(said).toBeNull();
    error.mockRestore();
  });

  test('while the reader’s scan is the subject, a cortex meshed from the labels is said in its note', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const props = $state(
      barProps({ anatomy: yours, anatomies: [...subjects, yours], scanCortex: 'fitted' }),
    );
    await wide(props);
    expect(note('Subject')).toBe('Gone when the page reloads. Links do not carry it.');
    props.scanCortex = 'fit-failed';
    await expect
      .poll(() => note('Subject'))
      .toBe(
        'Gone when the page reloads. Links do not carry it. Its cortex is meshed from the labels: the surface fit did not run on this device.',
      );
    props.scanCortex = 'no-webgpu';
    await expect
      .poll(() => note('Subject'))
      .toMatch(/Its cortex is meshed from the labels: this browser has no WebGPU\.$/);
    // Which file is open comes first.
    props.scanCortex = 'fitted';
    props.scanFile = 'sub-01_T1w.nii.gz';
    await expect
      .poll(() => note('Subject'))
      .toBe('sub-01_T1w.nii.gz · Gone when the page reloads. Links do not carry it.');
  });

  test('the open scan is kept in this browser at the reader’s word, and removed the same way', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const calls: string[] = [];
    const scan = $state<{ -readonly [K in keyof Bar['scan']]: Bar['scan'][K] }>({
      state: { status: 'idle' },
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
      keep: async () => void calls.push('keep'),
      forget: async () => void calls.push('forget'),
    });
    const props = $state(
      barProps({ anatomies: [...subjects, yours], anatomy: yours, scan, scanFile: 'T1w.nii.gz' }),
    );
    await wide(props);
    const control = () =>
      [...bar().querySelectorAll<HTMLButtonElement>('[data-field="subject"] .data-scan-open')][1]!;
    const said = () => document.getElementById(control().getAttribute('aria-describedby')!)!;
    expect(control().textContent.trim()).toBe('Keep in this browser');
    expect(said().textContent.trim()).toBe(
      'Saves the built anatomy and the MRI at 1 mm. Anyone using this browser can then open them.',
    );
    control().click();
    expect(calls).toEqual(['keep']);

    // While the browser writes, the control waits.
    scan.keeping = 'saving';
    await expect.poll(() => control().textContent.trim()).toBe('Saving…');
    control().click();
    expect(calls).toEqual(['keep']);

    scan.keeping = null;
    scan.keepsOpen = true;
    scan.kept = { anatomy: yours, name: 'T1w.nii.gz', bytes: 239_075_328, id: 'a' };
    await expect.poll(() => control().textContent.trim()).toBe('Remove from this browser');
    expect(said().textContent.trim()).toMatch(
      /^The built anatomy and the MRI at 1 mm, 228\s?MB\.$/,
    );
    expect(note('Subject')).toBe('T1w.nii.gz · Kept in this browser. Links do not carry it.');
    control().click();
    expect(calls).toEqual(['keep', 'forget']);

    // Another scan is the kept one: keeping this one replaces it.
    scan.keepsOpen = false;
    scan.kept = { anatomy: yours, name: 'earlier.mgz', bytes: 1, id: 'b' };
    await expect.poll(() => control().textContent.trim()).toBe('Keep in this browser');
    expect(said().textContent.trim()).toBe('Replaces the scan kept now, earlier.mgz.');
    expect(bar().querySelector('[data-field="subject"] [role="alert"]')).toBeNull();
    // A write the browser refused names the scan not kept; the one kept before stands.
    scan.keeping = new ScanError('keepFull', { file: 'T1w.nii.gz' });
    await expect
      .poll(() => bar().querySelector('[data-field="subject"] [role="alert"]')?.textContent)
      .toBe('T1w.nii.gz was not kept: this browser’s storage for the site is full.');
    expect(said().textContent.trim()).toBe('Replaces the scan kept now, earlier.mgz.');

    // Another subject offers none of it where no scan is kept.
    scan.kept = null;
    props.anatomy = subjects[0]!;
    await expect
      .poll(() => bar().querySelectorAll('[data-field="subject"] .data-scan-open').length)
      .toBe(1);
  });

  test('an open scan still being registered is a subject like another; its atlases are said to follow until registered', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const scan = $state({
      state: working({ stage: 'registering', fraction: 0.3 }, 0.63, true),
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
    });
    const props = $state(barProps({ anatomies: [...subjects, yours], anatomy: yours, scan }));
    await wide(props);
    // Named as any subject, and the other subjects are free: the registration follows the reader.
    await expect.element(summary()).toHaveAccessibleName(/^Subject Your scan, Atlas /);
    expect(option('Subject', 'CDMD sub_014').hasAttribute('aria-disabled')).toBe(false);
    const said = () => bar().querySelector('[data-field="atlas"] .data-scan-note')?.textContent;
    expect(said()).toMatch(
      /^Destrieux, HCP-MMP, Julich-Brain and Schaefer follow when the registration ends\. 63\s?%$/,
    );
    expect(bar().querySelector('[data-field="atlas"] .data-scan-open')).toBeNull();
    // Another subject's Atlas list says nothing of the scan.
    props.anatomy = subjects[0]!;
    await expect.poll(said).toBeUndefined();

    // Registered, the scan opens again with its atlases: the list has nothing left to say.
    props.anatomy = yours;
    await expect.poll(said).toMatch(/follow when the registration ends/);
    scan.state = { status: 'idle' };
    await expect.poll(said).toBeUndefined();
    expect(bar().querySelector('[data-field="atlas"] .data-scan-open')).toBeNull();
  });

  test('an open scan labelling its lobules says its atlases follow only while a registration is due', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const lobules = (change: Partial<UserScanState> = {}) =>
      ({
        ...working({ stage: 'lobules', fraction: null }, 0.8, true),
        lobules: { started: 0 },
        ...change,
      }) as UserScanState;
    const scan = $state({
      state: lobules(),
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
    });
    await wide(barProps({ anatomies: [...subjects, yours], anatomy: yours, scan }));
    const said = () => bar().querySelector('[data-field="atlas"] .data-scan-note')?.textContent;
    // The lobules run beside the registration.
    expect(said()).toMatch(/follow when the registration ends\. 80\s?%$/);
    // A fit that failed registers nothing.
    scan.state = lobules({ fitFailed: true });
    await expect.poll(said).toBeUndefined();
    scan.state = lobules();
    await expect.poll(said).toMatch(/follow when the registration ends/);
    // Without a licence the lobules follow the building, and nothing is registered.
    scan.state = lobules({
      stages: ['reading', 'segmenting', 'building', 'lobules'],
      licensed: false,
    });
    await expect.poll(said).toBeUndefined();
  });

  test('a scan’s lobules are said under Internal anatomy as they run, or said to be missing', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const scan = $state<{ -readonly [K in keyof Bar['scan']]: Bar['scan'][K] }>({
      state: {
        ...working({ stage: 'lobules', fraction: null }, 0.99, true),
        lobules: { started: 0 },
      } as UserScanState,
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
    });
    const props = $state(
      barProps({
        anatomies: [...subjects, yours],
        anatomy: yours,
        detailLevels: ['learning'],
        scan,
      }),
    );
    await wide(props);
    const field = () => bar().querySelector('[data-field="detail"]');
    const said = () => field()?.querySelector('.data-scan-note')?.textContent;
    expect(said()).toBe('The CerebNet lobules follow in a few seconds.');
    expect(field()!.querySelector('.data-scan-open')).toBeNull();

    // Labelled, the scan opens again on them: one level has no list to say it in.
    scan.state = { status: 'idle' };
    await expect.poll(field).toBeNull();

    scan.lobulesRefused = 'no-webgpu';
    await expect.poll(said).toBe('No CerebNet lobules: this browser has no WebGPU.');
    // Another subject with one level has no Internal anatomy list to say it in.
    props.anatomy = subjects[0]!;
    await expect.poll(field).toBeNull();
  });

  test('a scan whose registration failed says why under Atlas and offers to try again', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    let tried = 0;
    const scan = $state({
      state: { status: 'idle' } as UserScanState,
      lobulesRefused: null,
      registrationFailure: { cause: 'licence' } as RegistrationFailure | null,
      licence: 'refused' as LicenceState,
      registerAgain: async () => void tried++,
      ...NOT_KEPT,
    });
    const props = $state(barProps({ anatomies: [...subjects, yours], anatomy: yours, scan }));
    await wide(props);
    const said = () => bar().querySelector('[data-field="atlas"] .data-scan-note')?.textContent;
    const again = () =>
      bar().querySelector<HTMLButtonElement>('[data-field="atlas"] .data-scan-open');
    // A licence FreeSurfer refused is loaded again before the registration runs again.
    await expect
      .poll(said)
      .toBe(
        'The cortex could not be registered. FreeSurfer’s licence check refused the licence. Choose license.txt again in Open your scan. Your scan keeps Desikan-Killiany.',
      );
    expect(again()).toBeNull();
    scan.licence = 'loaded';
    scan.registrationFailure = { cause: 'exit', tool: 'mris_sphere', status: 1, side: 'left' };
    await expect
      .poll(said)
      .toBe(
        'The cortex could not be registered. mris_sphere exited with status 1 on the left hemisphere. Your scan keeps Desikan-Killiany.',
      );
    expect(again()!.textContent.trim()).toBe('Try again');
    // A batch of folders measured meanwhile leaves nothing to try until it ends.
    scan.state = Object.assign(working({ stage: 'measuring', fraction: null }, 0.2), {
      subject: true,
    });
    await expect.poll(again).toBeNull();
    scan.state = { status: 'idle' };
    await expect.poll(again).not.toBeNull();
    again()!.click();
    expect(tried).toBe(1);
    // The second run is the registration under way, with nothing to try meanwhile.
    scan.registrationFailure = null;
    scan.state = working({ stage: 'registering', fraction: 0.1 }, 0.4, true);
    await expect.poll(said).toMatch(/follow when the registration ends/);
    expect(again()).toBeNull();
  });

  test('refused lobules and a failed registration each say their own reason, in either language', async () => {
    const yours = { ...anatomy('your-scan'), display_name: 'Your scan' };
    const scan = $state({
      state: { status: 'idle' } as UserScanState,
      lobulesRefused: 'failed' as LobuleRefusal,
      registrationFailure: {
        cause: 'memory',
        tool: 'mris_register',
        side: 'right',
      } as RegistrationFailure | null,
      licence: 'loaded' as LicenceState,
      registerAgain: async () => {},
      ...NOT_KEPT,
    });
    const props = $state(
      barProps({
        anatomies: [...subjects, yours],
        anatomy: yours,
        detailLevels: ['learning'],
        scan,
      }),
    );
    await wide(props);
    const said = (field: string) =>
      bar().querySelector(`[data-field="${field}"] .data-scan-note`)?.textContent;
    await expect
      .poll(() => [said('detail'), said('atlas')])
      .toEqual([
        'No CerebNet lobules: CerebNet stopped on this device’s graphics.',
        'The cortex could not be registered. The browser ran out of memory for mris_register on the right hemisphere. Your scan keeps Desikan-Killiany.',
      ]);
    props.lang = 'fr';
    await expect
      .poll(() => [said('detail'), said('atlas')])
      .toEqual([
        'Pas de lobules CerebNet : CerebNet s’est arrêté sur la carte graphique de cet appareil.',
        'Le cortex n’a pas pu être recalé. Le navigateur a manqué de mémoire pour mris_register sur l’hémisphère droit. Votre IRM garde Desikan-Killiany.',
      ]);
  });

  test('a kept scan can be removed from under Subject while another subject is open', async () => {
    let forgotten = 0;
    const scan = $state<{ -readonly [K in keyof Bar['scan']]: Bar['scan'][K] }>({
      state: { status: 'idle' },
      lobulesRefused: null,
      registrationFailure: null,
      licence: 'loaded' as const,
      registerAgain: async () => {},
      ...NOT_KEPT,
      kept: {
        anatomy: anatomy('your-scan'),
        name: 'sub-01_T1w.nii.gz',
        bytes: 12_582_912,
        id: 'a',
      },
      forget: async () => {
        forgotten++;
        scan.kept = null;
      },
    });
    await wide(barProps({ scan }));
    const subject = () => bar().querySelector('[data-field="subject"]')!;
    const remove = () =>
      [...subject().querySelectorAll<HTMLButtonElement>('.data-scan-open')].find(
        (button) => button.textContent.trim() === 'Remove from this browser',
      );
    await expect.poll(() => remove()).toBeDefined();
    expect(subject().textContent).toMatch(
      /sub-01_T1w\.nii\.gz is kept in this browser, 12(\.0)?\sMB\./,
    );
    remove()!.click();
    expect(forgotten).toBe(1);
    await expect.poll(() => remove()).toBeUndefined();
    expect(subject().textContent).not.toContain('is kept in this browser');
  });

  test('another subject waits while the tour runs, then is free again', async () => {
    const calls: string[] = [];
    const props = $state(barProps({ touring: true }));
    await wide(props, { calls });
    expect(option('Subject', 'CDMD sub_014').getAttribute('aria-disabled')).toBe('true');
    option('Subject', 'CDMD sub_014').click();
    expect(commands(calls)).toEqual([]);
    props.touring = false;
    await expect
      .poll(() => option('Subject', 'CDMD sub_014').hasAttribute('aria-disabled'))
      .toBe(false);
    option('Subject', 'CDMD sub_014').click();
    expect(commands(calls)).toEqual(['anatomy:sub_014']);
  });

  test('a press on the tour’s card leaves the lists open while the tour runs, after a choice in them too; any other press outside closes them', async () => {
    const props = $state(barProps({ touring: true }));
    await wide(props);
    // The tour's card, as driver.js draws it outside the bar, with its Next.
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="driver-popover guide-card" style="position: fixed; right: 0; bottom: 0"><button style="min-width: 44px; min-height: 44px">Next</button></div>',
    );
    const card = document.querySelector<HTMLElement>('.guide-card')!;
    try {
      await userEvent.click(card.querySelector('button')!);
      expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
      // A choice leaves focus in the lists, and Next takes it from them.
      await userEvent.click(option('Colour', 'T1 MRI'));
      expect(el(list('Colour')).contains(document.activeElement)).toBe(true);
      await userEvent.click(card.querySelector('button')!);
      expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
      // With no tour running the card is any other part of the page.
      props.touring = false;
      await settle();
      await userEvent.click(card.querySelector('button')!);
      expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
    } finally {
      card.remove();
    }
  });

  test('French strings and names', async () => {
    await wide(barProps({ lang: 'fr' }));
    for (const name of ['Sujet', 'Atlas', 'Couleur', 'Anatomie interne']) {
      expect(options(name).length, name).toBeGreaterThan(0);
    }
    expect(
      [...el(list('Couleur')).querySelectorAll('[role=group]')].map(
        (group) => document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent,
      ),
    ).toEqual(['Cartes fonctionnelles']);
    expect(notes('Couleur').at(-1)).toBe('L’atlas devient HCP-MMP');
  });

  test('every option is a 24 px target at least (WCAG 2.5.8)', async () => {
    await wide();
    for (const button of bar().querySelectorAll('.data-option')) {
      const box = button.getBoundingClientRect();
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.width).toBeGreaterThanOrEqual(24);
    }
  });
});

describe('DataBar summary and popover', () => {
  test('the summary reads caption and value, and its name starts with those words (WCAG 2.5.3)', async () => {
    await wide(barProps(), { fields: false });
    const toggle = el(summary());
    expect(toggle.getAttribute('aria-label')).toBe(
      'Subject Individual, Atlas Destrieux, Colour Tissue, Internal anatomy Teaching set. Atlas and display settings',
    );
    expect(toggle.innerText.split(/\s+/).join(' ')).toBe(
      'Subject Individual Atlas Destrieux Colour Tissue Internal anatomy Teaching set',
    );
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(bar().querySelector('.masthead-data')!.id);
    expect(toggle.dataset.tooltip).toBe('Atlas and display settings');
  });

  test('the subject says whether the brain is one person’s or the template, in both languages', async () => {
    await loadTemplateCopy('mni152');
    const template = anatomy('mni152', false);
    const view = await wide(barProps({ anatomy: template }), { fields: false });
    const drawn = () => el(summary()).innerText.split(/\s+/).slice(0, 2).join(' ');
    expect(drawn()).toBe('Subject Template');
    await view.rerender({ bar: barProps({ anatomy: template, lang: 'fr' }) });
    expect(drawn()).toBe('Sujet Gabarit');
    await view.rerender({ bar: barProps({ lang: 'fr' }) });
    expect(drawn()).toBe('Sujet Individuel');
  });

  test('pointing at or focusing the summary is an intent to switch atlas', async () => {
    const calls: string[] = [];
    await phone(barProps(), { calls });
    await userEvent.hover(summary());
    expect(calls).toEqual(['atlas-intent']);
    el(summary()).focus();
    expect(calls).toEqual(['atlas-intent', 'atlas-intent']);
  });

  test('the popover opens on the summary, keeps focus there, and prints the notes', async () => {
    await phone();
    expect(page.getByRole('toolbar', { name: 'Atlas' }).elements()).toHaveLength(0);
    await summary().click();
    await expect.element(list('Atlas')).toBeVisible();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
    expect(
      pressed('Atlas')[0].querySelector<HTMLElement>('.data-option-note')!.checkVisibility(),
      'notes are printed',
    ).toBe(true);
    expect(
      Math.abs(
        bar().querySelector('.masthead-data')!.getBoundingClientRect().right -
          (window.innerWidth - 12),
      ),
    ).toBeLessThan(2);
  });

  test('reopening a scrolled chooser starts at the Atlas heading', async () => {
    await phone();
    await summary().click();
    const panel = bar().querySelector<HTMLElement>('.masthead-data')!;
    panel.scrollTop = panel.scrollHeight;
    expect(panel.scrollTop).toBeGreaterThan(0);
    await userEvent.keyboard('{Escape}{Enter}');
    await expect.element(list('Atlas')).toBeVisible();
    expect(panel.scrollTop).toBe(0);
  });

  test('Tab leaves the summary into the lists in order, one stop each, then onward; leaving closes it', async () => {
    await phone();
    el(summary()).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(list('Subject')).toBeVisible();
    expect(document.activeElement).toBe(el(summary()));
    for (const [name, stop] of [
      ['Atlas', 'Destrieux (Default)'],
      ['Colour', 'Tissue'],
      ['Subject', 'CDMD sub_013'],
      ['Subject', 'Open your scan…'],
      ['Internal anatomy', 'Teaching set (Default)'],
    ]) {
      await userEvent.keyboard('{Tab}');
      // The scan's opener follows the subjects' toolbar, a stop of its own.
      const button =
        stop === 'Open your scan…'
          ? el(page.getByRole('button', { name: stop }))
          : option(name, stop);
      expect(document.activeElement, `${name} ${stop}`).toBe(button);
    }
    // Full screen is not offered on a phone: the next stop is Save image.
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(el(page.getByRole('button', { name: 'Save image (PNG)' })));
    expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
  });

  test('on a phone the fields stack in keyboard order', async () => {
    await phone();
    await summary().click();
    const top = (name: string) => el(list(name)).getBoundingClientRect().top;
    expect(top('Atlas')).toBeLessThan(top('Colour'));
    expect(top('Colour')).toBeLessThan(top('Subject'));
    expect(top('Subject')).toBeLessThan(top('Internal anatomy'));
  });

  test('MAST-45 · on a wide window the long Colour list leaves room for Subject and Internal anatomy beside it', async () => {
    await wide();
    const field = (name: string) =>
      el(list(name)).closest<HTMLElement>('.data-field')!.getBoundingClientRect();
    expect(field('Colour').left).toBeGreaterThanOrEqual(field('Atlas').right);
    expect(field('Colour').top).toBe(field('Atlas').top);
    expect(field('Subject').left).toBe(field('Atlas').left);
    expect(field('Subject').top).toBeCloseTo(field('Atlas').bottom);
    expect(field('Internal anatomy').left).toBe(field('Atlas').left);
    expect(field('Internal anatomy').top).toBeCloseTo(field('Subject').bottom);
    const popover = bar().querySelector('.masthead-data')!.getBoundingClientRect();
    expect(popover.right).toBeLessThanOrEqual(window.innerWidth);
  });

  test("MAST-45 · with one subject the colour runs the popover's height beside the other two", async () => {
    await wide(barProps({ anatomies: [subjects[0]] }));
    const field = (name: string) =>
      el(list(name)).closest<HTMLElement>('.data-field')!.getBoundingClientRect();
    expect(field('Colour').top).toBe(field('Atlas').top);
    expect(field('Colour').bottom).toBe(field('Internal anatomy').bottom);
  });

  test('the open popover reports its right edge for the stage, and nothing once closed', async () => {
    const panels: [number | null, boolean][] = [];
    await wide(barProps(), { panels, fields: false });
    expect(panels).toEqual([]);
    await summary().click();
    const popover = bar().querySelector<HTMLElement>('.masthead-data')!;
    await expect.poll(() => panels.length).toBeGreaterThan(0);
    const [right, immediate] = panels.at(-1)!;
    // The laid-out edge, measured before the entry scale has settled: where the popover ends once it has.
    await Promise.all(popover.getAnimations().map((animation) => animation.finished));
    expect(Math.abs(right! - popover.getBoundingClientRect().right)).toBeLessThan(1);
    expect(immediate).toBe(false);
    el(summary()).focus();
    await userEvent.keyboard('{Escape}');
    expect(panels.at(-1)).toEqual([null, true]);
    await summary().click();
    await expect.poll(() => panels.at(-1)![0]).not.toBeNull();
    await page.getByRole('button', { name: 'Canvas' }).click();
    expect(panels.at(-1)).toEqual([null, false]);
  });

  test('Escape closes, returns focus to the summary and is marked handled', async () => {
    await phone();
    await summary().click();
    option('Colour', 'Tissue').focus();
    let prevented = false;
    document.addEventListener('keydown', (event) => (prevented = event.defaultPrevented), {
      once: true,
    });
    await userEvent.keyboard('{Escape}');
    expect(prevented).toBe(true);
    expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(el(summary()));
  });

  test('a press outside closes it without moving focus', async () => {
    await phone();
    await summary().click();
    // The popover covers the canvas on a phone: press on a masthead control beside it.
    const save = page.getByRole('button', { name: 'Save image (PNG)' });
    await save.click();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(el(save));
  });

  test('the data popover and the settings panel are never open together', async () => {
    await phone();
    await summary().click();
    await more().click();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
    expect(el(more()).getAttribute('aria-expanded')).toBe('true');
    await summary().click();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
    expect(el(more()).getAttribute('aria-expanded')).toBe('false');
  });

  test('a keyboard open is instant; a pointer open animates', async () => {
    await phone();
    el(summary()).focus();
    await userEvent.keyboard('{Enter}');
    expect(bar().querySelector('.masthead-data')!.hasAttribute('data-instant')).toBe(true);
    await userEvent.keyboard('{Enter}');
    await summary().click();
    expect(bar().querySelector('.masthead-data')!.hasAttribute('data-instant')).toBe(false);
  });

  test('reduced motion keeps the opacity transition and drops the chevron turn', async () => {
    await phone();
    await withMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }], async () => {
      await summary().click();
      expect(getComputedStyle(bar().querySelector('.masthead-data')!).transitionProperty).toBe(
        'opacity',
      );
      expect(getComputedStyle(el(summary()), '::after').transitionDuration).toBe('0s');
    });
  });

  test('a window narrowed to a phone’s keeps the open popover and the focus in it', async () => {
    await wide();
    option('Atlas', 'HCP-MMP').focus();
    await page.viewport(...PHONE);
    await settle();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(option('Atlas', 'HCP-MMP'));
  });

  test('on a wide window the summary shows the subject, the atlas, the colour and the internal anatomy', async () => {
    await wide(barProps(), { fields: false });
    const node = bar().querySelector<HTMLElement>('.data-summary')!;
    expect(node.dataset.short).toBeUndefined();
    expect(
      [...node.querySelectorAll<HTMLElement>('.data-summary-part')].map((part) => [
        part.dataset.part,
        part.checkVisibility(),
      ]),
    ).toEqual([
      ['subject', true],
      ['atlas', true],
      ['colour', true],
      ['detail', true],
    ]);
  });

  test('short of room, the internal anatomy is the first part to yield', async () => {
    await wide(barProps(), { fields: false });
    const node = bar().querySelector<HTMLElement>('.data-summary')!;
    const detail = node.querySelector<HTMLElement>('[data-part=detail]')!;
    bar().style.maxWidth = `${el(summary()).getBoundingClientRect().width - detail.offsetWidth / 2}px`;
    await expect.poll(() => node.dataset.short).toBe('detail');
    expect(
      [...node.querySelectorAll<HTMLElement>('.data-summary-part')]
        .filter((part) => part.checkVisibility())
        .map((part) => part.dataset.part),
    ).toEqual(['subject', 'atlas', 'colour']);
  });

  test('where the atlas would be cut short, the first arrangement that keeps it whole is drawn', async () => {
    const node = () => bar().querySelector<HTMLElement>('.data-summary')!;
    const visible = () =>
      [...node().querySelectorAll<HTMLElement>('.data-summary-part')]
        .filter((part) => getComputedStyle(part).display !== 'none')
        .map((part) => part.dataset.part);
    const whole = () => {
      const atlas = node().querySelector<HTMLElement>('[data-part=atlas] .data-summary-value')!;
      return atlas.scrollWidth <= atlas.clientWidth;
    };
    // A phone has room for the atlas and the colour: the internal anatomy and the subject yield, and
    // are in the popover.
    await phone();
    expect(visible()).toEqual(['atlas', 'colour']);
    expect(whole()).toBe(true);
    cleanup();
    // Narrower still, the atlas stands alone; the name keeps every part.
    await page.viewport(300, 800);
    await render(Fixture, { bar: barProps() });
    await settle();
    expect(node().dataset.short).toBe('detail colour subject');
    expect(visible()).toEqual(['atlas']);
    expect(whole()).toBe(true);
    const value = node().querySelector<HTMLElement>('[data-part=atlas] .data-summary-value')!;
    expect(getComputedStyle(value).textOverflow).toBe('clip');
    bar().style.maxWidth = '70px';
    await expect.poll(() => getComputedStyle(value).textOverflow).toBe('ellipsis');
    expect(whole()).toBe(false);
    expect(el(summary()).getAttribute('aria-label')).toMatch(
      /^Subject Individual, .*Colour Tissue/,
    );
    cleanup();
    // While the reader's scan is processed its progress stays, and stands in the atlas's place
    // where the two do not fit.
    const scan = $state({ state: { status: 'idle' } as UserScanState });
    await render(Fixture, { bar: barProps({ scan }) });
    await settle();
    scan.state = working({ stage: 'registering', fraction: 0.5 }, 0.6);
    await expect.poll(visible).toEqual(['subject']);
    expect(node().innerText.trim()).toMatch(/^Your scan · 60\s?%$/);
    expect(node().scrollWidth).toBeLessThanOrEqual(node().clientWidth);
    await page.viewport(...WIDE);
    await expect.poll(visible).toEqual(['subject', 'atlas', 'colour', 'detail']);
    expect(whole()).toBe(true);
    await page.viewport(...PHONE);
    await expect.poll(visible).toEqual(['subject']);
    scan.state = { status: 'idle' };
    await expect.poll(visible).toEqual(['atlas', 'colour']);
  });

  test('a borrowed atlas keeps its full name when its source tab no longer fits', async () => {
    await phone(barProps({ atlas: 'destrieux', borrowed: { own: 'hcp-mmp', by: 'deficits' } }));
    const value = bar().querySelector<HTMLElement>('[data-part=atlas] .data-summary-value')!;
    bar().style.maxWidth = '120px';
    await expect.poll(() => value.innerText).toBe('Destrieux');
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
    expect(el(summary()).getAttribute('aria-label')).toContain('Destrieux · via Deficits');
    bar().style.maxWidth = '';
    await expect.poll(() => value.innerText).toBe('Destrieux · via Deficits');
  });

  test('the summary is fitted again for new words or another language, not for the same ones given again', async () => {
    await page.viewport(300, 800);
    const view = await render(Fixture, { bar: barProps() });
    await settle();
    const node = bar().querySelector<HTMLElement>('.data-summary')!;
    expect(node.dataset.short).toBe('detail colour subject');
    // The fit the size observer asks for as the bar first takes its place has run.
    await settle();
    // Each fit writes the arrangements it tries on the summary.
    let fits = 0;
    const observer = new MutationObserver((records) => (fits += records.length));
    observer.observe(node, { attributes: true, attributeFilter: ['data-short'] });
    try {
      await view.rerender({ bar: barProps() });
      await settle();
      expect(fits).toBe(0);
      await view.rerender({ bar: barProps({ atlas: 'hcp-mmp' }) });
      await settle();
      expect(fits).toBeGreaterThan(0);
      fits = 0;
      await view.rerender({ bar: barProps({ atlas: 'hcp-mmp', lang: 'fr' }) });
      await settle();
      expect(fits).toBeGreaterThan(0);
    } finally {
      observer.disconnect();
    }
    expect(node.dataset.short).toBe('detail colour subject');
  });

  test('landscape places Atlas and Colour side by side only while both columns fit', async () => {
    await page.viewport(844, 390);
    await render(Fixture, { bar: barProps() });
    await settle();
    await summary().click();
    const atlas = bar().querySelector<HTMLElement>('[data-field=atlas]')!;
    const colour = bar().querySelector<HTMLElement>('[data-field=colour]')!;
    expect(colour.offsetTop).toBe(atlas.offsetTop);
    expect(colour.offsetLeft).toBeGreaterThan(atlas.offsetLeft);
    try {
      await page.viewport(480, 320);
      document.documentElement.style.fontSize = '200%';
      await expect.poll(() => colour.offsetTop >= atlas.offsetTop + atlas.offsetHeight).toBe(true);
      expect(colour.offsetLeft).toBe(atlas.offsetLeft);
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });

  test('the lists fit at 320 px with spaced, enlarged text (WCAG 1.4.10, 1.4.12)', async () => {
    await page.viewport(320, 640);
    await render(Fixture, { bar: barProps() });
    document.documentElement.style.fontSize = '200%';
    const spacing = document.head.appendChild(document.createElement('style'));
    spacing.textContent =
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
    try {
      await settle();
      await summary().click();
      const popover = bar().querySelector<HTMLElement>('.masthead-data')!;
      const box = popover.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(window.innerWidth);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
      for (const button of popover.querySelectorAll('.data-option')) {
        expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
      }
    } finally {
      spacing.remove();
      document.documentElement.style.fontSize = '';
    }
  });
});

describe('DataBar touch and refit', () => {
  const box = (element: Element) => element.getBoundingClientRect();

  test('on a phone every option and the summary are 44 px targets (WCAG 2.5.8)', async () => {
    await phone();
    await summary().click();
    // offsetHeight is the layout size: the popover's scale-in does not change it.
    expect(el(summary()).offsetHeight).toBeGreaterThanOrEqual(44);
    for (const button of bar().querySelectorAll<HTMLElement>('.data-option')) {
      expect(button.offsetHeight).toBeGreaterThanOrEqual(44);
    }
  });

  test('touch options stay in the disclosure on a wide screen, 44 px, anchored under the summary', async () => {
    await withTouch(async () => {
      await wide(barProps(), { fields: false });
      expect(el(summary()).offsetHeight).toBeGreaterThanOrEqual(44);
      // As wide as its words, not the whole column.
      expect(box(el(summary())).width).toBeLessThan(600);
      await summary().click();
      for (const button of bar().querySelectorAll<HTMLElement>('.data-option')) {
        expect(button.offsetHeight).toBeGreaterThanOrEqual(44);
      }
      const popover = bar().querySelector('.masthead-data')!;
      expect(Math.abs(box(popover).left - box(el(summary())).left)).toBeLessThan(3);
      expect(parseFloat(getComputedStyle(bar()).paddingLeft)).toBeGreaterThan(0);
      await expectAxeClean([WIDE], ['light']);
    });
  });

  test('the desktop bar passes axe in French', async () => {
    await wide(barProps({ lang: 'fr' }));
    await expectAxeClean([WIDE], ['light']);
  });

  test('Space opens the summary', async () => {
    await phone();
    el(summary()).focus();
    await userEvent.keyboard(' ');
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
  });

  test('Escape closes the popover with focus on the page, and is marked handled', async () => {
    await phone();
    await summary().click();
    bar().querySelector<HTMLElement>('.masthead-data .data-label')!.click();
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    let prevented = false;
    window.addEventListener('keydown', (event) => (prevented = event.defaultPrevented), {
      once: true,
    });
    await userEvent.keyboard('{Escape}');
    expect(prevented).toBe(true);
    expect(el(summary()).getAttribute('aria-expanded')).toBe('false');
  });
});

describe('DataBar tract reference', () => {
  const reference = { label: 'Tract reference', description: 'Bundles drawn on the HCP template' };

  test('shows its name only, with its description reachable by keyboard and described', async () => {
    await wide(barProps({ reference }));
    expect(bar().hasAttribute('data-reference')).toBe(true);
    expect(page.getByRole('toolbar').elements()).toHaveLength(0);
    const name = bar().querySelector<HTMLElement>('.study-name')!;
    expect(name.textContent!.trim()).toBe('Tract reference');
    expect(name.dataset.tooltip).toBe(reference.description);
    expect(name.tabIndex).toBe(0);
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toBe(
      reference.description,
    );
    el(page.getByRole('button', { name: 'Planum: start over' })).focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(name);
    await expect.element(page.getByRole('tooltip')).toHaveTextContent(reference.description);
  });

  test('on a phone the summary is the name alone and there is no popover to open', async () => {
    await phone(barProps({ reference }));
    expect(bar().querySelector<HTMLElement>('.data-toggle')!.checkVisibility()).toBe(false);
    expect(page.getByRole('toolbar').elements()).toHaveLength(0);
    expect(bar().querySelector('.study-name')!.checkVisibility()).toBe(true);
  });

  test('focus stays on the name when the reference is passed again or the language changes', async () => {
    const props = $state(barProps({ reference }));
    await wide(props);
    el(page.getByRole('button', { name: 'Planum: start over' })).focus();
    await userEvent.keyboard('{Tab}');
    const name = bar().querySelector<HTMLElement>('.study-name')!;
    expect(document.activeElement).toBe(name);
    props.reference = { ...reference };
    await settle();
    expect(document.activeElement).toBe(name);
    props.lang = 'fr';
    await settle();
    expect(document.activeElement).toBe(name);
  });

  test('focus inside the data bar when the reference starts moves on, not to the page', async () => {
    const props = $state(barProps());
    await wide(props);
    option('Colour', 'Tissue').focus();
    props.reference = reference;
    await settle();
    expect(document.activeElement).not.toBe(document.body);
    expect(bar().contains(document.activeElement)).toBe(false);
  });
});

describe('DataBar announcements', () => {
  /** A command whose download starts at once, and `end`, which settles it with what the bar then shows. */
  function download(props: Bar) {
    let settled!: () => void;
    return {
      onCommand: () => {
        props.status = 'switching';
        return new Promise<void>((resolve) => (settled = resolve));
      },
      end(shown: Partial<Bar> = {}) {
        Object.assign(props, { status: 'ready', ...shown });
        settled();
      },
    };
  }

  test('a download started here is announced when it starts and when it lands', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await wide(props, { onCommand });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    end({ atlas: 'hcp-mmp' });
    await expect.poll(announced).toBe('Anatomy loaded.');
  });

  test('a download that begins after the press is announced too', async () => {
    const props = $state(barProps());
    let settled!: () => void;
    await wide(props, { onCommand: () => new Promise<void>((resolve) => (settled = resolve)) });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await settle();
    expect(announced()).toBe('');
    props.status = 'switching';
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    await new Promise((resolve) => setTimeout(resolve));
    Object.assign(props, { status: 'ready', atlas: 'hcp-mmp' });
    settled();
    await expect.poll(announced).toBe('Anatomy loaded.');
  });

  test('in French, with a French spacing before the colon', async () => {
    const props = $state(barProps({ lang: 'fr' }));
    const { onCommand, end } = download(props);
    await wide(props, { onCommand });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP : Chargement…');
    end({ atlas: 'hcp-mmp' });
    await expect.poll(announced).toBe('Anatomie chargée.');
  });

  test('a download that fails says nothing more (the notice does)', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await wide(props, { onCommand });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    end();
    await settle();
    expect(announced()).toBe('HCP-MMP: Loading…');
  });

  test('on a phone a download that fails closes the lists, which cover its notice', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await phone(props, { onCommand });
    await summary().click();
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    end();
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(el(summary()));
  });

  test('on a phone a download that lands leaves the lists open', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await phone(props, { onCommand });
    await summary().click();
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    end({ atlas: 'hcp-mmp' });
    await expect.poll(announced).toBe('Anatomy loaded.');
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
  });

  test('on a laptop too a download that fails closes the lists', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await wide(props, { onCommand });
    await userEvent.click(option('Atlas', 'HCP-MMP'));
    await expect.poll(announced).toBe('HCP-MMP: Loading…');
    end();
    await expect.poll(() => el(summary()).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(el(summary()));
  });

  test('a colour whose atlas lands first leaves the lists open, and is announced once it is drawn', async () => {
    const props = $state(barProps());
    const { onCommand, end } = download(props);
    await wide(props, { onCommand });
    await userEvent.click(option('Colour', 'CAB-NP networks'));
    await expect.poll(announced).toBe('CAB-NP networks: Loading…');
    Object.assign(props, { status: 'ready', atlas: 'hcp-mmp' });
    await settle();
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
    expect(announced()).toBe('CAB-NP networks: Loading…');
    end({ surfaceColor: 'cab-np' });
    await expect.poll(announced).toBe('Anatomy loaded.');
    expect(el(summary()).getAttribute('aria-expanded')).toBe('true');
  });

  test('a choice that needs no download says nothing, and a later download is not taken for it', async () => {
    const props = $state(barProps());
    await wide(props);
    await userEvent.click(option('Colour', 'T1 MRI'));
    await settle();
    props.status = 'switching';
    await settle();
    expect(announced()).toBe('');
  });
});

describe('DataBar accessibility', () => {
  test('axe clean on the bar, in both themes and at phone width', async () => {
    await wide();
    await expectAxeClean();
  });

  test('axe clean with the popover open, in English and French', async () => {
    for (const lang of ['en', 'fr'] as const) {
      await phone(barProps({ lang }));
      await summary().click();
      // English in light, French in dark: the bar's colours are in the first test's matrix.
      await expectAxeClean([PHONE], [lang === 'en' ? 'light' : 'dark']);
      cleanup();
    }
  });

  test('forced colours keep a palette’s colours: they are data', async () => {
    await wide();
    await withMedia([{ name: 'forced-colors', value: 'active' }], async () => {
      const segment = option('Colour', 'Yeo 7 networks').querySelector(
        '.data-option-palette > span',
      )!;
      expect(getComputedStyle(segment).backgroundColor).toBe('rgb(120, 18, 134)');
    });
  });

  test('forced colours: the check is drawn in the option’s own text colour', async () => {
    await wide();
    await withMedia([{ name: 'forced-colors', value: 'active' }], async () => {
      const [button] = pressed('Atlas');
      const check = button.querySelector('.data-option-check svg')!;
      expect(getComputedStyle(check).stroke).toBe(getComputedStyle(button).color);
    });
  });
});
