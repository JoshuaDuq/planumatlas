// The masthead against the APG Disclosure and Radio Group tables, as behaviour in a real browser.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { PREF_KEYS } from '../../lib/state/prefs.ts';
import { expectAxeClean, expectAxeCleanOnce, withMedia } from '../../lib/ui/a11y-test-support.ts';
import Fixture from './masthead-test-support.svelte';

const button = (name: string) => page.getByRole('button', { name, exact: true });
const radio = (name: string) => page.getByRole('radio', { name, exact: true });
const el = (locator: { element(): Element }) => locator.element() as HTMLElement;
// test/browser-setup.ts keeps GitHub unreachable, so the star count is unknown unless a test gives one.
const STAR = 'Star Planum on GitHub (opens in a new tab)';
const more = () => button('More settings');
const panelOpen = () => el(more()).getAttribute('aria-expanded') === 'true';
const announced = () => document.getElementById('announcer')!.textContent;
const nameOf = (element: Element) =>
  element.getAttribute('aria-label') ?? element.textContent!.replace(/\s+/g, ' ').trim();
const checkedNames = () =>
  [...document.querySelectorAll('[role=radio][aria-checked=true]')].map(nameOf);

/** A refused copy opens a dialog whose read-only field holds the payload, focused and selected. */
async function expectManualCopy(heading: string, text: string) {
  await expect.element(page.getByRole('dialog', { name: heading })).toBeVisible();
  const field = page
    .getByRole('textbox', { name: 'Copy the selected text using your device’s copy command.' })
    .element() as HTMLTextAreaElement;
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe(text);
  await expect.poll(() => document.activeElement).toBe(field);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, text.length]);
}

async function open() {
  await more().click();
  await expect.element(page.getByRole('radiogroup', { name: 'Language' })).toBeVisible();
}

// Vitest runs the page in an iframe without allowfullscreen, where the API reports itself off.
const setFullscreenEnabled = (value: boolean) =>
  Object.defineProperty(document, 'fullscreenEnabled', { value, configurable: true });

beforeEach(async () => {
  setFullscreenEnabled(true);
  await page.viewport(1280, 800);
});

afterEach(() => {
  cleanup();
  delete (document as { fullscreenEnabled?: boolean }).fullscreenEnabled;
  delete document.documentElement.dataset.singleKeys;
});

describe('Masthead', () => {
  test('the skip link is the first Tab stop and hands the model its focus', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await userEvent.keyboard('{Tab}');
    const skip = page.getByRole('link', { name: 'Skip to model' });
    expect(document.activeElement).toBe(el(skip));
    expect(el(skip).getAttribute('href')).toBe('#viewport');
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['skip']);
    expect(location.hash).toBe('');
  });

  test('names: a banner, the Planum h1, three named icon buttons with matching tooltips', async () => {
    await render(Fixture);
    await expect.element(page.getByRole('banner')).toBeVisible();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Planum' })).toBeVisible();
    for (const name of ['Full screen', 'Save image (PNG)', 'Share this view', 'More settings']) {
      const control = el(button(name));
      expect(control.dataset.tooltip).toBe(name);
      expect(control.hasAttribute('title')).toBe(false);
      expect(control.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    }
  });

  test('the mark starts over, once the anatomy is on screen, and leaves the heading its name', async () => {
    const calls: string[] = [];
    const { rerender } = await render(Fixture, { calls, ready: false });
    const home = page.getByRole('button', { name: 'Planum: start over', exact: true });
    expect(el(home).hasAttribute('disabled')).toBe(true);
    await rerender({ calls, ready: true });
    // The heading keeps its own name; the button lies over it and the mark.
    await expect.element(page.getByRole('heading', { level: 1, name: 'Planum' })).toBeVisible();
    await userEvent.click(home);
    expect(calls).toEqual(['start over']);
  });

  test('Full screen and Save image are disabled until the anatomy is on screen; ⋯ is not', async () => {
    await render(Fixture, { ready: false });
    expect(el(button('Full screen')).hasAttribute('disabled')).toBe(true);
    expect(el(button('Save image (PNG)')).hasAttribute('disabled')).toBe(true);
    expect(el(more()).hasAttribute('disabled')).toBe(false);
  });

  test('FIG-5 Save image and its commands wait for the stage’s measurement; Full screen does not', async () => {
    const copyImage = async () => new Blob();
    const { rerender } = await render(Fixture, { snapshotReady: false, copyImage });
    expect(el(button('Full screen')).hasAttribute('disabled')).toBe(false);
    expect(el(button('Save image (PNG)')).hasAttribute('disabled')).toBe(true);
    await rerender({ snapshotReady: true, copyImage });
    await userEvent.click(button('Save image (PNG)'));
    const items = () => [
      ...document.querySelectorAll<HTMLButtonElement>('.masthead-menu .menu-item'),
    ];
    expect(items().map((item) => [nameOf(item), item.disabled])).toEqual([
      ['Save at 2×', false],
      ['Save at 3×', false],
      ['Copy image', false],
    ]);
    // A measurement lost with the menu open leaves its commands there, unusable.
    await rerender({ snapshotReady: false, copyImage });
    expect(items().map((item) => item.disabled)).toEqual([true, true, true]);
  });

  test('the masthead is a region whose controls keep their own keys', async () => {
    await render(Fixture);
    await open();
    expect(document.querySelector('header')!.hasAttribute('data-own-keys')).toBe(true);
    for (const control of document.querySelectorAll(
      'header .icon-button, .settings-menu .menu-item, .settings-menu [role=radio]',
    )) {
      expect(control.closest('[data-own-keys]'), control.outerHTML).not.toBeNull();
    }
  });

  test('text at 200 % stays inside the skip link and the radios (WCAG 1.4.4, 1.4.12)', async () => {
    await render(Fixture);
    await open();
    document.documentElement.style.fontSize = '200%';
    const spacing = document.head.appendChild(document.createElement('style'));
    spacing.textContent =
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
    try {
      el(page.getByRole('link', { name: 'Skip to model' })).focus();
      const spilling = [
        ...document.querySelectorAll<HTMLElement>('.skip-link, .settings-menu [role=radio]'),
      ].filter((control) => {
        const text = document.createRange();
        text.selectNodeContents(control);
        const box = control.getBoundingClientRect();
        const inner = text.getBoundingClientRect();
        return inner.height > box.height + 0.5;
      });
      expect(spilling.map((control) => control.outerHTML)).toEqual([]);
    } finally {
      spacing.remove();
      document.documentElement.style.fontSize = '';
    }
  });

  test('MAST-53 Full screen only emits; Save image is a menu of 2× and 3×, each emitting its scale', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await button('Full screen').click();
    const save = el(button('Save image (PNG)'));
    await userEvent.click(save);
    expect(save.getAttribute('aria-expanded')).toBe('true');
    expect(save.hasAttribute('aria-haspopup')).toBe(false);
    // Without an image to copy, no Copy image.
    const items = [...document.querySelectorAll('.masthead-menu .menu-item')].map(nameOf);
    expect(items).toEqual(['Save at 2×', 'Save at 3×']);
    await userEvent.click(button('Save at 3×'));
    expect(calls).toEqual(['fullscreen', 'snapshot:3']);
    // The command closes the menu and gives focus back to its trigger.
    await expect.poll(() => save.getAttribute('aria-expanded')).toBe('false');
    await expect.poll(() => document.activeElement).toBe(save);
    await userEvent.click(save);
    await userEvent.click(button('Save at 2×'));
    expect(calls).toEqual(['fullscreen', 'snapshot:3', 'snapshot:2']);
  });

  test('MAST-53 Copy image hands the clipboard the PNG inside the press, and shows and says so', async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    let draw!: (image: Blob) => void;
    const copyImage = vi.fn(() => new Promise<Blob>((drawn) => (draw = drawn)));
    const items: ClipboardItem[] = [];
    // As a browser does: the write settles once the image it was handed has.
    const write = vi
      .spyOn(navigator.clipboard, 'write')
      .mockImplementation(async (written: ClipboardItems) => {
        items.push(...written);
        await written[0]!.getType('image/png');
      });
    const said = () => document.querySelector('.link-said')?.textContent!.trim() ?? null;
    try {
      await render(Fixture, { copyImage });
      await userEvent.click(button('Save image (PNG)'));
      await userEvent.click(button('Copy image'));
      // Asked for while the image is still being drawn: Safari takes only a write begun in the press.
      expect(write).toHaveBeenCalledOnce();
      expect(items.map((item) => item.types)).toEqual([['image/png']]);
      expect(said()).toBeNull();
      draw(png);
      await expect.poll(said).toBe('Image copied');
      expect((await items[0]!.getType('image/png')).size).toBe(png.size);
      expect(announced()).toBe('Image copied');
      // The Share control's check is for a copied link, not an image.
      expect(el(button('Share this view')).hasAttribute('data-copied')).toBe(false);
    } finally {
      write.mockRestore();
    }
  });

  test('MAST-52 Copy link copies the address and shows and says so; a refusal offers the address to copy by hand', async () => {
    history.replaceState(null, '', `${location.pathname}#atlas=aseg&view=left`);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const said = () => document.querySelector('.link-said')?.textContent!.trim() ?? null;
    const share = () => el(button('Share this view'));
    const copyLink = async () => {
      await userEvent.click(share());
      await userEvent.click(button('Copy link to this view'));
    };
    try {
      await render(Fixture);
      expect(share().dataset.tooltip).toBe('Share this view');
      expect(said()).toBeNull();
      await copyLink();
      await expect.poll(said).toBe('Link copied');
      expect(write).toHaveBeenCalledExactlyOnceWith(location.href);
      expect(write.mock.calls[0]![0]).toMatch(/#atlas=aseg&view=left$/);
      expect(announced()).toBe('Link copied');
      expect(share().hasAttribute('data-copied')).toBe(true);

      const refusal = new DOMException('Write permission denied.', 'NotAllowedError');
      write.mockRejectedValueOnce(refusal);
      await copyLink();
      await expectManualCopy('Could not copy the link', location.href);
      expect(said()).toBeNull();
      expect(announced()).toBe('Could not copy the link');
      expect(share().hasAttribute('data-copied')).toBe(false);
      expect(logged).toHaveBeenCalledExactlyOnceWith(refusal);
      await userEvent.keyboard('{Escape}');
      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(share());
    } finally {
      write.mockRestore();
      logged.mockRestore();
      history.replaceState(null, '', location.pathname);
    }
  });

  test('MAST-52 Share offers the link and the embed code; Copy embed code copies the frame and says so', async () => {
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const said = () => document.querySelector('.link-said')?.textContent!.trim() ?? null;
    try {
      await render(Fixture);
      const share = el(button('Share this view'));
      await userEvent.click(share);
      expect(share.getAttribute('aria-expanded')).toBe('true');
      expect([...document.querySelectorAll('.masthead-menu .menu-item')].map(nameOf)).toEqual([
        'Copy link to this view',
        'Copy embed code',
      ]);
      await userEvent.click(button('Copy embed code'));
      await expect.poll(said).toBe('Embed code copied');
      expect(write).toHaveBeenCalledExactlyOnceWith(`<iframe src="${location.href}"></iframe>`);
      expect(announced()).toBe('Embed code copied');
      expect(share.hasAttribute('data-copied')).toBe(true);
      await expect.poll(() => document.activeElement).toBe(share);

      write.mockRejectedValueOnce(new DOMException('Write permission denied.', 'NotAllowedError'));
      await userEvent.click(share);
      await userEvent.click(button('Copy embed code'));
      await expectManualCopy(
        'Could not copy the embed code',
        `<iframe src="${location.href}"></iframe>`,
      );
      expect(said()).toBeNull();
      expect(announced()).toBe('Could not copy the embed code');
      await userEvent.keyboard('{Escape}');
      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(share);
    } finally {
      write.mockRestore();
      logged.mockRestore();
    }
  });

  test('without document.fullscreenEnabled neither Full screen control is offered', async () => {
    setFullscreenEnabled(false);
    await render(Fixture);
    await open();
    expect(page.getByText('Full screen').elements()).toHaveLength(0);
    expect(page.getByRole('button', { name: 'Full screen' }).elements()).toHaveLength(0);
  });

  test('the fullscreen labels follow the state', async () => {
    const view = await render(Fixture, { fullscreen: true });
    await expect.element(button('Exit full screen')).toBeVisible();
    expect(el(button('Exit full screen')).dataset.tooltip).toBe('Exit full screen');
    await view.rerender({ fullscreen: false });
    await expect.element(button('Full screen')).toBeVisible();
  });

  test('the panel is a disclosure: aria-expanded and aria-controls, no menu role', async () => {
    await render(Fixture);
    const trigger = el(more());
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);
    await open();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const controlled = document.getElementById(trigger.getAttribute('aria-controls')!)!;
    expect(controlled.querySelector('[role=radiogroup]')).not.toBeNull();
    expect(document.querySelector('[role=menu], [role=menuitem]')).toBeNull();
  });

  test('Enter and Space toggle it and focus stays on ⋯; a pointer open animates', async () => {
    await render(Fixture);
    el(more()).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('radiogroup', { name: 'Language' })).toBeVisible();
    expect(document.activeElement).toBe(el(more()));
    await userEvent.keyboard('{Enter}');
    expect(panelOpen()).toBe(false);
    await userEvent.keyboard(' ');
    expect(panelOpen()).toBe(true);
    await userEvent.keyboard(' ');
    await more().click();
    expect(document.querySelector('.settings-menu')!.hasAttribute('data-instant')).toBe(false);
  });

  test('a keyboard open carries no entry animation', async () => {
    await render(Fixture);
    el(more()).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('radiogroup', { name: 'Language' })).toBeVisible();
    expect(document.querySelector('.settings-menu')!.hasAttribute('data-instant')).toBe(true);
  });

  test('two radio groups, each one Tab stop on its checked radio, with lang on English and Français', async () => {
    await render(Fixture);
    await open();
    for (const group of ['Language', 'Theme']) {
      await expect.element(page.getByRole('radiogroup', { name: group })).toBeVisible();
    }
    expect(checkedNames()).toEqual(['English', 'System']);
    expect(el(radio('English')).getAttribute('lang')).toBe('en');
    expect(el(radio('Français')).getAttribute('lang')).toBe('fr');
    expect(el(radio('English')).tabIndex).toBe(0);
    expect(el(radio('Français')).tabIndex).toBe(-1);
    // WCAG 2.5.3: the drawn text is in the name.
    expect(el(radio('English')).textContent!.trim().toLowerCase()).toBe('en');
  });

  test('Tab order inside the panel: language, theme, How to use Planum, Keyboard shortcuts', async () => {
    await render(Fixture);
    el(more()).focus();
    await userEvent.keyboard('{Enter}');
    const order: string[] = [];
    for (let i = 0; i < 4; i++) {
      await userEvent.keyboard('{Tab}');
      order.push(nameOf(document.activeElement!));
    }
    expect(order.slice(0, 3)).toEqual(['English', 'System', 'How to use Planum']);
    expect(order[3]).toMatch(/^Keyboard shortcuts/);
  });

  test('arrows move and select and wrap; a keyboard choice keeps the panel open', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await open();
    el(radio('System')).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(el(radio('Light')));
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(el(radio('System')));
    expect(calls).toEqual([
      'theme:light',
      'theme:grey',
      'theme:dark',
      'theme:black',
      'theme:system',
    ]);
    expect(panelOpen()).toBe(true);
    await userEvent.keyboard('{ArrowLeft}');
    expect(checkedNames()).toContain('Black');
    expect(panelOpen()).toBe(true);
  });

  test('a pointer choice applies it, closes the panel and focuses ⋯', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await open();
    await radio('Dark').click();
    expect(calls).toEqual(['theme:dark']);
    await expect.poll(panelOpen).toBe(false);
    expect(document.activeElement).toBe(el(more()));
  });

  test('choosing the checked radio again does not call back', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await open();
    await radio('English').click();
    expect(calls).toEqual([]);
  });

  test('every choice is announced in the language it leaves the page in', async () => {
    await render(Fixture);
    await open();
    el(radio('System')).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(announced()).toBe('Theme: Light');
    await new Promise((resolve) => setTimeout(resolve));
    await userEvent.keyboard('{ArrowRight}');
    expect(announced()).toBe('Theme: Grey');
    await new Promise((resolve) => setTimeout(resolve));
    el(radio('English')).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(announced()).toBe('Langue : Français');
    expect(document.documentElement.lang).toBe('fr');
    // The panel's own text follows.
    await expect.element(page.getByRole('radiogroup', { name: 'Langue' })).toBeVisible();
    await expect.element(radio('Sombre')).toBeVisible();
  });

  test('the System note is a permanent description and the tooltip text', async () => {
    await render(Fixture);
    await open();
    const system = el(radio('System'));
    expect(system.dataset.tooltip).toBe('Follow the device’s light or dark setting');
    const note = document.getElementById(system.getAttribute('aria-describedby')!)!;
    expect(note.textContent).toBe(system.dataset.tooltip);
  });

  test('the checked item holds its bold width', async () => {
    await render(Fixture);
    await open();
    expect(el(radio('Dark')).dataset.label).toBe('Dark');
    // Layout widths: the panel is still scaling in, which moves bounding boxes.
    const widths = () =>
      ['System', 'Light', 'Grey', 'Dark', 'Black'].map((name) => el(radio(name)).offsetWidth);
    const before = widths();
    el(radio('System')).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(widths()).toEqual(before);
  });

  test('Escape closes, focuses ⋯ and is marked handled, wherever focus is', async () => {
    await render(Fixture);
    await open();
    el(radio('Dark')).focus();
    let handled = false;
    const watch = (event: KeyboardEvent) => (handled = event.defaultPrevented);
    document.addEventListener('keydown', watch);
    await userEvent.keyboard('{Escape}');
    document.removeEventListener('keydown', watch);
    expect(handled).toBe(true);
    expect(panelOpen()).toBe(false);
    expect(document.activeElement).toBe(el(more()));
  });

  test('Tab out closes it without taking focus; an outside press closes it where the user pressed', async () => {
    await render(Fixture);
    await open();
    // The licence link is the panel's last Tab stop.
    el(page.getByRole('link', { name: 'Licence (opens in a new tab)' })).focus();
    await userEvent.keyboard('{Tab}');
    expect(panelOpen()).toBe(false);
    expect(document.activeElement).toBe(el(button('Canvas')));
    await open();
    await button('Canvas').click();
    expect(panelOpen()).toBe(false);
    expect(document.activeElement).toBe(el(button('Canvas')));
  });

  test('arrows on a command do not reach the page (the tree must not move)', async () => {
    await render(Fixture);
    await open();
    el(button('Keyboard shortcuts and gestures')).focus();
    let reached = false;
    const watch = (event: KeyboardEvent) => (reached = !event.defaultPrevented);
    document.addEventListener('keydown', watch);
    await userEvent.keyboard('{ArrowDown}');
    document.removeEventListener('keydown', watch);
    expect(reached).toBe(false);
  });

  test('Keyboard shortcuts closes the panel and acts with focus already on ⋯', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await open();
    await button('Keyboard shortcuts and gestures').click();
    expect(calls).toEqual(['shortcuts:More settings']);
    expect(panelOpen()).toBe(false);
  });

  test('Methods and Privacy open the English methods site in a new tab, after Keyboard shortcuts', async () => {
    await render(Fixture);
    await open();
    const methods = page
      .getByRole('link', { name: 'Methods (opens in a new tab)' })
      .element() as HTMLAnchorElement;
    expect(methods.getAttribute('href')).toBe('/docs/');
    expect(methods.hreflang).toBe('en');
    expect(methods.target).toBe('_blank');
    el(button('Keyboard shortcuts and gestures')).focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(methods);
    // Its arrows stay in the panel too.
    let reached = false;
    const watch = (event: KeyboardEvent) => (reached = !event.defaultPrevented);
    document.addEventListener('keydown', watch);
    await userEvent.keyboard('{ArrowDown}');
    document.removeEventListener('keydown', watch);
    expect(reached).toBe(false);
    const privacy = page
      .getByRole('link', { name: 'Privacy (opens in a new tab)' })
      .element() as HTMLAnchorElement;
    expect(privacy.getAttribute('href')).toBe('/docs/reference/privacy.html');
    expect(privacy.hreflang).toBe('en');
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(privacy);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(el(button('Start over')));
    // The new tab is not opened here; the panel closes as for a command.
    const stay = (event: MouseEvent) => event.preventDefault();
    document.addEventListener('click', stay);
    try {
      await page.getByRole('link', { name: 'Methods (opens in a new tab)' }).click();
    } finally {
      document.removeEventListener('click', stay);
    }
    expect(panelOpen()).toBe(false);
  });

  test('AGPL §5(d): the panel shows the copyright, the terms and a link to the licence', async () => {
    await render(Fixture);
    await open();
    const panel = document.querySelector('.settings-menu')!.textContent!;
    expect(panel).toContain('© 2026 Joshua Duquette');
    expect(panel).toContain('under the GNU AGPL 3.0 or later. It comes with no warranty.');
    const licence = page
      .getByRole('link', { name: 'Licence (opens in a new tab)' })
      .element() as HTMLAnchorElement;
    expect(licence.href).toBe('https://github.com/JoshuaDuq/planumatlas/blob/main/LICENSE');
    expect(licence.target).toBe('_blank');
    // Fine print, not a row: the panel is no wider than its commands make it.
    const menu = document.querySelector<HTMLElement>('.popover.settings-menu')!;
    const legal = licence.closest('p')!;
    legal.hidden = true;
    const without = menu.getBoundingClientRect().width;
    legal.hidden = false;
    expect(menu.getBoundingClientRect().width).toBe(without);
  });

  test('the GitHub link, before ⋯, opens the repository in a new tab', async () => {
    await render(Fixture);
    const source = page.getByRole('link', { name: STAR }).element() as HTMLAnchorElement;
    expect(source.closest('.masthead-end')).not.toBeNull();
    expect(source.href).toBe('https://github.com/JoshuaDuq/planumatlas');
    expect(source.target).toBe('_blank');
    expect(source.rel).toBe('noreferrer');
    expect(source.dataset.tooltip).toBe('Star Planum on GitHub');
    expect(source.textContent!.trim()).toBe('');
    el(button('Share this view')).focus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(source);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(el(button('Contact')));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(el(more()));
  });

  test('the GitHub link asks for the star count once the anatomy is on screen, and is named with it', async () => {
    localStorage.removeItem(PREF_KEYS.stars);
    const fetch = vi.fn(async () => Response.json({ stargazers_count: 1234 }));
    vi.stubGlobal('fetch', fetch);
    try {
      const { rerender } = await render(Fixture, { ready: false });
      expect(fetch).not.toHaveBeenCalled();
      await rerender({ ready: true });
      const star = page.getByRole('link', {
        name: 'Star Planum on GitHub, 1,234 stars (opens in a new tab)',
      });
      await expect.element(star).toHaveTextContent('1,234');
      expect(fetch).toHaveBeenCalledOnce();
      await expectAxeClean();
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem(PREF_KEYS.stars);
    }
  });

  test.each(['Share this view', 'Contact'])(
    '%s closes and returns focus to Settings when its trigger moves to the phone menu',
    async (name) => {
      await render(Fixture);
      const trigger = el(button(name));
      await userEvent.click(trigger);
      await userEvent.keyboard('{Tab}');
      expect(document.activeElement?.closest('.popover')).not.toBeNull();
      await page.viewport(390, 844);
      await expect.poll(() => document.activeElement).toBe(el(more()));
      await page.viewport(1280, 800);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      await expect.poll(() => document.querySelector('.popover')).toBeNull();
    },
  );

  test('a phone command hidden on resize hands focus to the next available Settings command', async () => {
    await page.viewport(390, 844);
    await render(Fixture, { ready: false });
    await open();
    el(button('Copy link to this view')).focus();
    await page.viewport(1280, 800);
    const shortcuts = page.getByRole('button', { name: /Keyboard shortcuts/ });
    await expect.poll(() => document.activeElement).toBe(shortcuts.element());
    expect(panelOpen()).toBe(true);
  });

  test('Contact offers the maintainer’s address to copy and to write to', async () => {
    await render(Fixture);
    const contact = el(button('Contact'));
    expect(contact.closest('.masthead-end')).not.toBeNull();
    expect(contact.dataset.tooltip).toBe('Contact');
    await button('Contact').click();
    await expect
      .element(page.getByRole('button', { name: 'joshua.duquette.1@ulaval.ca, Copy' }))
      .toBeVisible();
    const write = page.getByRole('link', { name: 'Write an email' }).element() as HTMLAnchorElement;
    expect(write.href).toBe('mailto:joshua.duquette.1@ulaval.ca');
    await expectAxeClean();
  });

  test('in French, Methods and Privacy say the site is in English', async () => {
    await render(Fixture);
    await open();
    el(radio('English')).focus();
    await userEvent.keyboard('{ArrowRight}');
    for (const name of ['Méthodes', 'Confidentialité']) {
      await expect
        .element(
          page.getByRole('link', {
            name: `${name} (en anglais) (s’ouvre dans un nouvel onglet)`,
          }),
        )
        .toHaveAttribute('hreflang', 'en');
    }
  });

  test('Start over closes the panel and acts', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await open();
    await button('Start over').click();
    expect(calls).toEqual(['start over']);
    expect(panelOpen()).toBe(false);
  });

  test('How to use Planum waits for the atlas, then acts with focus already on ⋯', async () => {
    const calls: string[] = [];
    const { rerender } = await render(Fixture, { calls, ready: false });
    await open();
    await expect.element(button('How to use Planum')).toBeDisabled();
    await rerender({ calls, ready: true });
    await button('How to use Planum').click();
    expect(calls).toEqual(['guide:More settings']);
    expect(panelOpen()).toBe(false);
  });

  test('Provenance waits for the manifest', async () => {
    const view = await render(Fixture, { provenanceReady: false });
    await page.viewport(390, 844);
    await open();
    expect(page.getByRole('button', { name: 'Provenance' }).elements()).toHaveLength(0);
    await view.rerender({ provenanceReady: true });
    expect(el(button('Provenance')).getAttribute('aria-haspopup')).toBe('dialog');
  });

  test('opening the data popover closes the panel', async () => {
    await render(Fixture);
    await open();
    await button('Atlas and display settings').click();
    expect(panelOpen()).toBe(false);
  });

  test('phone: the menu offers Full screen, Copy link, Feedback, Contact and Provenance; the masthead hides those buttons; a refused link returns to ⋯', async () => {
    const calls: string[] = [];
    await render(Fixture, { calls });
    await page.viewport(390, 844);
    try {
      await open();
      const items = [...document.querySelectorAll<HTMLElement>('.settings-menu .menu-item')].map(
        (item) => item.textContent!.replace(/\s+/g, ' ').trim(),
      );
      expect(items).toEqual([
        'Full screen',
        'Copy link to this view',
        'How to use Planum',
        'Keyboard shortcuts and gestures ?',
        'Methods (opens in a new tab)',
        'Privacy (opens in a new tab)',
        'Provenance',
        'Feedback',
        'Contact',
        'Source code on GitHub (opens in a new tab)',
        'Start over',
      ]);
      // The masthead's own link is display:none, so only the menu item is in the tree.
      const sources = page.getByRole('link', { name: /GitHub/ }).elements();
      expect(sources).toHaveLength(1);
      expect(sources[0]!.closest('.settings-menu')).not.toBeNull();
      expect(page.getByRole('button', { name: 'Contact' }).elements()).toHaveLength(0);
      expect(
        (page.getByRole('link', { name: 'Contact' }).element() as HTMLAnchorElement).href,
      ).toBe('mailto:joshua.duquette.1@ulaval.ca');
      expect(page.getByRole('button', { name: 'Full screen' }).elements()).toHaveLength(1);
      expect(page.getByRole('button', { name: 'Copy link to this view' }).elements()).toHaveLength(
        1,
      );
      await button('Full screen').click();
      expect(calls).toEqual(['fullscreen']);
      const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await open();
        await button('Copy link to this view').click();
        expect(write).toHaveBeenCalledExactlyOnceWith(location.href);
        // The menu has closed; the confirmation stands under the masthead.
        await expect.element(page.getByText('Link copied')).toBeVisible();
        expect(panelOpen()).toBe(false);

        write.mockRejectedValueOnce(
          new DOMException('Write permission denied.', 'NotAllowedError'),
        );
        await open();
        await button('Copy link to this view').click();
        await expectManualCopy('Could not copy the link', location.href);
        await userEvent.keyboard('{Escape}');
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
        expect(document.activeElement).toBe(el(more()));
      } finally {
        write.mockRestore();
        logged.mockRestore();
      }
    } finally {
      await page.viewport(1280, 800);
    }
  });

  test('targets are at least 24 px', async () => {
    await render(Fixture);
    await open();
    for (const control of document.querySelectorAll<HTMLElement>(
      'header button, .settings-menu [role=radio], .settings-menu .menu-item',
    )) {
      // Phone-only commands are not drawn on a desktop.
      if (!control.checkVisibility()) continue;
      const box = control.getBoundingClientRect();
      expect(box.width, control.outerHTML).toBeGreaterThanOrEqual(24);
      expect(box.height, control.outerHTML).toBeGreaterThanOrEqual(24);
    }
  });

  test('axe: panel open, light and dark, desktop and 390 px', async () => {
    await render(Fixture);
    await open();
    await expectAxeClean();
  });

  test('axe: French, panel open', async () => {
    await render(Fixture);
    await open();
    el(radio('English')).focus();
    await userEvent.keyboard('{ArrowRight}');
    await expectAxeCleanOnce('light', 1280);
  });

  test('forced colours: the checked radio keeps an edge', async () => {
    await render(Fixture);
    await open();
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      const checked = getComputedStyle(el(radio('English')));
      expect(checked.outlineStyle).toBe('solid');
      expect(checked.outlineWidth).toBe('2px');
    });
  });

  test('reduced motion: the panel fades, it does not scale', async () => {
    await render(Fixture);
    await open();
    await withMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }], () => {
      expect(getComputedStyle(document.querySelector('.settings-menu')!).transitionProperty).toBe(
        'opacity',
      );
    });
  });
});
