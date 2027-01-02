// The masthead region as the app mounts it, over the fake engine: the data bar in its slot, the settings the
// reader chooses, the skip link, Full screen and Save image, and the Shortcuts and Provenance dialogs.
import '../../styles/index.css';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { domainName } from '../../lib/core/catalog/neuropsych-domains.ts';
import * as provenance from '../../lib/core/i18n/areas/provenance.ts';
import * as shortcuts from '../../lib/core/i18n/areas/shortcuts.ts';
import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
import { ASSET_BASE } from '../../../build/site.ts';
import disordersFile from '../../../../public/models/cdmd/disorder-effects.json' with { type: 'json' };
import { RELAY } from '../../features/colophon/feedback.ts';
import * as snapshot from '../../features/snapshot/snapshot.ts';
import * as citations from '../../lib/core/panels/citations.ts';
import { createShell, expectAxeCleanFitted, manifest } from './shell-test-support.ts';

// One subject unless a test publishes the template beside it.
const published = vi.hoisted(() => ({ anatomies: [{ id: 'cdmd' }] as object[] }));
vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: published.anatomies }),
}));
// The real saver, watched: that the masthead reaches it with the stage is the rule under test.
vi.mock('../../features/snapshot/snapshot.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/snapshot/snapshot.ts')>();
  return { ...actual, saveSnapshot: vi.fn(async () => {}) };
});

// The real citations, watched: what the region says is on screen is the rule under test. The site
// builds the library; a case that reads the list stands in one with a record for any work.
const references = vi.hoisted(() => ({ anyWork: false }));
vi.mock('../../lib/core/panels/citations.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/core/panels/citations.ts')>();
  const work = (title: string) => ({
    type: 'dataset',
    title,
    authors: ['Author A'],
    year: 2000,
    journal: null,
    book: null,
    volume: null,
    issue: null,
    pages: null,
    publisher: null,
    doi: null,
    pmid: null,
    url: null,
  });
  const works = new Proxy({}, { get: (_, key) => work(String(key)) });
  return {
    ...actual,
    viewCitations: vi.fn(actual.viewCitations),
    fetchReferenceLibrary: async (base: string) =>
      references.anyWork
        ? { works, planum: work('Planum'), hcpAcknowledgement: '' }
        : actual.fetchReferenceLibrary(base),
  };
});

const shell = createShell();
afterEach(() => {
  shell.close();
  published.anatomies = [{ id: 'cdmd' }];
  references.anyWork = false;
});

const press = (key: string) =>
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
const button = (name: string) => page.getByRole('button', { name, exact: true });
const dialogNamed = (name: string) =>
  [...document.querySelectorAll('dialog')].find(
    (dialog) => dialog.querySelector('h2')?.textContent === name,
  )!;
/** A dialog fetched on its first opening (Provenance): there once its chunk has arrived. */
const dialogArrived = (name: string) =>
  vi.waitFor(() => {
    const dialog = dialogNamed(name);
    expect(dialog).toBeDefined();
    return dialog;
  });

describe('LINK-06 another subject chosen in the lists', () => {
  const lists = () => document.querySelector<HTMLButtonElement>('.data-toggle')!;

  test.each([
    ['the keyboard', true],
    ['a pointer', false],
  ])('remembers a choice made from %s', async (_, keyboard) => {
    published.anatomies = [
      { id: 'cdmd', display_name: 'MGH CDMD “sub_013”', label: '', individual: true },
      { id: 'mni152', display_name: 'MNI template', label: '', individual: false },
    ];
    const reopen = vi.fn();
    await shell.open({ hash: '#anatomy=cdmd&lang=en', reopen });
    const choose = async (element: Element) => {
      if (!keyboard) return userEvent.click(element);
      (element as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
    };
    await choose(lists());
    const subject = page.getByRole('toolbar', { name: 'Subject', exact: true });
    await expect.element(subject).toBeVisible();
    await choose(subject.getByRole('button', { name: /MNI template/ }).element());
    expect(reopen).toHaveBeenCalledTimes(1);
    expect(history.state).toMatchObject({ subject: 'MGH CDMD sub_013', keyboard });
  });

  const hash = '#anatomy=cdmd&tab=circuits&circuit=elsewhere&step=2&hemi=left&lang=en';
  const state = {
    subject: 'MNI template',
    items: { circuit: 'A tour' },
    region: null,
    display: ['hemisphere'],
    keyboard: true,
  };

  test('opens with focus on the lists again, saying once what this subject lacks', async () => {
    await shell.open({ hash, state });
    await expect.poll(() => document.activeElement).toBe(lists());
    await expect
      .element(page.getByText('Only on MNI template: A tour.', { exact: true }).first())
      .toBeVisible();
    expect(shell.engine.model.settings.hemisphere).toBe('both');
    // The page's own link follows, so a reload of it is an ordinary one.
    await expect.poll(() => history.state).toBeNull();
    expect(location.hash).not.toContain('circuit=');
  });

  test('leaves focus on the page after a pointer choice', async () => {
    await shell.open({ hash, state: { ...state, keyboard: false } });
    await expect.poll(() => history.state).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the mark after a failed start', () => {
  test('opens the default subject, without the link that failed', async () => {
    const reopen = vi.fn();
    await shell.open({ hash: '#anatomy=mni152&lang=en', start: false, reopen });
    const home = page.getByRole('button', { name: 'Planum: start over', exact: true });
    await expect.element(home).toBeDisabled();
    shell.app.fail(new Error('offline'), { text: 'This anatomy could not be opened.' });
    await expect.element(home).toBeEnabled();
    await userEvent.click(home);
    expect(reopen).toHaveBeenCalledOnce();
    expect(location.hash).toBe('');
  });
});

describe('what the masthead region holds', () => {
  test('the one banner is #masthead; the data bar sits between the brand and the buttons', async () => {
    await shell.open();
    expect(document.querySelectorAll('header#masthead')).toHaveLength(1);
    const header = document.querySelector('header#masthead')!;
    expect(page.getByRole('banner').elements()).toEqual([header]);
    const names = [...header.querySelectorAll<HTMLElement>('a, h1, select, button')]
      .filter((element) => element.checkVisibility())
      .map(
        (element) =>
          element.getAttribute('aria-label') ??
          (element instanceof HTMLSelectElement
            ? element.labels?.[0]?.textContent
            : element.textContent!.trim()),
      );
    expect(names.slice(0, 3)).toEqual(['Skip to model', 'Planum', 'Planum: start over']);
    // The data bar is its one summary, named with every value it holds.
    expect(names[3]).toMatch(/^Subject Individual, Atlas \S.*, Colour \S/);
    expect(names.slice(-5)).toEqual([
      'Save image (PNG)',
      'Share this view',
      'Star Planum on GitHub (opens in a new tab)',
      'Contact',
      'More settings',
    ]);
    // One subject is published, so the summary's popover has no Subject list.
    await userEvent.click(page.getByRole('button', { name: /^Subject / }));
    // The lists are a chunk of their own: the popover opens once it has arrived.
    await expect.element(page.getByRole('toolbar', { name: 'Atlas', exact: true })).toBeVisible();
    const lists = [...header.querySelectorAll('[role=toolbar]')]
      .filter((list) => list.checkVisibility())
      .map((list) => document.getElementById(list.getAttribute('aria-labelledby')!)!.textContent);
    expect(lists).toEqual(['Atlas', 'Colour', 'Internal anatomy']);
  });

  test('with the template published, the popover offers every published brain as its Subject', async () => {
    published.anatomies = [
      { id: 'cdmd', display_name: 'MGH CDMD “sub_013”', label: '', individual: true },
      { id: 'mni152', display_name: 'MNI template (ICBM 152 2009c)', label: '', individual: false },
    ];
    await shell.open();
    await userEvent.click(page.getByRole('button', { name: /^Subject / }));
    const subject = page.getByRole('toolbar', { name: 'Subject', exact: true });
    await expect.element(subject).toBeVisible();
    const options = [...subject.element().querySelectorAll('button')];
    expect(
      options.map((button) => [
        button.querySelector('.data-option-name')!.textContent,
        button.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['MGH CDMD sub_013', 'true'],
      ['MNI template (ICBM 152 2009c)', 'false'],
    ]);
  });

  test('before the engine the masthead is there without a data bar, and Save image waits', async () => {
    await shell.open({ start: false });
    expect(document.querySelectorAll('header#masthead')).toHaveLength(1);
    expect(document.querySelector('.data-bar')).toBeNull();
    await expect.element(button('Save image (PNG)')).toBeDisabled();
    await expect.element(button('More settings')).toBeEnabled();
  });

  test('passes axe in both themes at desktop and phone width, once the data bar has refitted', async () => {
    await shell.open();
    await expectAxeCleanFitted();
  });
});

describe('skip to model', () => {
  test('focuses the canvas with a visible ring and leaves the link alone', async () => {
    await shell.open();
    await userEvent.tab();
    expect(document.activeElement!.textContent).toBe('Skip to model');
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(shell.engine.canvas);
    expect(document.activeElement!.matches(':focus-visible')).toBe(true);
    // The link is not followed: the address does not become #viewport.
    expect(location.hash).not.toBe('#viewport');
  });

  test('uncovers the model when the phone sheet was fully raised', async () => {
    await shell.open();
    await page.viewport(390, 844);
    const sheet = document.getElementById('sheet')!;
    await expect.poll(() => sheet.dataset.detent).toBe('peek');
    const handle = sheet.querySelector<HTMLButtonElement>('.sheet-handle')!;
    handle.focus();
    await userEvent.keyboard('{Enter}{Enter}');
    expect(sheet.dataset.detent).toBe('full');
    (page.getByRole('link', { name: 'Skip to model' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    expect(sheet.dataset.detent).toBe('peek');
    expect(document.activeElement).toBe(shell.engine.canvas);
  });

  test('focuses the stage while there is no canvas', async () => {
    await shell.open({ start: false });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(document.getElementById('viewport'));
  });

  test('focuses the stage when the canvas cannot take focus', async () => {
    await shell.open();
    shell.engine.canvas.tabIndex = -1;
    shell.engine.canvas.hidden = true;
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(document.getElementById('viewport'));
  });
});

describe('the settings the reader chooses', () => {
  test('Français re-labels the regions, sets the page language and is remembered', async () => {
    await shell.open();
    await userEvent.click(button('More settings'));
    await userEvent.click(page.getByRole('radio', { name: 'Français' }));
    expect(document.documentElement.lang).toBe('fr');
    expect(localStorage.getItem('planum-lang')).toBe('fr');
    await expect
      .element(page.getByRole('complementary', { name: t('fr', 'workspace').panelAria }))
      .toBeInTheDocument();
    expect(document.getElementById('colophon')!.textContent).toContain(
      t('fr', 'footer').statementAlone,
    );
    await expect.element(button(t('fr', 'viewport').snapshot)).toBeInTheDocument();
  });

  test('a link’s language is followed and never remembered', async () => {
    await shell.open({ hash: '#lang=fr' });
    expect(document.documentElement.lang).toBe('fr');
    expect(localStorage.getItem('planum-lang')).toBeNull();
  });

  test('a theme sets the page theme, repaints the scene once and is remembered', async () => {
    await shell.open();
    await userEvent.click(button('More settings'));
    await userEvent.click(page.getByRole('radio', { name: 'Dark' }));
    expect(localStorage.getItem('planum.theme')).toBe('dark');
    // The palette swaps inside the cross-fade's update, a frame later.
    await expect.poll(() => document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(button('More settings'));
    await expect.element(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
    const themed = shell.engine.calls.filter(
      ({ method, args }) => method === 'applyTheme' && args[0] === 'dark',
    );
    expect(themed).toHaveLength(1);
  });

  test('single keys off turn the stage keys off and set the page attribute', async () => {
    await shell.open();
    expect(document.documentElement.dataset.singleKeys).toBe('on');
    press('1');
    expect(shell.app.session.state.view).toBe('left');
    press('?');
    await userEvent.click(page.getByRole('radio', { name: 'Off' }));
    await userEvent.keyboard('{Escape}');
    expect(document.documentElement.dataset.singleKeys).toBe('off');
    expect(localStorage.getItem('planum.single-key-shortcuts')).toBe('off');
    press('2');
    expect(shell.app.session.state.view).toBe('left');
  });
});

describe('Full screen and Save image', () => {
  test('both wait for the anatomy: enabled when ready or switching, not otherwise', async () => {
    vi.spyOn(document, 'fullscreenEnabled', 'get').mockReturnValue(true);
    await shell.open({ start: false });
    const enabled = () =>
      ['Full screen', 'Save image (PNG)'].map(
        (name) => !(button(name).element() as HTMLButtonElement).disabled,
      );
    expect(enabled()).toEqual([false, false]);
    const { session, stage } = shell.app;
    session.setLoaded();
    flushSync();
    // Save image also waits for the rectangle the image is cropped to.
    expect(enabled()).toEqual([true, false]);
    for (const [step, expected] of [
      [
        () =>
          stage.setViewport({ x: 0, y: 0, width: 1280, height: 700 }, { width: 1280, height: 700 }),
        true,
      ],
      [() => session.setSwitching({ loaded: 1, total: 4 }), true],
      [() => session.setContextLost(), false],
      [() => session.setError(new Error('boom')), false],
    ] as const) {
      step();
      flushSync();
      expect(enabled()).toEqual([expected, expected]);
    }
  });

  test('FIG-6 on a phone Save image waits for the inset of the sheet, on the edge the sheet takes', async () => {
    await shell.open({ start: false });
    const { session, stage, media } = shell.app;
    session.setLoaded();
    const saveEnabled = () => !(button('Save image (PNG)').element() as HTMLButtonElement).disabled;
    // Upright the sheet covers the stage's bottom; sideways, its left.
    for (const [width, height, host, inset] of [
      [390, 844, { width: 390, height: 792 }, { x: 0, y: 0, width: 390, height: 644 }],
      [844, 390, { width: 844, height: 338 }, { x: 216, y: 0, width: 628, height: 338 }],
    ] as const) {
      await page.viewport(width, height);
      await expect.poll(() => media.phone && media.sideways === width > height).toBe(true);
      // The host's first measurement, before the sheet has reported its cover.
      stage.setViewport({ x: 0, y: 0, ...host }, host);
      flushSync();
      expect(saveEnabled()).toBe(false);
      stage.setViewport(inset, host);
      flushSync();
      expect(saveEnabled()).toBe(true);
    }
  });

  test('Save image saves the stage’s picture at the size chosen', async () => {
    await shell.open();
    await userEvent.click(button('Save image (PNG)'));
    await userEvent.click(button('Save at 3×'));
    await vi.waitFor(() => expect(snapshot.saveSnapshot).toHaveBeenCalledTimes(1));
    const [stage, , , options] = vi.mocked(snapshot.saveSnapshot).mock.calls[0]!;
    expect(stage.host).toBe(document.getElementById('viewport'));
    expect(stage.engine).toBe(shell.engine);
    expect(options).toEqual({ scale: 3 });
  });

  test('Full screen asks the stage for full screen, and the labels follow the stage', async () => {
    vi.spyOn(document, 'fullscreenEnabled', 'get').mockReturnValue(true);
    await shell.open();
    const stage = document.getElementById('viewport')!;
    stage.requestFullscreen = vi.fn(async () => {});
    await userEvent.click(button('Full screen'));
    expect(stage.requestFullscreen).toHaveBeenCalledTimes(1);

    vi.spyOn(document, 'fullscreenElement', 'get').mockReturnValue(stage);
    document.dispatchEvent(new Event('fullscreenchange'));
    await expect
      .element(page.getByRole('button', { name: 'Exit full screen' }).first())
      .toBeInTheDocument();
    expect(document.querySelector('.fullscreen-button')!.getAttribute('aria-label')).toBe(
      'Exit full screen',
    );
  });
});

describe('the data bar', () => {
  // The data lists are behind the masthead's one summary, at every width.
  const openData = () => userEvent.click(page.getByRole('button', { name: /^Subject / }));
  // An option is named by its name, then the note under it.
  const choose = (list: string, name: string) =>
    userEvent.click(
      page
        .getByRole('toolbar', { name: list, exact: true })
        .getByRole('button', { name: new RegExp(`^${name}( |$)`) }),
    );

  test('Colour lifts the paint, then chooses the colouring', async () => {
    await shell.open();
    const { world } = shell.app;
    expect(world!.view.current.paintLifted).toBe(false);
    await openData();
    await choose('Colour', 'T1 MRI');
    await vi.waitFor(() => expect(world!.view.current.surfaceColor).toBe('mri'));
    expect(world!.view.current.paintLifted).toBe(true);
  });

  test('Atlas runs the atlas choice, lifting the paint too', async () => {
    await shell.open();
    const { world } = shell.app;
    await openData();
    await choose('Atlas', 'HCP-MMP');
    await vi.waitFor(() => expect(world!.view.current.atlas).toBe('hcp-mmp'));
    expect(world!.view.current.paintLifted).toBe(true);
  });

  test('Internal anatomy chooses the detail level', async () => {
    await shell.open();
    const { world } = shell.app;
    const other = world!.engine.model.manifest.detail_levels.find(
      ({ id }) => id !== world!.view.current.detail,
    )!;
    await openData();
    // A detail level's name is followed by how precise it is.
    await userEvent.click(
      page
        .getByRole('toolbar', { name: 'Internal anatomy', exact: true })
        .getByRole('button', { name: atlasSwitchLabel(other.id, 'en'), exact: false }),
    );
    await vi.waitFor(() => expect(world!.view.current.detail).toBe(other.id));
  });

  test('the open data popover frames the anatomy beside it, as a stage popover does; not on a phone', async () => {
    await shell.open();
    const { stage } = shell.app;
    const summary = page.getByRole('button', { name: /^Subject / });
    await vi.waitFor(() => expect(stage.visibleRect).not.toBeNull());
    expect(stage.plateBand).toBe(0);
    await userEvent.click(summary);
    const popover = document.querySelector<HTMLElement>('.masthead-data')!;
    await Promise.all(popover.getAnimations().map((animation) => animation.finished));
    const host = document.getElementById('viewport')!.getBoundingClientRect();
    const band = popover.getBoundingClientRect().right - host.left + stage.gutter;
    await vi.waitFor(() => expect(Math.abs(stage.plateBand - band)).toBeLessThan(1));
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(stage.plateBand).toBe(0));
    await page.viewport(390, 844);
    await userEvent.click(summary);
    await expect.element(summary).toHaveAttribute('aria-expanded', 'true');
    expect(stage.plateBand).toBe(0);
  });

  test('the data popover and the settings panel are never open together', async () => {
    await shell.open();
    await page.viewport(390, 844);
    const summary = page.getByRole('button', { name: /^Subject / });
    await expect.element(summary).toBeVisible();
    await userEvent.click(summary);
    await expect.element(summary).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(button('More settings'));
    await expect.element(summary).toHaveAttribute('aria-expanded', 'false');
    await expect.element(button('More settings')).toHaveAttribute('aria-expanded', 'true');
    // A click with no pointer press or focus move before it, so only the shared state can close the panel.
    (summary.element() as HTMLElement).click();
    await expect.element(button('More settings')).toHaveAttribute('aria-expanded', 'false');
    await expect.element(summary).toHaveAttribute('aria-expanded', 'true');
  });

  test('the tract reference replaces the subject: its name alone, and no lists', async () => {
    await shell.open({ tractAnatomy: 'reference-subject' });
    shell.app.world!.excursions.chooseExplorer('diffusion');
    flushSync();
    const bar = document.querySelector<HTMLElement>('.data-bar')!;
    expect(bar.hasAttribute('data-reference')).toBe(true);
    expect(bar.textContent).toContain(tractCatalog('reference-subject').name.en);
    expect(page.getByRole('toolbar', { name: 'Atlas' }).elements()).toHaveLength(0);
  });
});

describe('after a failed start', () => {
  test('More settings is disabled and its panel is shut', async () => {
    await shell.open({ start: false });
    await userEvent.click(button('More settings'));
    await expect.element(button('More settings')).toHaveAttribute('aria-expanded', 'true');
    shell.app.fail(new Error('refused'), { text: 'This anatomy could not be opened.' });
    flushSync();
    await expect.element(button('More settings')).toBeDisabled();
    await expect.element(button('More settings')).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the dialogs', () => {
  test('Keyboard shortcuts opens from the menu and returns focus to More settings', async () => {
    await shell.open();
    await userEvent.click(button('More settings'));
    await userEvent.click(page.getByRole('button', { name: /Keyboard shortcuts/ }));
    const dialog = await dialogArrived('Keyboard shortcuts and gestures');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(shell.app.ports.shortcutsOpen()).toBe(true);
    expect(dialog.parentElement).toBe(shell.target);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await vi.waitFor(() => expect(document.activeElement).toBe(button('More settings').element()));
    expect(shell.app.ports.shortcutsOpen()).toBe(false);
  });

  test('the menu item opens it with the entry animation for a pointer and without it for the keyboard', async () => {
    await shell.open();
    const item = page.getByRole('button', { name: /Keyboard shortcuts/ });
    await userEvent.click(button('More settings'));
    await userEvent.click(item);
    const dialog = await dialogArrived('Keyboard shortcuts and gestures');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(dialog.hasAttribute('data-instant')).toBe(false);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(dialog.open).toBe(false));

    button('More settings').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(item).toBeVisible();
    item.element().focus();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(dialog.hasAttribute('data-instant')).toBe(true);
  });

  test('it is in the reader’s language', async () => {
    await shell.open();
    shell.app.chooseLanguage('fr');
    shell.app.ports.toggleShortcuts({ instant: true });
    const dialog = await dialogArrived(shortcuts.fr.title);
    await vi.waitFor(() => expect(dialog.open).toBe(true));
  });

  test('when the control that opened a dialog has gone, focus returns to More settings', async () => {
    await shell.open();
    const opener = page.getByRole('button', { name: 'Provenance' }).element() as HTMLElement;
    for (const [title, open] of [
      ['Provenance', () => userEvent.keyboard('{Enter}')],
      ['Keyboard shortcuts and gestures', async () => press('?')],
    ] as const) {
      opener.focus();
      await open();
      const dialog = await dialogArrived(title);
      await vi.waitFor(() => expect(dialog.open).toBe(true));
      // A phone hides the status bar, and the opener with it.
      await page.viewport(390, 844);
      await userEvent.keyboard('{Escape}');
      await vi.waitFor(() => expect(dialog.open).toBe(false));
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(button('More settings').element()),
      );
      await page.viewport(1280, 800);
    }
  });

  test('? opens it and ? closes it, with no animation', async () => {
    await shell.open();
    press('?');
    const dialog = await dialogArrived('Keyboard shortcuts and gestures');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(dialog.hasAttribute('data-instant')).toBe(true);
    press('?');
    flushSync();
    expect(dialog.open).toBe(false);
  });

  test('Provenance waits for the manifest in the phone menu, then opens from it and Escape returns to More settings', async () => {
    await shell.open({ start: false });
    await page.viewport(390, 844);
    await userEvent.click(button('More settings'));
    await expect.element(page.getByRole('button', { name: /Keyboard shortcuts/ })).toBeVisible();
    expect(page.getByRole('button', { name: 'Provenance' }).elements()).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    shell.close();

    await shell.open();
    await page.viewport(390, 844);
    await userEvent.click(button('More settings'));
    await userEvent.click(button('Provenance'));
    const dialog = await dialogArrived('Provenance');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(dialog.parentElement).toBe(shell.target);
    expect(dialog.textContent).toContain('Neuropsychological domains');
    expect(dialog.textContent).toContain(
      domainName(shell.app.world!.engine.model.domains!.domains[0]!, 'en'),
    );
    expect(dialog.hasAttribute('data-instant')).toBe(false);
    // The files it lists are the loaded anatomy's own manifest and the site's index.
    const hrefs = [...dialog.querySelectorAll('a')].map((link) => new URL(link.href).pathname);
    expect(hrefs).toContain(`${ASSET_BASE}models/cdmd/manifest.json`);
    expect(hrefs).toContain(`${ASSET_BASE}models/anatomies.json`);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await vi.waitFor(() => expect(document.activeElement).toBe(button('More settings').element()));
  });

  test('phone: Feedback opens from the menu as a dialog, sends the view on screen, and Escape returns to More settings', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: 'true' }), { status: 200 }));
    await shell.open();
    await page.viewport(390, 844);
    await userEvent.click(button('More settings'));
    await userEvent.click(button('Feedback'));
    const dialog = dialogNamed('Feedback');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    // The title takes focus, so the phone keyboard waits for the reader to pick a field.
    expect(document.activeElement).toBe(dialog.querySelector('h2'));
    await userEvent.fill(page.getByRole('textbox', { name: 'Your feedback' }), 'Hello');
    await userEvent.click(button('Send'));
    await expect
      .poll(() => dialog.querySelector('.feedback-said')?.textContent)
      .toBe('Thank you, your feedback was sent.');
    expect(document.activeElement).toBe(dialog.querySelector('.feedback-said'));
    // The masthead's star count asks GitHub through the same spy once the anatomy is up.
    const [, sent] = fetch.mock.calls.find(([url]) => url === RELAY)!;
    expect(JSON.parse(sent!.body as string).view).toBe(location.href);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await vi.waitFor(() => expect(document.activeElement).toBe(button('More settings').element()));
  });

  test('the tract reference has its own Provenance rows, from the Tracts panel’s links', async () => {
    await shell.open({ tractAnatomy: 'reference-subject' });
    shell.app.world!.excursions.chooseExplorer('diffusion');
    flushSync();
    await page.viewport(390, 844);
    await userEvent.click(button('More settings'));
    await userEvent.click(button('Provenance'));
    const dialog = await dialogArrived('Provenance');
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    const labels = [...dialog.querySelectorAll('dt')].map((term) => term.textContent);
    expect(labels).toEqual([provenance.en.tractReference, provenance.en.sources]);
    const links = [...dialog.querySelectorAll('dd a')].map((a) => a.textContent!.trim());
    expect(links).toHaveLength(2);
    expect(links[0]).toContain(tractCatalog('reference-subject').text.en.source);
    expect(links[1]).toContain(t('en', 'diffusion').outlineProvenance);
    // The dataset's source, and the brain outline's provenance file (data/diffusion-cdmd.yaml).
    expect([...dialog.querySelectorAll('dd a')].map((a) => (a as HTMLAnchorElement).href)).toEqual([
      'https://doi.org/10.6084/m9.figshare.c.5315474.v1',
      new URL(`${ASSET_BASE}diffusion/cdmd-sub-013/brain-outline.json`, location.href).href,
    ]);
  });
});

describe('References for this view', () => {
  /** What the region last told the reference list is on screen. */
  const onScreen = () => vi.mocked(citations.viewCitations).mock.lastCall![1];
  const openProvenance = async () => {
    references.anyWork = true;
    vi.mocked(citations.viewCitations).mockClear();
    await userEvent.click(page.getByRole('button', { name: 'Provenance' }));
    await dialogArrived('Provenance');
    // The list reads the view once the reference library has arrived.
    await expect.poll(() => vi.mocked(citations.viewCitations).mock.lastCall).toBeDefined();
  };

  test('SHARE-4 SHARE-6 the tracts are cited while streamlines are drawn, in any tab, and not once cleared', async () => {
    await shell.open();
    const { engine, excursions } = shell.app.world!;
    const source = tractCatalog(engine.tracts.anatomy).source;
    await openProvenance();
    expect(onScreen().tracts).toBeNull();
    // A bundle drawn alone outside Tracts, as a lesion's crossing is, with Keep tracts off.
    expect(shell.app.world!.view.current.keepTracts).toBe(false);
    await engine.tracts.showLandmarkTract('arcuate-left');
    await expect.poll(() => onScreen().tracts?.source).toBe(source);
    engine.tracts.clearLandmarkTract();
    await expect.poll(() => onScreen().tracts).toBeNull();
    // Tracts in front, then every bundle cleared.
    excursions.chooseExplorer('diffusion');
    await expect.poll(() => onScreen().tracts?.source).toBe(source);
    const ids = engine.tracts.snapshot().map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(1);
    expect(onScreen().tracts!.bundles).toEqual(ids);
    engine.tracts.setVisible(ids[0]!, false);
    await expect.poll(() => onScreen().tracts!.bundles).toEqual(ids.slice(1));
    for (const id of ids) engine.tracts.setVisible(id, false);
    await expect.poll(() => onScreen().tracts).toBeNull();
  });

  test('SHARE-4 the tracts an exploded brain hides are cited while the Linked MRI draws them', async () => {
    await shell.open();
    const { engine, excursions } = shell.app.world!;
    const source = tractCatalog(engine.tracts.anatomy).source;
    const mriOpen = vi.spyOn(shell.app.ports, 'mriOpen').mockReturnValue(true);
    excursions.chooseExplorer('diffusion');
    await openProvenance();
    await expect.poll(() => onScreen().tracts?.source).toBe(source);
    engine.model.setExploded(true);
    await expect.poll(() => engine.tracts.streamlinesVisible).toBe(false);
    expect(onScreen().tracts?.source).toBe(source);
    mriOpen.mockReturnValue(false);
    engine.model.setExploded(false);
    engine.model.setExploded(true);
    await expect.poll(() => onScreen().tracts).toBeNull();
  });

  test('SHARE-4 a lesion’s bundle, or a tour landmark’s, is cited alone', async () => {
    await shell.open({
      tractBundles: tractCatalog('cdmd').bundles.map(({ id, name, initial }) => ({
        id,
        name,
        initial,
      })),
    });
    const { excursions, lesion } = shell.app.world!;
    const drawn = () => onScreen().tracts?.bundles;
    excursions.chooseExplorer('diffusion');
    await openProvenance();
    await expect.poll(() => drawn()?.length).toBeGreaterThan(1);
    lesion.place([-20, -20, 20]);
    lesion.showTract('slf1-left');
    await expect.poll(drawn).toEqual(['slf1-left']);
    lesion.clearTract();
    await expect.poll(() => drawn()?.length).toBeGreaterThan(1);
    excursions.chooseExplorer('circuits');
    await excursions.openCircuit('corticospinal');
    await excursions.openLessonStep(0);
    await expect.poll(drawn).toEqual(['cst-left']);
  });

  test('SHARE-4 the open cut and the paint are read with the view', async () => {
    await shell.open();
    const { engine } = shell.app.world!;
    await openProvenance();
    expect(onScreen()).toMatchObject({ cut: 'off', paint: null });
    await engine.sections.setMode('coronal');
    await expect.poll(() => onScreen().cut).toBe('coronal');
  });

  test('SHARE-3 the border atlas is cited over the subject, not over another subject’s tract reference', async () => {
    // The fixture publishes no borders; HCP-MMP's over Destrieux, for this case alone.
    const file = { file: 'borders.bin', vertex_count: 1 };
    manifest.atlas_borders = {
      label: 'Atlas borders',
      method: '',
      encoding: { classes: 4, bits: '' },
      files: { destrieux: { 'hcp-mmp': file } },
      validation: { largest_chord_offset_mm: 0 },
    };
    try {
      await shell.open({ tractAnatomy: 'reference-subject' });
      const world = shell.app.world!;
      await world.commands.chooseAtlasBorders('hcp-mmp');
      expect(world.view.current.atlasBorders).toBe('hcp-mmp');
      await openProvenance();
      expect(onScreen().atlasBorders).toBe('hcp-mmp');
      world.excursions.chooseExplorer('diffusion');
      await expect.poll(() => onScreen().atlasBorders).toBeNull();
    } finally {
      delete manifest.atlas_borders;
    }
  });

  test('SHARE-4 the open tour’s references are cited, and not once Circuits is left', async () => {
    await shell.open();
    const { circuits, excursions } = shell.app.world!;
    excursions.chooseExplorer('circuits');
    await excursions.openCircuit('vision');
    await openProvenance();
    const cited = circuits.get('vision').references.map(circuits.reference);
    expect(cited.length).toBeGreaterThan(0);
    expect(onScreen().tour).toEqual(cited);
    excursions.chooseExplorer('anatomy');
    await expect.poll(() => onScreen().tour).toBeNull();
  });

  test('a placed coordinate is read with its template, and as reported while its report is in front', async () => {
    await shell.open();
    const { anatomy, excursions, lesion } = shell.app.world!;
    await openProvenance();
    expect(onScreen().coordinate).toBeNull();
    lesion.placeCoordinate({ entered: [-42, 22, 6], space: 'spm12' }, [-40, 20, 7], 5);
    await expect.poll(() => onScreen().coordinate).toEqual({ space: 'spm12', reported: true });
    // A selected region takes the report's place; the sphere stays on the brain.
    anatomy.selectRegion('destrieux:left:1');
    await expect.poll(() => onScreen().coordinate).toEqual({ space: 'spm12', reported: false });
    anatomy.selectRegion(null);
    await expect.poll(() => onScreen().coordinate?.reported).toBe(true);
    excursions.chooseExplorer('circuits');
    await expect.poll(() => onScreen().coordinate?.reported).toBe(false);
    lesion.remove();
    await expect.poll(() => onScreen().coordinate).toBeNull();
  });

  test('an overlay is read with its template while it is drawn', async () => {
    await shell.open();
    const { userMap } = shell.app.world!;
    void userMap.add(new File(['map'], 'zstat.nii'), 'spm12');
    const [slot] = shell.engine.userMap.maps;
    await expect.poll(() => slot!.loading).toBe(true);
    slot!.settle({
      shape: [2, 2, 2],
      voxelMm: [2, 2, 2],
      range: [0, 1],
      // A mask is drawn at once; any other map waits for a threshold.
      binary: true,
      intent: 5,
      description: '',
      volumes: 1,
      secondsPerVolume: null,
      cortexCovered: 1,
    });
    await expect.poll(() => userMap.drawn).toBe(true);
    await openProvenance();
    expect(onScreen().overlays).toEqual(['spm12']);
    userMap.maps[0]!.setShown(false);
    await expect.poll(() => onScreen().overlays).toEqual([]);
  });

  test('SHARE-4 a disorder’s studies are cited while its paint is drawn', async () => {
    await shell.open();
    const { engine, excursions, session } = shell.app.world!;
    Object.assign(engine.model, { disorders: disordersFile });
    await excursions.showDisorder('schizophrenia');
    await openProvenance();
    expect(onScreen().disorder).toEqual(
      disordersFile.disorders.find(({ id }) => id === 'schizophrenia'),
    );
    session.liftPaint();
    await expect.poll(() => onScreen().disorder).toBeNull();
  });
});

describe('Copy link to this view', () => {
  test('copies the view on screen at once, not the address the link writer has yet to update', async () => {
    await shell.open();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const { anatomy, link } = shell.app.world!;
    anatomy.setCortexOpacity(0.5);
    flushSync();
    // The writer's delayed write has not come yet.
    link.cancel();
    expect(location.hash).not.toContain('opacity');
    await userEvent.click(button('Share this view'));
    // Synchronous, so no pointer round trip lets the writer's own delayed write come first.
    (button('Copy link to this view').element() as HTMLElement).click();
    expect(write).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('opacity=0.5'));
  });

  test('leaves the address of a link still being applied as it is', async () => {
    await shell.open();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const { anatomy, link } = shell.app.world!;
    const before = location.href;
    link.hold(() => true);
    anatomy.setHemisphere('left');
    flushSync();
    await userEvent.click(button('Share this view'));
    await userEvent.click(button('Copy link to this view'));
    expect(write).toHaveBeenCalledExactlyOnceWith(before);
    expect(location.href).toBe(before);
  });
});
