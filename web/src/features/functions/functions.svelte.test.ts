// The Functions tab in Chromium, against the real excursion controller over the fake engine: the search,
// the list and its keys, the profile, every focus hand-off, the latest-wins run, the failure and
// busy states, and the accessibility checks. The view-model's wording is
// functions-view.test.ts.
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
  ALL_DOMAINS,
  domainAreas,
  functionsAt,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import type { Region } from '../../lib/types/index.ts';
import { manifest } from './functions-test-world.ts';
import { currentItem } from '../../lib/core/workspace.ts';
import { expectAxeCleanOnce, withMedia } from '../../lib/ui/a11y-test-support.ts';
import '../../app/layout.css';
import { REGION_ROWS_SHOWN as AREAS_SHOWN_HERE } from '../../lib/types/constants.ts';
import { AREAS_SHOWN, TERMS_SHOWN } from './functions-view.ts';
import { createWorld, deferred, type World } from './functions-test-world.ts';
import Fixture from './functions-test-support.svelte';

let world: World;

/** A curated function with more than one page of areas, and one with few. */
const many = () =>
  world.domains.domains.find((d) => domainAreas(world.domains, d.id).length > AREAS_SHOWN)!;
const few = () =>
  world.domains.domains.find((d) => {
    const n = domainAreas(world.domains, d.id).length;
    return n > 0 && n <= AREAS_SHOWN;
  })!;

function mount(lang: 'en' | 'fr' = 'en', explorer = true, region: Region | null = null) {
  world = createWorld();
  if (explorer) world.session.setExplorer('functions');
  world.session.setLang(lang);
  document.documentElement.lang = lang;
  return render(Fixture, { world, region });
}

beforeEach(async () => {
  await page.viewport(1280, 800);
});
afterEach(() => {
  document.documentElement.lang = 'en';
});

const field = () => page.getByRole('searchbox');
const fieldElement = () => field().element() as HTMLInputElement;
const row = (name: string | RegExp) => page.getByRole('button', { name });
const title = () => document.querySelector<HTMLElement>('[data-function-title]');
const meta = () => document.querySelector<HTMLElement>('.profile .meta')!;
const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-function="${id}"]`)!;
const area = (index = 0) =>
  document.querySelectorAll<HTMLElement>('[data-function-region]')[index]!;
const restore = () => document.querySelector<HTMLElement>('.restore');
const announcer = () => document.getElementById('announcer')!;
const compareToggle = () => document.querySelector<HTMLElement>('.compare-toggle')!;
const compareOpen = () => document.querySelector<HTMLElement>('[data-compare-open]');
const methods = () => [...document.querySelectorAll<HTMLAnchorElement>('.profile .methods a')];
const neurosynth = () => [
  ...document.querySelectorAll<HTMLAnchorElement>('.profile .neurosynth a'),
];

/** Types a query and waits for the list to settle. */
async function search(text: string) {
  await userEvent.click(field());
  await userEvent.keyboard(text);
}

/** Opens a function and waits until its profile has finished loading. */
async function open(id: string) {
  await userEvent.click(rowOf(id));
  await expect.poll(() => meta().textContent).toMatch(/HCP-MMP|Shown on/);
}

describe('the list', () => {
  test('opens with the overview command, then each group of curated functions as a labelled list', async () => {
    mount();
    const list = page.getByRole('group', { name: 'Functions', exact: true });
    await expect.element(list).toBeVisible();
    const overview = document.querySelector('[data-function="all"]')!;
    expect(list.element().contains(overview)).toBe(false);
    const groups = [...document.querySelectorAll('[role="group"][aria-labelledby]')];
    expect(groups.length).toBe(world.domains.groups.length);
    for (const group of groups) {
      const heading = document.getElementById(group.getAttribute('aria-labelledby')!)!;
      expect(heading.tagName).toBe('H3');
      expect(group.querySelectorAll('ul > li > button').length).toBeGreaterThan(0);
    }
    const first = world.domains.domains[0]!;
    // The count column is for the eye; the row's name carries the detail.
    const button = rowOf(first.id);
    expect(button.querySelector('.group-count')!.getAttribute('aria-hidden')).toBe('true');
    // Out of compare mode a row has no square to tick.
    expect(button.querySelector('.pick')).toBeNull();
    expect(button.getAttribute('role')).toBeNull();
    expect(button.textContent).toMatch(/studies · \d+ areas?/);
    await expect.element(row(new RegExp(`^${first.name} , [\\d,]+ studies? ·`))).toBeVisible();
    expect(document.querySelector('.scope-note')!.hasAttribute('hidden')).toBe(false);
    expect(document.querySelector('.scope-note')!.textContent).toContain(
      `${world.domains.domains.length} functions`,
    );
  });

  test('every group has a heading naming its column of study counts, hidden from assistive technology', async () => {
    mount();
    for (const head of document.querySelectorAll('.column-head')) {
      expect(head.getAttribute('aria-hidden')).toBe('true');
      expect(head.textContent).toBe('Studies');
    }
  });

  test('the search field shows its own name, aria-controls the list and the / hint', async () => {
    mount();
    expect(fieldElement().getAttribute('aria-label')).toBe('Search functions');
    expect(fieldElement().placeholder).toBe('Search functions');
    expect(fieldElement().getAttribute('aria-controls')).toBe(
      document.querySelector('[role="group"][aria-label="Functions"]')!.id,
    );
    expect(fieldElement().autocomplete).toBe('off');
    expect(document.querySelector('kbd')!.textContent).toBe('/');
    expect(document.querySelector('kbd')!.getAttribute('aria-hidden')).toBe('true');
  });

  test('is French in French, with the searched terms marked as English', async () => {
    mount('fr');
    await expect
      .element(page.getByRole('searchbox', { name: 'Rechercher une fonction' }))
      .toBeVisible();
    await expect.element(page.getByRole('group', { name: 'Fonctions', exact: true })).toBeVisible();
    await search('a');
    const term = document.querySelector('[data-function^="term:"] .row-name')!;
    expect(term.getAttribute('lang')).toBe('en');
    const curated = document.querySelector('[data-function="language"] .row-name')!;
    expect(curated.hasAttribute('lang')).toBe(false);
  });

  test('FUNC-47 · a row’s name counts areas on the atlas it opens on; while comparing, on HCP-MMP', async () => {
    mount();
    await expect.element(rowOf('language')).toHaveAccessibleName(/ · 95 areas$/);
    await world.engine.model.setAtlas('julich');
    await expect.element(rowOf('language')).toHaveAccessibleName(/ · 77 areas$/);
    await userEvent.click(compareToggle());
    await expect.element(rowOf('language')).toHaveAccessibleName(/ · 95 areas$/);
  });

  test('hands the open row to the workspace through registerCurrentItem', async () => {
    mount();
    expect(currentItem()).toBeNull();
    await open(few().id);
    expect(currentItem()).toBe(rowOf(few().id));
    expect(currentItem()!.getAttribute('aria-current')).toBe('true');
  });

  test('is hidden outside the Functions tab', async () => {
    mount('en', false);
    expect(document.querySelector<HTMLElement>('.browser')!.checkVisibility()).toBe(false);
    expect(document.querySelector<HTMLElement>('.head')!.checkVisibility()).toBe(false);
  });
});

describe('the selected region’s functions (1.1)', () => {
  const byName = (name: string) => manifest.regions.find((entry) => entry.source_name === name)!;
  const here = () => document.querySelector<HTMLElement>('[data-region-functions]');
  const hereIds = () =>
    [...here()!.querySelectorAll<HTMLElement>('[data-function]')].map(
      (row) => row.dataset.function,
    );

  test('FUNC-40 · the amygdala leads the list with its functions by z, fear among them; nothing selected, no group', async () => {
    const amygdala = byName('Left-Amygdala');
    const screen = await mount('en', true, amygdala);
    await expect.poll(here).not.toBeNull();
    const first = document.querySelector('[role="group"][aria-labelledby]')!;
    expect(first).toBe(here());
    expect(first.querySelector('.group-heading')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Reported here z',
    );
    const expected = functionsAt(world.domains, amygdala.id).map((record) => record.id);
    expect(hereIds()).toEqual(expected.slice(0, AREAS_SHOWN_HERE));
    if (expected.length > AREAS_SHOWN_HERE)
      here()!.querySelector<HTMLElement>('.show-all')!.click();
    await expect.poll(hereIds).toEqual(expected);
    expect(expected).toContain('fear');
    await expectAxeCleanOnce('light', 1280);
    // The note follows the rows: data first.
    const note = here()!.querySelector('.here-note')!;
    expect(note.textContent).toContain('The region is not specific to them');
    expect(
      here()!.querySelector('ul')!.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // A row opens its function as the list's rows do; only the list's own row is the current one.
    await userEvent.click(rowOf('fear'));
    expect(world.session.state.selectedFunction).toBe('fear');
    await expect.poll(() => document.querySelectorAll('[aria-current="true"]').length).toBe(1);
    expect(here()!.querySelector('[aria-current="true"]')).toBeNull();
    await screen.rerender({ world, region: null });
    expect(here()).toBeNull();
  });

  test('FUNC-43 · a region with more than eight shows eight and “Show all N”; pressing it shows N', async () => {
    // The right anterior ventral insula: the most functions of any area.
    const insula = manifest.regions.find((entry) => entry.source_name === 'R_AVI_ROI')!;
    const total = functionsAt(world?.domains ?? createWorld().domains, insula.id).length;
    expect(total).toBe(65);
    mount('en', true, insula);
    await expect.poll(() => hereIds().length).toBe(8);
    const more = here()!.querySelector<HTMLElement>('.show-all')!;
    expect(more.textContent!.trim()).toBe('Show all 65');
    more.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => hereIds().length).toBe(65);
    expect(here()!.querySelector('.show-all')).toBeNull();
    expect(document.activeElement).toBe(here()!.querySelectorAll('.function-row')[8]);
  });

  test('a scored area that reaches nothing says so; a search hides the group; French', async () => {
    const quiet = manifest.regions.find(
      (entry) =>
        entry.atlas === 'hcp-mmp' &&
        entry.kind === 'cortex' &&
        !createWorld().domains.regions[entry.id],
    )!;
    const screen = await mount('en', true, quiet);
    await expect
      .poll(() => here()?.querySelector('.here-note')?.textContent)
      .toBe('No function reaches z\u00a03 here.');
    await screen.rerender({ world, region: byName('Left-Amygdala') });
    await search('fear');
    expect(here()).toBeNull();
  });

  test('the group arriving keeps a scrolled list where it was', async () => {
    const screen = await mount('en', true, null);
    const scroller = document.querySelector<HTMLElement>('.browser')!;
    // As in the panel: the list scrolls in its own column.
    Object.assign(scroller.style, { height: '300px', overflowY: 'auto' });
    scroller.scrollTop = 200;
    expect(scroller.scrollTop).toBe(200);
    const group = () => scroller.querySelector<HTMLElement>('[data-global-group]')!;
    const before = group().getBoundingClientRect().top;
    await screen.rerender({ world, region: byName('Left-Amygdala') });
    await expect.poll(here).not.toBeNull();
    expect(Math.round(group().getBoundingClientRect().top)).toBe(Math.round(before));
  });
});

describe('search', () => {
  test('marks the matching spelling, showing the translation only when needed', async () => {
    mount('fr');
    await search('working');
    const row = rowOf('working-memory');
    const caption = row.querySelector('.match-caption')!;
    expect(caption.getAttribute('lang')).toBe('en');
    expect(caption.textContent).toBe('Working memory');
    expect(caption.querySelector('mark')!.textContent).toBe('Working');
    await expect.element(row).toHaveAccessibleName(/^Mémoire de travail Working memory/);
    await userEvent.keyboard('{Escape}');
    await search('memoire');
    expect(rowOf('working-memory').querySelector('.match-caption')).toBeNull();
    expect(rowOf('working-memory').querySelector('mark')!.textContent).toBe('Mémoire');
  });

  test('distinguishes a matched study term from a translated name and a direct term hit', async () => {
    mount();
    await search('olfactory');
    const caption = rowOf('smell').querySelector('.match-caption')!;
    expect(caption.textContent).toBe('Neurosynth · olfactory');
    expect(caption.querySelector('mark')!.textContent).toBe('olfactory');
    await userEvent.keyboard('{Escape}');
    await search('memory');
    const term = document.querySelector('[data-function^="term:"] .row-name')!;
    expect(term.querySelector('.match-caption')).toBeNull();
    expect(term.querySelector('mark')!.textContent).toBe('memory');
  });

  test('filters curated functions and lists Neurosynth terms, 20 of them and a note for the rest', async () => {
    mount();
    await search('a');
    const terms = document.querySelectorAll('[data-function^="term:"]');
    expect(terms.length).toBe(TERMS_SHOWN);
    await expect
      .element(page.getByText(/more terms match; type more to narrow the list\./))
      .toBeVisible();
    expect(document.querySelector('.scope-note')!.checkVisibility()).toBe(false);
    expect(document.querySelector('[data-function="all"]')).toBeNull();
    const headings = [...document.querySelectorAll('h3')].map((h) => h.textContent!.trim());
    expect(headings.some((h) => h.startsWith('Neurosynth terms'))).toBe(true);
  });

  test('a new query starts at the first match and clearing it restores the browse position', async () => {
    await mount();
    const scroller = document.querySelector<HTMLElement>('.browser')!;
    Object.assign(scroller.style, { height: '150px', overflowY: 'auto' });
    scroller.scrollTop = 200;
    expect(scroller.scrollTop).toBe(200);
    await search('lang');
    expect(scroller.scrollTop).toBe(0);
    expect(document.activeElement).toBe(fieldElement());
    await userEvent.keyboard('{Escape}');
    expect(scroller.scrollTop).toBe(200);
    expect(document.activeElement).toBe(fieldElement());
  });

  test('a clinical group is listed apart from the terms that name a function', async () => {
    mount();
    await search('aphasia');
    const headings = [...document.querySelectorAll('h3')].map((h) => h.textContent!.trim());
    expect(headings.some((h) => h.startsWith('Neurosynth clinical groups'))).toBe(true);
  });

  test('nothing found: says so, offers the nearest name, and applying it fills the field and keeps focus there', async () => {
    mount();
    await search('langauge');
    await expect.element(page.getByText('No match for “langauge”')).toBeVisible();
    const suggestion = page.getByRole('button', { name: /Did you mean/ });
    await expect.element(suggestion).toBeVisible();
    const name = /“(.+)”\?/.exec(suggestion.element().textContent!)![1]!;
    await suggestion.click();
    expect(fieldElement().value).toBe(name);
    expect(world.session.state.functionQuery).toBe(name);
    expect(document.activeElement).toBe(fieldElement());
  });

  test('says how many lesion profiles match and carries the query to the Deficits tab', async () => {
    mount();
    await search('aphasia');
    const deficits = page.getByRole('button', { name: /^Show in Deficits, \d+ matches$/ });
    await expect.element(deficits).toBeVisible();
    await expect
      .poll(() => document.getElementById('announcer')!.textContent)
      .toMatch(/Deficits: \d+ lesion profiles match “aphasia”$/);
    await deficits.click();
    await expect.poll(() => world.session.state.explorer).toBe('deficits');
    expect(world.session.state.clinicalQuery).toBe('aphasia');
    expect(world.session.state.selectedFunction).toBeNull();
  });

  test('the clear button empties the field, hides itself and returns focus to the field', async () => {
    mount();
    await search('lang');
    const clear = page.getByRole('button', { name: 'Clear search' });
    await expect.element(clear).toBeVisible();
    await clear.click();
    expect(fieldElement().value).toBe('');
    expect(document.activeElement).toBe(fieldElement());
    expect(document.querySelector('.search-clear')).toBeNull();
    expect(world.session.state.functionQuery).toBe('');
    expect(document.querySelector('[data-function="all"]')).not.toBeNull();
  });

  test('Escape with text clears it and is handled; Escape on an empty field is left to the page', async () => {
    mount();
    await search('lang');
    const handled = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    fieldElement().dispatchEvent(handled);
    flushSync();
    expect(handled.defaultPrevented).toBe(true);
    expect(fieldElement().value).toBe('');
    expect(document.activeElement).toBe(fieldElement());
    const left = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    fieldElement().dispatchEvent(left);
    expect(left.defaultPrevented).toBe(false);
  });

  test('Escape while an input method is composing is not handled', async () => {
    mount();
    await search('lang');
    const composing = new KeyboardEvent('keydown', {
      key: 'Escape',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    fieldElement().dispatchEvent(composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(fieldElement().value).toBe('lang');
  });

  test('focusSearch focuses the field with its text selected', async () => {
    mount();
    await search('lang');
    document.body.focus();
    world.explorer.focusSearch();
    expect(document.activeElement).toBe(fieldElement());
    expect(fieldElement().selectionStart).toBe(0);
    expect(fieldElement().selectionEnd).toBe(4);
  });
});

describe('keys in the list', () => {
  test('ArrowDown and Enter in the field move to the first row; ArrowUp from it returns', async () => {
    mount();
    await userEvent.click(field());
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(document.querySelector('.rows .function-row'));
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(fieldElement());
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(document.querySelector('.rows .function-row'));
  });

  test('ArrowDown and ArrowUp walk every row and suggestion, not the line of other tabs, and stop at the ends', async () => {
    mount();
    await search('aphasia');
    expect(document.querySelector('.other-tabs button')).not.toBeNull();
    await userEvent.keyboard('{ArrowDown}');
    const stops = [...document.querySelectorAll('.function-row, .search-bridge')];
    expect(document.activeElement).toBe(stops[0]);
    for (const stop of stops.slice(1)) {
      await userEvent.keyboard('{ArrowDown}');
      expect(document.activeElement).toBe(stop);
    }
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(stops.at(-1));
  });

  test('every row stays a Tab stop and the keys leave other keys alone', async () => {
    mount();
    const rows = [...document.querySelectorAll<HTMLElement>('.rows .function-row')];
    expect(rows.every((r) => r.tabIndex === 0)).toBe(true);
    rows[0]!.focus();
    const home = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
    rows[0]!.dispatchEvent(home);
    expect(home.defaultPrevented).toBe(false);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(rows[1]);
  });

  test('Enter and Space open a function', async () => {
    mount();
    const target = rowOf(few().id);
    target.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => world.session.state.selectedFunction).toBe(few().id);
    await expect.poll(() => meta().textContent).toMatch(/HCP-MMP/);
    target.focus();
    await userEvent.keyboard(' ');
    await expect.poll(() => document.activeElement).toBe(title());
  });
});

describe('announcing results', () => {
  test('says the count 500 ms after typing pauses, once, and again after the query is cleared', async () => {
    mount();
    await search('lang');
    expect(announcer().textContent).toBe('');
    await expect
      .poll(() => announcer().textContent, { timeout: 2000 })
      .toMatch(
        /^\d+ functions?( and \d+ Neurosynth terms?)?(\. Deficits: \d+ lesion profiles? match(es)? “lang”)?$/,
      );
    const said = announcer().textContent;
    await userEvent.click(page.getByRole('button', { name: 'Clear search' }));
    announcer().textContent = '';
    await search('lang');
    await expect.poll(() => announcer().textContent, { timeout: 2000 }).toBe(said);
  });

  test('the other tabs that match follow the count', async () => {
    mount();
    await search('aphasia');
    await expect
      .poll(() => announcer().textContent, { timeout: 2000 })
      .toMatch(/^\d+ Neurosynth terms?\. Deficits: \d+ lesion profiles match “aphasia”$/);
  });

  test('says "No match" for a query that finds nothing', async () => {
    mount();
    await search('zzzzqqq');
    await expect.poll(() => announcer().textContent, { timeout: 2000 }).toBe('No match');
  });

  test('does not say the count again when only the language changes', async () => {
    mount();
    await search('lang');
    await expect.poll(() => announcer().textContent, { timeout: 2000 }).not.toBe('');
    announcer().textContent = '';
    world.session.setLang('fr');
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(announcer().textContent).toBe('');
  });
});

describe('opening a function', () => {
  test('the heading takes focus, the row is current, and the meta line says what is shown', async () => {
    mount();
    const target = few();
    const gate = deferred();
    world.hold.reveal = () => gate.promise;
    await userEvent.click(rowOf(target.id));
    expect(document.activeElement).toBe(title());
    expect(title()!.tagName).toBe('H2');
    expect(title()!.textContent!.trim()).toBe(target.name);
    expect(meta().textContent).toBe('Preparing the HCP-MMP areas…');
    gate.resolve();
    world.hold.reveal = null;
    await expect.poll(() => meta().textContent).toMatch(/^\d+ HCP-MMP areas?.* at z ≥ 3$/);
    expect(rowOf(target.id).getAttribute('aria-current')).toBe('true');
    expect(document.querySelectorAll('[aria-current="true"]').length).toBe(1);
    expect(world.session.state.selectedFunction).toBe(target.id);
    expect(world.excursions.restorable).toBe(true);
  });

  test('CITE-FR-1 · in French the citation is marked English, alone or compared; the method stays French', async () => {
    mount('fr');
    const reads = (selector: string) =>
      document.querySelector(`.profile ${selector}`)!.closest('[lang]')!.getAttribute('lang');
    await open(few().id);
    expect([reads('.note.sources'), reads('.about .note')]).toEqual(['en', 'fr']);
    await world.explorer.openFunction('compare:language,working-memory');
    await expect.poll(() => title()!.textContent).toMatch(/Mémoire de travail/);
    expect([reads('.note.sources'), reads('.about .note')]).toEqual(['en', 'fr']);
  });

  test('a profile links the English methods page, said so in French', async () => {
    mount('fr');
    await open(few().id);
    expect(
      methods().map((link) => [link.getAttribute('href'), link.hreflang, link.textContent]),
    ).toEqual([
      [
        '/docs/features/functions.html',
        'en',
        'Méthode et limites (en anglais) (s’ouvre dans un nouvel onglet)',
      ],
    ]);
  });

  test('FUNC-44 · a profile links its term’s page on Neurosynth, after the areas, with what differs there', async () => {
    mount('fr');
    await open('working-memory');
    const links = neurosynth();
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://neurosynth.org/analyses/terms/working%20memory/',
    ]);
    expect(links[0]!.textContent).toBe(
      'Ouvrir «\u00a0working memory\u00a0» sur Neurosynth (s’ouvre dans un nouvel onglet)',
    );
    // The term is Neurosynth's English, whatever the reader's language.
    expect(links[0]!.querySelector('[lang="en"]')!.textContent).toBe('working memory');
    const note = document.querySelector('.profile .neurosynth-note')!;
    expect(note.textContent).toContain('FDR attendu de 0,01');
    const areas = document.querySelector('.profile .areas')!;
    expect(areas.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('FUNC-45 · a term Neurosynth.org has no page for links none and says nothing of the site', async () => {
    mount();
    await open('emotion');
    expect(methods()).toHaveLength(1);
    expect(neurosynth()).toEqual([]);
    expect(document.querySelector('.profile .neurosynth-note')).toBeNull();
  });

  test('opens with the profile at the top of the scrolling parent', async () => {
    mount();
    const scroller = document.querySelector<HTMLElement>('.detail')!;
    scroller.style.cssText = 'height: 120px; overflow-y: auto';
    await open(few().id);
    scroller.scrollTop = 80;
    expect(scroller.scrollTop).toBeGreaterThan(0);
    await open(many().id);
    expect(scroller.scrollTop).toBe(0);
  });

  test('one status element stays in the page across profiles and its text is never rewritten identically', async () => {
    mount();
    await open(few().id);
    const status = meta();
    expect(status.getAttribute('role')).toBe('status');
    const writes: string[] = [];
    const watch = new MutationObserver(() => writes.push(status.textContent!));
    watch.observe(status, { childList: true, characterData: true, subtree: true });
    await open(many().id);
    expect(meta()).toBe(status);
    await new Promise((resolve) => setTimeout(resolve, 50));
    watch.disconnect();
    for (let i = 1; i < writes.length; i += 1) expect(writes[i]).not.toBe(writes[i - 1]);
  });

  test('a language switch makes a new status element holding the French count, not a rewrite', async () => {
    mount();
    await open(few().id);
    const english = meta();
    world.session.setLang('fr');
    flushSync();
    expect(meta()).not.toBe(english);
    expect(english.isConnected).toBe(false);
    expect(meta().textContent).toMatch(/^\d+ aires? HCP-MMP/);
  });

  test('re-selecting the open function focuses its heading again', async () => {
    mount();
    await open(few().id);
    rowOf(few().id).focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(title());
  });

  test('the overview opens as "All functions" and lists each overview function as a link that opens it', async () => {
    mount();
    await open('all');
    expect(title()!.textContent!.trim()).toBe('All functions');
    expect(meta().textContent).toBe('Shown on the HCP-MMP areas');
    const links = [...document.querySelectorAll<HTMLElement>('.function-link')];
    expect(links.length).toBe(world.domains.domains.filter((d) => d.overview).length);
    expect(document.querySelector('.areas')).toBeNull();
    await userEvent.click(links[0]!);
    await expect.poll(() => world.session.state.selectedFunction).toBe(links[0]!.dataset.function);
    await expect.poll(() => document.activeElement).toBe(title());
  });

  test("the overview's summary opens with the stage key's sentence, naming the scan under the T1 colour", async () => {
    mount();
    await open('all');
    const summary = () => document.querySelector('.profile .summary')!.textContent;
    expect(summary()).toContain(
      'Colour shows which of 11 functions has the highest association z (its studies against all others), among those at z\u00a0≥\u00a03. Tissue-coloured areas have none, or an association z below 1.96.',
    );
    await world.engine.sections.setSurfaceColor('mri');
    await expect
      .poll(summary)
      .toContain(
        'Colour shows which of 11 functions has the highest association z (its studies against all others), among those at z\u00a0≥\u00a03. Areas where the scan shows have none, or an association z below 1.96.',
      );
  });

  test('a searched term opens with the meta-analysis behind it, its caveat and its areas; the term is English', async () => {
    mount('fr');
    await search('aphasia');
    const target = document.querySelector<HTMLElement>('[data-function^="term:"]')!;
    await userEvent.click(target);
    await expect.poll(() => meta().textContent).toMatch(/HCP-MMP/);
    expect(title()!.getAttribute('lang')).toBe('en');
    const summary = document.querySelector('.summary')!;
    expect(summary.textContent).toMatch(/Méta-analyse Neurosynth de \d+ études/);
    expect(summary.textContent).toMatch(/groupe clinique|terme Neurosynth, et non une fonction/);
    expect(summary.querySelector('span')!.getAttribute('lang')).toBe('en');
  });

  test('a curated function lists the lesion findings it is checked against as buttons that open the finding', async () => {
    mount();
    const target = world.domains.domains.find(
      (d) => (world.domains.lesion_checks as Record<string, unknown[]>)[d.id]!.length > 0,
    )!;
    await open(target.id);
    const [check] = (
      world.domains.lesion_checks as Record<string, { deficit: string; association: string }[]>
    )[target.id]!;
    await userEvent.click(document.querySelector('[data-finding]')!);
    expect(world.openFinding).toHaveBeenCalledWith(check!.deficit, check!.association);
  });

  test('findings of one deficit are told apart by their titles: language has six on aphasia', async () => {
    mount();
    await open('language');
    const names = [...document.querySelectorAll('[data-finding] .link-name')].map(
      (name) => name.textContent,
    );
    expect(names).toHaveLength(6);
    expect(new Set(names).size).toBe(6);
  });

  test('a population term with matching lesion profiles bridges to the Deficits tab', async () => {
    mount();
    await search('aphasia');
    await userEvent.click(rowOf('term:aphasia'));
    await expect.poll(() => meta().textContent).toMatch(/HCP-MMP/);
    const bridge = document.querySelector<HTMLElement>('.bridge .search-bridge')!;
    expect(bridge.textContent).toMatch(/Deficits: \d+ lesion profiles? match(es)? “aphasia”/);
    await userEvent.click(bridge);
    expect(world.session.state.clinicalQuery).toBe('aphasia');
  });

  test('a function no lesion study checks says so, then leads to as many deficits as its words match', async () => {
    mount();
    await open('working-memory');
    const note = [...document.querySelectorAll<HTMLElement>('.profile .note')].find((entry) =>
      entry.textContent!.startsWith('No lesion study'),
    )!;
    const bridge = note.nextElementSibling as HTMLElement;
    expect(document.querySelectorAll('.profile .search-bridge')).toHaveLength(1);
    const listed = world.excursions.deficitsMatching('Working memory', 'en');
    expect(listed).toBeGreaterThan(0);
    expect(bridge.textContent!.trim()).toBe(
      `Deficits: ${listed} lesion profiles match “Working memory”`,
    );
    await userEvent.click(bridge);
    await expect.poll(() => world.session.state.explorer).toBe('deficits');
    expect(world.session.state.clinicalQuery).toBe('Working memory');
  });

  test('“Planning” offers no deficits: its only match is the motor planning of speech', async () => {
    mount();
    await open('planning');
    expect(world.excursions.deficitsMatching('Planning', 'en')).toBe(1);
    expect(document.querySelector('.profile .search-bridge')).toBeNull();
  });

  test('the profile is not a landmark and its sections are plain', async () => {
    mount();
    await open(many().id);
    expect(document.querySelector('.profile section, .profile [role="region"]')).toBeNull();
    expect(document.querySelector('aside')).toBeNull();
    const headings = [...document.querySelectorAll('.profile h3')].map((h) =>
      h.textContent!.trim(),
    );
    expect(headings).toContain('Overlap with lesion findings');
  });
});

describe('the paint threshold (3.2)', () => {
  const slider = () => document.querySelector<HTMLInputElement>('.profile input[type="range"]');

  test('FUNC-50 · one function’s profile raises its paint threshold in half steps; another function starts at 3', async () => {
    mount();
    await open('working-memory');
    const range = slider()!;
    expect(range.checkVisibility()).toBe(true);
    expect(range.closest('.paint-from')?.previousElementSibling?.matches('.meta')).toBe(true);
    expect(range.labels![0]!.textContent).toContain('Display threshold');
    expect([range.min, range.step, range.value]).toEqual(['3', '0.5', '3']);
    // At the published threshold the paint and the lists agree, so no note stands under it.
    expect(document.querySelector('.profile .paint-from-note')).toBeNull();
    const top = domainAreas(world.domains, 'working-memory')[0]!.z;
    expect(Number(range.max)).toBe(Math.floor(top * 2) / 2);
    range.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => world.session.state.paintFrom).toBe(3.5);
    await expect.poll(() => meta().textContent).toMatch(/at z\s≥\s3\.5$/);
    const reached = domainAreas(world.domains, 'working-memory').filter(({ z }) => z >= 3.5);
    expect(meta().textContent).toMatch(new RegExp(`^${reached.length} HCP-MMP areas?`));
    // The list keeps the published rule, and says so.
    expect(document.querySelectorAll('.profile .areas > li').length).toBe(
      domainAreas(world.domains, 'working-memory').length,
    );
    expect(document.querySelector('.profile .paint-from-note')!.textContent).toContain(
      'z\u00a0≥\u00a03',
    );
    await open('attention');
    await expect.poll(() => slider()!.value).toBe('3');
    expect(slider()!.checkVisibility()).toBe(true);
    expect(world.session.state.paintFrom).toBeNull();
  });

  test('FUNC-50 · a threshold carried onto an atlas whose top is lower stays the value and stays reachable', async () => {
    mount();
    await open('language');
    slider()!.focus();
    await userEvent.keyboard('{End}');
    await expect.poll(() => world.session.state.paintFrom).toBe(19.5);
    // Language tops out at z 17.98 on Julich-Brain, so its own maximum would be 17.5.
    await world.engine.model.setAtlas('julich');
    await expect.poll(() => meta().textContent).toMatch(/Julich-Brain/);
    const range = slider()!;
    expect([range.max, range.value, range.getAttribute('aria-valuetext')]).toEqual([
      '19.5',
      '19.5',
      'z\u00a0≥\u00a019.5',
    ]);
    expect(world.session.state.paintFrom).toBe(19.5);
    range.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(() => world.session.state.paintFrom).toBe(19);
    await userEvent.keyboard('{End}');
    await expect.poll(() => world.session.state.paintFrom).toBe(19.5);
  });

  test('FUNC-54 · against the reader’s map, the profile says how much of each the other covers', async () => {
    mount();
    const said = () => document.querySelector('.profile [data-map-overlap]')?.textContent?.trim();
    world.mapOverlap.current = {
      title: 'zstat1',
      threshold: 3.1,
      areas: { map: 40, function: 200, both: 10 },
      error: null,
      retry: () => {},
    };
    await open('working-memory');
    expect(said()).toBe(
      '25% of the cortex where zstat1 is above 3.1 lies in these areas, and it covers 5% of their cortex. By surface area on this brain; deep structures are not counted.',
    );
    world.mapOverlap.current = {
      title: 'zstat1',
      threshold: 3.1,
      areas: null,
      error: null,
      retry: () => {},
    };
    await open('attention');
    expect(said()).toBe('Measuring the overlap with your map…');
    const retry = vi.fn();
    world.mapOverlap.current = {
      title: 'zstat1',
      threshold: 3.1,
      areas: null,
      error: new Error('offline'),
      retry,
    };
    await expect.poll(said).toBe('The overlap with your map could not be measured.');
    document.querySelector<HTMLButtonElement>('.profile [data-map-overlap] + button')!.click();
    expect(retry).toHaveBeenCalledOnce();
    world.mapOverlap.current = {
      title: 'zstat1',
      threshold: 9,
      areas: { map: 0, function: 200, both: 0 },
      error: null,
      retry: () => {},
    };
    await open('working-memory');
    expect(said()).toBe('zstat1 is above 9 nowhere on the cortex.');
    world.mapOverlap.current = null;
    await open('attention');
    expect(said()).toBeUndefined();
  });

  test('the overview and a comparison have no threshold control; French reads a decimal comma', async () => {
    mount('fr');
    await open(ALL_DOMAINS);
    expect(slider()).toBeNull();
    await open('working-memory');
    slider()!.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => slider()!.getAttribute('aria-valuetext')).toBe('z\u00a0≥\u00a03,5');
  });
});

describe('areas', () => {
  test('lists the first twelve, the rest under a native disclosure, strongest first', async () => {
    mount();
    await open(many().id);
    const all = domainAreas(world.domains, many().id);
    expect(document.querySelectorAll('.profile .areas > li').length).toBe(all.length);
    const details = document.querySelector<HTMLDetailsElement>('.profile .more details')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe(`${all.length - AREAS_SHOWN} more`);
    expect(details.querySelectorAll('li').length).toBe(all.length - AREAS_SHOWN);
    await userEvent.click(page.getByText(/^\d+ more$/));
    expect(details.open).toBe(true);
  });

  test('on a phone the heading over the z column stays in view while the areas scroll', async () => {
    await page.viewport(390, 844);
    mount();
    await open(many().id);
    const detail = document.querySelector<HTMLElement>('.detail')!;
    detail.style.cssText = 'height: 300px; overflow-y: auto';
    const heading = document.querySelector<HTMLElement>('.areas-heading')!;
    detail.scrollIntoView();
    const top = detail.getBoundingClientRect().top;
    detail.scrollTop += area(6).getBoundingClientRect().top - top;
    expect(heading.getBoundingClientRect().top).toBeCloseTo(top, 0);
    const z = heading.querySelector('.column-head')!.getBoundingClientRect();
    expect(document.elementFromPoint(z.left + 1, z.top + z.height / 2)?.closest('h3')).toBe(
      heading,
    );
  });

  test('the disclosure closes again on another function', async () => {
    mount();
    await open(many().id);
    await userEvent.click(page.getByText(/^\d+ more$/));
    const second = world.domains.domains.filter(
      (d) => domainAreas(world.domains, d.id).length > AREAS_SHOWN,
    )[1]!;
    await open(second.id);
    expect(document.querySelector<HTMLDetailsElement>('.profile .more details')!.open).toBe(false);
  });

  test('an area button is named by what it shows: name, side, division, z', async () => {
    mount();
    await open(many().id);
    const button = area();
    const name = button.textContent!.replace(/\s+/g, ' ').trim();
    expect(button.hasAttribute('aria-label')).toBe(false);
    const visible = [...button.querySelectorAll('span:not(.visually-hidden)')]
      .filter((s) => !s.querySelector('span'))
      .map((s) => s.textContent!.trim());
    // name · side, division, z 3.2: the visible text, in order, with the separators and "z" hidden.
    expect(name).toMatch(/^.+ · [LR]\w*,? .*z [\d.]+$/);
    await expect
      .element(
        page
          .getByRole('button', {
            name: new RegExp(`^${visible[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
          })
          .first(),
      )
      .toBeVisible();
  });

  test('opening an area draws it and moves focus to the region name; on failure focus stays on the button', async () => {
    mount();
    await open(few().id);
    const button = area();
    const panel = document.querySelector<HTMLElement>('.detail')!;
    // Room below the name, so it can reach the top.
    panel.append(Object.assign(document.createElement('div'), { style: 'height: 2000px' }));
    panel.style.cssText = 'height: 200px; overflow-y: auto';
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement?.id).toBe('selected-name');
    expect(meta().getAttribute('data-error')).toBe('false');
    // The name is at the top of the scrolling panel.
    const scroller = document.querySelector<HTMLElement>('.detail')!;
    expect(
      document.getElementById('selected-name')!.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top,
    ).toBeLessThanOrEqual(2);

    await open(few().id);
    const failing = deferred();
    world.hold.reveal = () => failing.promise;
    const again = area();
    again.focus();
    await userEvent.keyboard('{Enter}');
    failing.reject(new Error('download failed'));
    await expect.poll(() => meta().getAttribute('data-error')).toBe('true');
    expect(meta().textContent).toBe('Could not show the region.');
    expect(document.activeElement).toBe(again);
    world.hold.reveal = null;
  });

  test('while a run is in flight an area stays focusable, says it is unavailable and does nothing', async () => {
    mount();
    await open(few().id);
    const gate = deferred();
    world.hold.reveal = () => gate.promise;
    const opened = vi.spyOn(world.excursions, 'openListedRegion');
    const first = area(0);
    first.focus();
    await userEvent.keyboard('{Enter}');
    expect(meta().textContent).toBe('Preparing the HCP-MMP areas…');
    expect(first.getAttribute('aria-disabled')).toBe('true');
    expect(first.hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(first);
    await userEvent.keyboard('{Enter}');
    area(1).click();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(first);
    gate.resolve();
    await expect.poll(() => area(0).getAttribute('aria-disabled')).toBeNull();
    world.hold.reveal = null;
  });
});

describe('the Linked MRI', () => {
  test("a function's profile opens the Linked MRI on its map, without moving the stage at a key press", async () => {
    mount();
    const id = few().id;
    await open(id);
    const opened = vi.spyOn(world.excursions, 'openFunctionMri').mockResolvedValue();
    const button = page.getByRole('button', { name: 'Linked MRI' });
    await userEvent.click(button);
    expect(opened).toHaveBeenLastCalledWith(id, { instant: false });
    (button.element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    expect(opened).toHaveBeenLastCalledWith(id, { instant: true });
  });

  test('the list, with no function open, offers no Linked MRI', () => {
    mount();
    expect(document.querySelector('.profile .linked-mri')).toBeNull();
  });
});

describe('runs: latest wins, failures are worded and offer a reload', () => {
  test('a later choice overtakes an earlier one: only the latest speaks', async () => {
    mount();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const slow = deferred();
    world.hold.reveal = () => slow.promise;
    const [a, b] = [world.domains.domains[0]!, world.domains.domains[1]!];
    const earlier = world.explorer.openFunction(a.id);
    world.hold.reveal = null;
    await world.explorer.openFunction(b.id);
    await expect.poll(() => meta().textContent).toMatch(/HCP-MMP/);
    // The earlier run fails after the later one succeeded: it is logged, and it says nothing.
    slow.reject(new Error('late failure'));
    expect(await earlier).toBe(false);
    expect(error).toHaveBeenCalled();
    expect(world.session.state.selectedFunction).toBe(b.id);
    expect(meta().textContent).toMatch(/HCP-MMP/);
    expect(meta().getAttribute('data-error')).toBe('false');
    expect(world.explorer.opening).toBe(false);
    error.mockRestore();
  });

  test('a failure says the areas could not be shown, logs it, and a newer-deploy failure raises the Reload notice', async () => {
    mount();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    world.hold.reveal = () =>
      Promise.reject(Object.assign(new Error('moved'), { code: 'asset-updated' }));
    await userEvent.click(rowOf(few().id));
    await expect.poll(() => meta().textContent).toBe('The HCP-MMP areas could not be shown.');
    expect(meta().getAttribute('data-error')).toBe('true');
    expect(error).toHaveBeenCalled();
    expect(world.session.state.notice?.action).toBe('reload');
    // The profile is still there to read, and the next function clears the failure.
    expect(document.activeElement).toBe(title());
    world.hold.reveal = null;
    await open(world.domains.domains[1]!.id);
    expect(meta().getAttribute('data-error')).toBe('false');
    error.mockRestore();
  });
});

describe('Restore', () => {
  test('is offered once a function is open, and puts the previous view back with focus on the function row', async () => {
    mount();
    expect(restore()).toBeNull();
    await open(few().id);
    expect(restore()!.textContent!.trim()).toBe('Restore previous view');
    restore()!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => world.session.state.selectedFunction).toBeNull();
    await expect.poll(() => document.activeElement).toBe(rowOf(few().id));
    expect(restore()).toBeNull();
    expect(world.session.state.notice?.text).toBe('Previous view restored.');
  });

  test('REGION-3 · a function opened from a region’s row hands focus back to that row; one gone leaves the list’s', async () => {
    mount();
    const regionRow = document.getElementById('selected-name')!;
    const back = vi.fn(async () => {
      regionRow.focus();
      return true;
    });
    await world.explorer.openFunction(few().id, back);
    await userEvent.click(restore()!);
    await expect.poll(() => back.mock.calls.length).toBe(1);
    await expect.poll(() => world.session.state.selectedFunction).toBeNull();
    expect(document.activeElement).toBe(regionRow);

    await world.explorer.openFunction(few().id, async () => false);
    await userEvent.click(restore()!);
    await expect.poll(() => document.activeElement).toBe(rowOf(few().id));
  });

  test('focus goes to the field when the row has gone', async () => {
    mount();
    await open(few().id);
    await search('zzzqqq');
    await userEvent.click(restore()!);
    await expect.poll(() => document.activeElement).toBe(fieldElement());
  });

  test('stays in the page and keeps focus while it runs and when it fails', async () => {
    mount();
    await open(few().id);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    world.reader.apply.mockImplementationOnce(async () => [{ error: new Error('cut') } as never]);
    const button = restore()!;
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect
      .poll(() => meta().textContent)
      .toBe('The previous view could not be fully restored.');
    expect(restore()).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    // A second try, with the reader working, succeeds.
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => world.session.state.selectedFunction).toBeNull();
    error.mockRestore();
  });

  test('says it is unavailable while another run is in flight', async () => {
    mount();
    await open(few().id);
    const gate = deferred();
    world.hold.reveal = () => gate.promise;
    area().focus();
    await userEvent.keyboard('{Enter}');
    expect(restore()!.getAttribute('aria-disabled')).toBe('true');
    const before = world.reader.apply.mock.calls.length;
    restore()!.click();
    expect(world.reader.apply.mock.calls.length).toBe(before);
    gate.resolve();
    await expect.poll(() => restore()!.getAttribute('aria-disabled')).toBeNull();
    world.hold.reveal = null;
  });

  test('is French in French', async () => {
    mount('fr');
    await open(few().id);
    expect(restore()!.textContent!.trim()).toBe('Rétablir la vue précédente');
  });
});

describe('compare', () => {
  const pair = ['working-memory', 'attention'];

  test('a checkbox row under the pointer keeps its study count: it has no chevron to make room for', async () => {
    mount();
    await userEvent.click(compareToggle());
    const [row] = pair.map(rowOf) as [HTMLElement];
    await userEvent.hover(row);
    expect(getComputedStyle(row.querySelector('.group-count')!).visibility).toBe('visible');
    await userEvent.click(compareToggle());
    await userEvent.hover(rowOf(pair[0]!));
    expect(getComputedStyle(rowOf(pair[0]!).querySelector('.group-count')!).visibility).toBe(
      'hidden',
    );
  });

  test('Compare turns the rows into checkboxes that take two functions, and Cancel forgets them', async () => {
    mount();
    expect(compareOpen()).toBeNull();
    await userEvent.click(compareToggle());
    expect(compareToggle().getAttribute('aria-pressed')).toBe('true');
    expect(compareToggle().textContent!.trim()).toBe('Cancel');
    // The overview cannot be compared, so its row leaves.
    expect(document.querySelector(`[data-function="${ALL_DOMAINS}"]`)).toBeNull();
    const [first, second] = pair.map(rowOf) as [HTMLElement, HTMLElement];
    expect(first.getAttribute('role')).toBe('checkbox');
    expect(first.getAttribute('aria-checked')).toBe('false');
    expect(compareOpen()!.getAttribute('aria-disabled')).toBe('true');
    // A control at the panel's height, its edge drawn while it waits, so it never reads as plain text.
    expect(compareOpen()!.getBoundingClientRect().height).toBeGreaterThanOrEqual(32);
    expect(getComputedStyle(compareOpen()!).borderTopWidth).toBe('1px');
    expect(document.querySelector('.compare-picked')!.textContent!.trim()).toBe(
      'Choose two functions or terms to compare',
    );

    await userEvent.click(first);
    expect(first.getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('.compare-picked')!.textContent).toContain('Working memory');
    expect(document.querySelector('.compare-hint')!.textContent).toBe(
      'Choose one more function or term',
    );
    expect(world.session.state.selectedFunction).toBeNull();
    await userEvent.click(second);
    expect(world.explorer.picked).toEqual(pair);
    expect(compareOpen()!.getAttribute('aria-disabled')).toBeNull();
    expect(document.querySelector('.compare-picked')!.textContent).toContain(
      'Working memory · Attention',
    );
    expect(document.querySelector('.compare-hint')!.textContent).toBe(
      'Ready to compare. Remove either selection to replace it.',
    );
    await expectAxeCleanOnce('dark', 390);
    // A full pair takes no third; unticking frees a place.
    const third = rowOf(few().id);
    expect(third.getAttribute('aria-disabled')).toBe('true');
    expect(third.tabIndex).toBe(-1);
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(0);
    // Playwright refuses to click a control marked disabled, so the press is dispatched directly.
    third.click();
    flushSync();
    expect(third.getAttribute('aria-checked')).toBe('false');
    await userEvent.click(first);
    expect(world.explorer.picked).toEqual([pair[1]]);
    expect(third.getAttribute('aria-disabled')).toBeNull();
    expect(third.tabIndex).toBe(0);

    await userEvent.click(compareToggle());
    expect(world.explorer.picked).toEqual([]);
    expect(compareOpen()).toBeNull();
    expect(rowOf(pair[0]!).getAttribute('role')).toBeNull();
  });

  test('a pick survives a search, so a searched term can be compared with a curated function', async () => {
    mount();
    await userEvent.click(compareToggle());
    await userEvent.click(rowOf(pair[0]!));
    await search('action');
    await userEvent.click(rowOf('term:action'));
    expect(world.explorer.picked).toEqual([pair[0], 'term:action']);
  });

  test('removing a filtered choice keeps the other selection and the query ready to replace', async () => {
    mount();
    await userEvent.click(compareToggle());
    await userEvent.click(rowOf('working-memory'));
    await search('action');
    await userEvent.click(rowOf('term:action'));
    expect(rowOf('working-memory')).toBeNull();
    const remove = row('Remove Working memory from comparison');
    remove.element().focus();
    await userEvent.keyboard('{Enter}');
    expect(world.explorer.picked).toEqual(['term:action']);
    expect(compareOpen()!.getAttribute('aria-disabled')).toBe('true');
    await expect.element(field()).toHaveFocus();
    expect(fieldElement().value).toBe('action');
    expect([fieldElement().selectionStart, fieldElement().selectionEnd]).toEqual([0, 6]);
    await userEvent.keyboard('attention');
    await userEvent.click(rowOf('attention'));
    expect(world.explorer.picked).toEqual(['term:action', 'attention']);
    expect(compareOpen()!.getAttribute('aria-disabled')).toBeNull();
  });

  test('a phone can remove either selection without opening its keyboard', async () => {
    await page.viewport(320, 568);
    mount();
    await userEvent.click(compareToggle());
    for (const id of pair) await userEvent.click(rowOf(id));
    for (const name of ['Attention', 'Working memory']) {
      const remove = row(`Remove ${name} from comparison`);
      expect(remove.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      await userEvent.click(remove);
      expect(document.activeElement).not.toBe(fieldElement());
    }
    expect(world.explorer.picked).toEqual([]);
    expect(rowOf('attention').getAttribute('aria-checked')).toBe('false');
    expect(compareOpen()!.getAttribute('aria-disabled')).toBe('true');
  });

  test('Compare opens the comparison: its heading takes focus, its meta line counts the shared areas', async () => {
    mount();
    await userEvent.click(compareToggle());
    for (const id of pair) await userEvent.click(rowOf(id));
    await userEvent.click(compareOpen()!);
    expect(document.activeElement).toBe(title());
    expect(title()!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Working memory · Attention');
    await expect.poll(() => meta().textContent).toMatch(/^Both reach \d+ areas?.* at z\s≥\s3$/);
    expect(world.session.state.selectedFunction).toBe(`compare:${pair.join(',')}`);
    expect(methods()).toHaveLength(1);
    // One Neurosynth page per compared function, in order.
    expect(neurosynth().map((link) => link.getAttribute('href'))).toEqual([
      'https://neurosynth.org/analyses/terms/working%20memory/',
      'https://neurosynth.org/analyses/terms/attention/',
    ]);
    await expectAxeCleanOnce('light', 1280);
    const shared = document.querySelector('[data-compare-section="shared"]')!;
    const sharedRows = shared.querySelectorAll('[data-function-region]');
    expect(sharedRows.length).toBeGreaterThan(0);
    // A shared area says both z, each named for a screen reader.
    expect(sharedRows[0]!.querySelectorAll('.area-z').length).toBe(2);
    expect(sharedRows[0]!.textContent).toMatch(/, Working memory z .*, Attention z /);
    // Both z columns keep one width, whichever rows carry a second digit before the decimal.
    const widths = [...shared.querySelectorAll('.area-z')].map(
      (z) => z.getBoundingClientRect().width,
    );
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5);
    // Each function links to its own profile.
    await userEvent.click(
      document.querySelector<HTMLElement>('.profile [data-function="attention"]')!,
    );
    expect(world.session.state.selectedFunction).toBe('attention');
  });

  test('a curated function beside a clinical group: each map’s caveat under its name; one kind, one caveat', async () => {
    mount();
    const caveats = () =>
      [...document.querySelectorAll('.profile .note.caveat')].map((note) =>
        note.textContent!.replace(/\s+/g, ' ').trim(),
      );
    await world.explorer.openFunction('compare:language,term:aphasia');
    await expect.poll(() => meta().textContent).toMatch(/^Both reach/);
    expect(caveats().slice(0, 2)).toEqual([
      'Language. Activation maps show where studies report activation, not activity in this brain or what damage would impair.',
      'aphasia. A clinical group: its studies mostly compare people with the condition with healthy people. The map shows where they report coordinates, of activation but also of atrophy, metabolism or white matter, not where damage causes the condition.',
    ]);
    await world.explorer.openFunction('compare:language,working-memory');
    await expect.poll(() => title()!.textContent).toMatch(/Working memory/);
    expect(caveats()).toEqual([]);
    expect(document.querySelector('.profile .summary')!.textContent).toMatch(
      /^Activation maps show where studies report activation.+A map’s z and the number of areas it reaches both grow with the number of studies/s,
    );
  });

  test('Restore returns focus to Compare, with the picks kept', async () => {
    mount();
    await userEvent.click(compareToggle());
    for (const id of pair) await userEvent.click(rowOf(id));
    await userEvent.click(compareOpen()!);
    await expect.poll(() => meta().textContent).toMatch(/^Both reach/);
    await userEvent.click(restore()!);
    await expect.poll(() => world.session.state.selectedFunction).toBeNull();
    await expect.poll(() => document.activeElement).toBe(compareOpen());
    expect(world.explorer.picked).toEqual(pair);
  });
});

describe('accessibility', () => {
  // Two runs per state, which together cover both themes, both widths and both languages.
  test.each([
    ['the list', 'en', 'light', 1280],
    ['the list', 'fr', 'dark', 390],
    ['an open profile with its areas', 'en', 'light', 1280],
    ['an open profile with its areas', 'fr', 'dark', 390],
    ['a search', 'en', 'light', 1280],
    ['a search', 'fr', 'dark', 390],
  ] as const)('axe: %s, %s, %s, %i px', async (state, lang, theme, width) => {
    mount(lang);
    if (state === 'an open profile with its areas') {
      await userEvent.click(rowOf(many().id));
      await expect.poll(() => meta().textContent).toMatch(/HCP-MMP/);
      await userEvent.click(document.querySelector('summary')!);
    } else if (state === 'a search') {
      await search('aphasia');
    }
    await expectAxeCleanOnce(theme, width);
  });

  test('forced colours and more contrast keep the open row, a ticked pick and the focus ring visible', async () => {
    mount();
    await open(few().id);
    await withMedia([{ name: 'forced-colors', value: 'active' }], async () => {
      expect(getComputedStyle(rowOf(few().id)).outlineStyle).toBe('solid');
      await userEvent.click(compareToggle());
      await userEvent.click(rowOf(few().id));
      const pick = rowOf(few().id).querySelector<HTMLElement>('.pick')!;
      expect(getComputedStyle(pick).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      await userEvent.click(compareToggle());
      fieldElement().focus();
      await userEvent.keyboard('{ArrowDown}');
      expect(getComputedStyle(document.activeElement!).outlineStyle).toBe('solid');
    });
    await withMedia([{ name: 'prefers-contrast', value: 'more' }], async () => {
      await expectAxeCleanOnce('light', 1280);
      await expectAxeCleanOnce('dark', 390);
    });
  });

  test('only the overview says it combines several term maps', async () => {
    mount();
    const notes = () => [...document.querySelectorAll('.about .note')].map((n) => n.textContent);
    await open(few().id);
    expect(notes().join(' ')).not.toContain('combines several term maps');
    await open(ALL_DOMAINS);
    expect(notes().join(' ')).toContain('The overview combines several term maps');
  });

  test('the main caveat stands above the areas; the method, the other caveats and the citation are folded under them', async () => {
    mount();
    await open('language');
    const caveat = document.querySelector('.profile .summary')!;
    expect(caveat.textContent).toContain('not activity in this brain or what damage would impair');
    const areas = document.querySelector('.profile .areas')!;
    expect(caveat.compareDocumentPosition(areas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const about = document.querySelector<HTMLDetailsElement>('.about details')!;
    expect(about.open).toBe(false);
    await userEvent.click(about.querySelector('summary')!);
    for (const words of [
      'clinical groups included',
      'A region does not serve only that function',
      'from Neurosynth',
      'The map was never tuned to match these findings',
      'Yarkoni T',
    ])
      expect(about.textContent).toContain(words);
  });

  test('targets: 24 px or more with a fine pointer', async () => {
    mount();
    await open(many().id);
    await userEvent.click(page.getByText(/^\d+ more$/));
    await search('x');
    const targets = [...document.querySelectorAll<HTMLElement>('button, summary')].filter((b) =>
      b.checkVisibility(),
    );
    expect(targets.length).toBeGreaterThan(3);
    for (const target of targets)
      expect(target.getBoundingClientRect().height, target.outerHTML).toBeGreaterThanOrEqual(24);
  });

  test('targets: 44 px with a coarse pointer, asserted with touch emulation', async () => {
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.viewport(390, 844);
    try {
      mount();
      expect(matchMedia('(pointer: coarse)').matches).toBe(true);
      await open(many().id);
      await userEvent.click(page.getByText(/^\d+ more$/));
      const check = (selector: string) => {
        const targets = [...document.querySelectorAll<HTMLElement>(selector)].filter((e) =>
          e.checkVisibility(),
        );
        expect(targets.length, selector).toBeGreaterThan(0);
        for (const target of targets) {
          expect(target.getBoundingClientRect().height, target.outerHTML).toBeGreaterThanOrEqual(
            44,
          );
        }
      };
      check('.function-row');
      check('.function-area');
      check('summary');
      check('.restore');
      await userEvent.click(rowOf(many().id));
      await search('lang');
      check('.compare-toggle');
      check('.search-clear');
      const clear = document.querySelector<HTMLElement>('.search-clear')!.getBoundingClientRect();
      expect(clear.width).toBeGreaterThanOrEqual(44);
      const toggle = compareToggle().getBoundingClientRect();
      expect(toggle.width).toBeGreaterThanOrEqual(44);
      expect(toggle.top).toBeGreaterThanOrEqual(clear.bottom);
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await page.viewport(1280, 800);
    }
  });

  test('200 % text with the WCAG 1.4.12 spacing: names wrap, nothing is clipped or overflows', async () => {
    mount();
    await open(many().id);
    await userEvent.click(page.getByText(/^\d+ more$/));
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = `html { font-size: 200%; }
      * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
      p { margin-bottom: 2em !important; }`;
    document.body.style.width = '320px';
    try {
      for (const element of document.querySelectorAll<HTMLElement>(
        'button, summary, h2, h3, p, label',
      )) {
        // Hidden words are read, not drawn: they clip by design.
        if (!element.checkVisibility() || element.closest('.visually-hidden')) continue;
        expect(element.scrollWidth, element.outerHTML).toBeLessThanOrEqual(element.clientWidth + 1);
        // A name that grows is taller, never cut: no fixed height on any control.
        if (element.matches('button, summary')) {
          expect(element.scrollHeight, element.outerHTML).toBeLessThanOrEqual(
            element.clientHeight + 1,
          );
        }
      }
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth + 1);
    } finally {
      style.remove();
      document.body.style.width = '';
    }
  });
});
