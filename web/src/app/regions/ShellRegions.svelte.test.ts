// The regions mounted together over the fake engine: what the shell hands every region (the one tooltip, the
// stage status in the stage, the dialogs at the app root) and that every port is registered once it has started.
import '../../styles/index.css';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createShell } from './shell-test-support.ts';

vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const shell = createShell();
afterEach(() => shell.close());

const dialogs = () => [...document.querySelectorAll<HTMLDialogElement>('dialog')];
const titleOf = (dialog: HTMLDialogElement) => dialog.querySelector('h2')?.textContent;

/** Tabs until `target` has focus, as a keyboard reader reaches it. */
async function tabTo(target: Element) {
  for (let step = 0; document.activeElement !== target && step < 200; step++) {
    await userEvent.tab();
  }
  expect(document.activeElement).toBe(target);
}

/** Sentences of one task are read together; a later step of the start is a task of its own. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

describe('the stage status', () => {
  test('is in the stage landmark from the first moment: the download, then nothing once ready', async () => {
    await shell.open({ start: false });
    const main = document.querySelector('main#viewport')!;
    shell.app.session.setProgress({ loaded: 34, total: 100 });
    flushSync();
    expect(main.querySelector('progress')!.value).toBe(34);
    expect(shell.announcer.textContent).toBe('Loading anatomy…');

    await nextTask();
    shell.app.session.setLoaded();
    flushSync();
    expect(main.querySelector('progress')).toBeNull();
    await vi.waitFor(() => expect(shell.announcer.textContent).toBe('Anatomy loaded.'));
  });

  test('says a failed start, from the app’s failure, in the stage', async () => {
    await shell.open({ start: false });
    await nextTask();
    shell.app.fail(new Error('refused'), { text: 'This anatomy could not be opened.' });
    flushSync();
    const main = document.querySelector('main#viewport')!;
    expect(main.textContent).toContain('This anatomy could not be opened.');
    await vi.waitFor(() =>
      expect(shell.announcer.textContent).toBe('This anatomy could not be opened.'),
    );
  });
});

describe('the one tooltip', () => {
  test('detail navigation puts keyboard hints above the bar, clear of the region title', async () => {
    await shell.open();
    shell.engine.emit('pick', { id: 'learning:left:hippocampus', point: null });
    flushSync();
    await userEvent.tab();
    const bar = document.querySelector<HTMLElement>('.detail-location')!;
    const triggers = [...bar.querySelectorAll<HTMLElement>('[data-tooltip]')];
    expect(triggers).not.toHaveLength(0);
    for (const trigger of triggers) {
      trigger.focus();
      const tip = page.getByRole('tooltip');
      const key = trigger.getAttribute('aria-keyshortcuts') ?? '';
      await expect.element(tip).toHaveTextContent(trigger.dataset.tooltip! + key);
      await vi.waitFor(() => {
        const box = tip.element().getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.bottom).toBeLessThanOrEqual(bar.getBoundingClientRect().top);
      });
    }
  });

  test('serves the masthead by keyboard focus, and a control of the panels', async () => {
    await shell.open();
    await tabTo(page.getByRole('button', { name: 'More settings' }).element());
    await expect.element(page.getByRole('tooltip')).toHaveTextContent('More settings');
    expect(page.getByRole('tooltip').elements()).toHaveLength(1);

    const panelControl = [
      ...document.querySelectorAll<HTMLElement>('#workspace-panel [data-tooltip]'),
    ].find((control) => control.checkVisibility())!;
    // Keyboard modality, then focus on a control of the panels.
    await userEvent.tab();
    panelControl.focus();
    await expect
      .element(page.getByRole('tooltip'))
      .toHaveTextContent(panelControl.dataset.tooltip!);
    expect(page.getByRole('tooltip').elements()).toHaveLength(1);
  });
});

describe('the one tooltip, when its trigger goes', () => {
  test('a focused trigger that removes itself takes its tooltip with it', async () => {
    await shell.open();
    shell.engine.emit('pick', { id: 'destrieux:left:30', point: null });
    flushSync();
    const clear = document.querySelector<HTMLElement>('.region-detail .selection-clear')!;
    await userEvent.tab();
    clear.focus();
    await expect.element(page.getByRole('tooltip')).toHaveTextContent(clear.dataset.tooltip!);
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(clear.isConnected).toBe(false));
    await vi.waitFor(() => expect(page.getByRole('tooltip').elements()).toHaveLength(0));
  });
});

describe('the dialogs', () => {
  test('the native dialogs are children of the app root, and an open one makes the regions inert', async () => {
    await shell.open();
    // The others join when first asked for; MastheadRegion's tests open them.
    expect(dialogs().map(titleOf)).toEqual(['Feedback']);
    shell.app.ports.toggleShortcuts({ instant: true });
    await vi.waitFor(() => expect(dialogs().some((dialog) => dialog.open)).toBe(true));
    for (const dialog of dialogs()) expect(dialog.parentElement).toBe(shell.target);
    const open = dialogs().find((dialog) => dialog.open)!;
    expect(titleOf(open)).toBe('Keyboard shortcuts and gestures');
    expect(open.matches(':modal')).toBe(true);
    // The dialog's own header is not a second banner.
    expect(page.getByRole('banner').elements()).toHaveLength(1);
    const more = page.getByRole('button', { name: 'More settings' }).element() as HTMLElement;
    more.focus();
    expect(document.activeElement).not.toBe(more);
  });
});

describe('the ports', () => {
  test('every command reaches a region once the app has started, and every question is answered by one', async () => {
    await shell.open();
    const { ports } = shell.app;
    const { world } = shell.app;
    // The controllers open the Linked MRI once the scan has loaded.
    await shell.engine.sections.load();
    const commands: [string, unknown[]][] = [
      ['showDetail', []],
      ['showDetailInPlace', []],
      ['showList', []],
      ['revealOnSelect', ['destrieux:left:30']],
      ['back', []],
      ['focusSearch', ['anatomy']],
      ['walkTree', [1]],
      ['openFunction', [world!.engine.model.domains!.domains[0]!.id]],
      ['openDeficit', [world!.clinical.grouped('', 'en')[0]!.deficits[0]!.id]],
      ['openLessonMri', []],
      ['showMri', [{}]],
      ['openPreparedPlane', ['axial', () => true]],
      ['closeMpr', []],
      ['openMpr', [{ instant: true }]],
      ['openLinkedMri', [{ instant: true }]],
      ['toggleShortcuts', [{ instant: true }]],
    ];
    for (const [name, args] of commands) {
      let outcome: unknown;
      try {
        outcome = (ports as unknown as Record<string, (...args: unknown[]) => unknown>)[name]!(
          ...args,
        );
      } catch (error) {
        // What the command does with these arguments is its feature's own rule.
        expect((error as Error).message, name).not.toMatch(/not mounted/);
      }
      await Promise.resolve(outcome).catch((error: Error) =>
        expect(error.message, name).not.toMatch(/not mounted/),
      );
    }
    await vi.waitFor(() => expect(ports.shortcutsOpen()).toBe(true));
    // The docked Linked MRI is open but holds no keys: the shortcuts dialog has focus.
    await vi.waitFor(() => expect(shell.target.querySelector(':scope > .mpr-dock')).not.toBeNull());
    expect(ports.mprOpen()).toBe(false);
  });

  test('the opt-in stage tour follows a pick, leaves it open and hands focus to More settings', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', firstVisit: true });
    const expanded = [...shell.app.session.state.expanded];
    const card = () => document.querySelector<HTMLElement>('.driver-popover');
    const title = () => card()?.querySelector('.driver-popover-title')!.textContent;
    const next = () =>
      card()!.querySelector<HTMLButtonElement>('.driver-popover-next-btn')!.click();
    expect(card()).toBeNull();
    const invitation = page.getByRole('button', { name: 'Take the tour' });
    await invitation.click();
    await vi.waitFor(() => expect(title()).toBe('Welcome to Planum'));
    await expect.element(invitation).not.toBeInTheDocument();
    expect(location.hash).toContain('atlas=destrieux');
    next();
    expect(title()).toBe('Choose a region');
    // A click on the brain opens the region, and with it its group in the tree; the tour hears the
    // pick and moves on to the region's detail.
    shell.engine.emit('pick', { id: 'destrieux:left:30', point: null });
    const { name } = shell.app.world!.catalog.label('destrieux:left:30');
    await vi.waitFor(() => expect(title()).toBe(name), { timeout: 3000 });
    expect(location.hash).toContain('region=destrieux:left:30');
    card()!.querySelector<HTMLButtonElement>('.driver-popover-close-btn')!.click();
    expect(card()).toBeNull();
    expect(location.hash).toContain('region=destrieux:left:30');
    expect(location.hash).not.toContain('focus=1');
    expect(shell.app.session.state.expanded.size).toBeGreaterThan(expanded.length);
    expect(document.activeElement).toBe(
      page.getByRole('button', { name: 'More settings' }).element(),
    );
  });

  test('both hands-on stops work from the keyboard with single keys off', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', firstVisit: true });
    shell.app.keyPreference.set(false);
    await page.getByRole('button', { name: 'Take the tour' }).click();
    const turn = page.getByRole('button', { name: 'Use arrow keys' });
    await expect.element(turn).toBeVisible();
    await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}');
    await expect.element(turn).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(shell.engine.canvas);
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(page.getByRole('heading', { name: 'Choose a region' })).toBeVisible();
    await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}');
    await expect.element(page.getByRole('button', { name: 'Search regions' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const field = page.getByRole('combobox', { name: 'Search regions' });
    await expect.element(field).toHaveFocus();
    await field.fill('right hippocampus');
    await userEvent.keyboard('{Enter}');
    const title = () => document.querySelector('.driver-popover-title')?.textContent;
    await vi.waitFor(() => expect(title()).toBe('Hippocampal formation'), { timeout: 3000 });
    const selected = () => shell.engine.model.state.selectedRegion?.id;
    expect(selected()).toBe('learning:right:hippocampus');
    await page.getByRole('button', { name: 'Close the tour' }).click();
    expect(selected()).toBe('learning:right:hippocampus');
  });

  test('declining the tour invitation hides it for good and hands focus to the tab in front', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', firstVisit: true });
    const invitation = page.getByRole('button', { name: 'Take the tour' });
    await expect.element(invitation).toBeInTheDocument();
    const decline = page.getByRole('button', { name: 'Dismiss the tour' });
    (decline.element() as HTMLButtonElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(invitation).not.toBeInTheDocument();
    expect(document.querySelector('.driver-popover')).toBeNull();
    expect(localStorage.getItem('planum.guide')).toBe('seen');
    expect(document.activeElement?.getAttribute('role')).toBe('tab');
  });

  test('the NextBrain tip reaches a returning reader once the drag hint retires, and its × keeps it away for good (STAGE-91)', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', detailTip: true });
    const tip = page.getByRole('button', { name: 'Switch to NextBrain' });
    expect(page.getByRole('button', { name: 'Take the tour' }).elements()).toHaveLength(0);
    expect(tip.elements()).toHaveLength(0);
    shell.app.stage.retireHint();
    await expect.element(tip).toBeInTheDocument();
    const dismiss = page.getByRole('button', { name: 'Dismiss the tip' });
    (dismiss.element() as HTMLButtonElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(tip).not.toBeInTheDocument();
    expect(shell.engine.model.settings.detail).toBe('learning');
    expect(localStorage.getItem('planum.detail-tip')).toBe('dismissed');
    expect(document.activeElement?.getAttribute('role')).toBe('tab');
  });

  test('the NextBrain tip switches the internal anatomy, and NextBrain chosen elsewhere retires it too (STAGE-91)', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', detailTip: true });
    shell.app.stage.retireHint();
    await page.getByRole('button', { name: 'Switch to NextBrain' }).click();
    await vi.waitFor(() => expect(shell.engine.model.settings.detail).toBe('nextbrain'));
    expect(localStorage.getItem('planum.detail-tip')).toBe('dismissed');
    shell.close();

    await shell.open({ hash: '#anatomy=cdmd&lang=en', detailTip: true });
    shell.app.stage.retireHint();
    const tip = page.getByRole('button', { name: 'Switch to NextBrain' });
    await expect.element(tip).toBeInTheDocument();
    await shell.app.world!.commands.chooseDetail('nextbrain');
    await expect.element(tip).not.toBeInTheDocument();
    expect(localStorage.getItem('planum.detail-tip')).toBe('dismissed');
  });

  test('the NextBrain tip waits for the drag hint and the tour invitation, and steps aside during the tour (STAGE-91)', async () => {
    await shell.open({ hash: '#anatomy=cdmd&lang=en', firstVisit: true, detailTip: true });
    const tip = page.getByRole('button', { name: 'Switch to NextBrain' });
    const invitation = page.getByRole('button', { name: 'Take the tour' });
    await expect.element(invitation).toBeInTheDocument();
    expect(tip.elements()).toHaveLength(0);
    shell.app.stage.retireHint();
    flushSync();
    expect(tip.elements()).toHaveLength(0);
    await invitation.click();
    await vi.waitFor(() => expect(document.querySelector('.driver-popover')).not.toBeNull());
    expect(tip.elements()).toHaveLength(0);
    document.querySelector<HTMLButtonElement>('.driver-popover-close-btn')!.click();
    await expect.element(tip).toBeInTheDocument();
  });

  test('kept tracts stay drawn on Functions, and letting them go gives the cortex back', async () => {
    await shell.open();
    const { engine } = shell;
    await page.getByRole('tab', { name: 'Tracts' }).click();
    await vi.waitFor(() => expect(engine.tracts.streamlinesVisible).toBe(true));
    await page.getByText('Tract display').click();
    const keep = page.getByRole('checkbox', { name: 'Keep tracts on other tabs' });
    await expect.element(keep).not.toBeChecked();
    await keep.click();
    await expect.element(keep).toBeChecked();
    await page.getByRole('tab', { name: 'Functions' }).click();
    expect(engine.tracts.streamlinesVisible).toBe(true);
    expect(engine.model.settings.cortexOpacity).toBe(engine.tracts.defaultOpacity);
    await page.getByRole('tab', { name: 'Tracts' }).click();
    await keep.click();
    await page.getByRole('tab', { name: 'Functions' }).click();
    expect(engine.tracts.streamlinesVisible).toBe(false);
    expect(engine.model.settings.cortexOpacity).toBe(1);
  });

  test('focusInDetail answers true in a region’s detail', async () => {
    await shell.open();
    expect(shell.app.ports.focusInDetail()).toBe(false);
    shell.engine.emit('pick', { id: 'destrieux:left:30', point: null });
    flushSync();
    page.getByRole('button', { name: 'Focus', exact: true }).element().focus();
    expect(shell.app.ports.focusInDetail()).toBe(true);
  });

  test('a selected cortical region shows a swatch for the lobe colouring', async () => {
    await shell.open({ hash: '#colors=lobe' });
    shell.engine.emit('pick', { id: 'destrieux:left:30', point: null });
    flushSync();
    const swatch = () => document.querySelector('.region-name .network-swatch');
    expect(swatch()).not.toBeNull();
    shell.engine.model.setSurfaceColor('tissue');
    flushSync();
    expect(swatch()).toBeNull();
  });

  test('closing the app withdraws them', async () => {
    await shell.open();
    const { ports } = shell.app;
    ports.toggleShortcuts({ instant: true });
    await vi.waitFor(() => expect(ports.shortcutsOpen()).toBe(true));
    shell.close();
    expect(() => ports.toggleShortcuts({ instant: true })).toThrow(/not mounted/);
    expect(ports.shortcutsOpen()).toBe(false);
  });
});
