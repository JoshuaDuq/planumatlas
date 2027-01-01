// The Deficits panels in Chromium: the list and its search, the profile, the region hand-offs, Restore
// and the related list, over the real catalogs.
import { FINDING_COLORS } from '../../lib/core/clinical/catalog.ts';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import authored from '../../../../data/neuropsychology.yaml';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import { splitClinicalData } from '../../lib/core/clinical/prose.ts';
import type { AuthoredClinicalData, ClinicalProse } from '../../lib/core/clinical/types.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { cdp, page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import manifest from '../../../test/fixtures/cdmd-manifest.json';
import { deferred } from '../../../test/deferred.ts';
import { currentItem } from '../../lib/core/workspace.ts';
import { expectAxeClean, withMedia } from '../../lib/ui/a11y-test-support.ts';
import type { Manifest } from '../../lib/types/index.ts';
import '../../app/layout.css';
import { loadProfileBody } from './profile-body.svelte.ts';
import type { Fixture } from './deficits-test-support.ts';
import Harness from './deficits-test-support.svelte';

type Props = Omit<Parameters<typeof Harness>[1], 'manifest' | 'onready'>;

async function mount(props: Props = {}): Promise<Fixture> {
  let fixture!: Fixture;
  render(Harness, {
    manifest: manifest as unknown as Manifest,
    onready: (ready: Fixture) => (fixture = ready),
    ...props,
  } as never);
  await expect.poll(() => fixture).toBeDefined();
  // A chunk of its own: these tests read the evidence, not how it arrives.
  await loadProfileBody();
  if (!props.readProse) {
    await expect.poll(() => fixture.explorer.deps.prose.state.status).toBe('ready');
  }
  return fixture;
}

beforeEach(() => page.viewport(1280, 800));

const field = () => document.querySelector('input[type="search"]') as HTMLInputElement;
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="list"] .row')];
const row = (id: string) =>
  document.querySelector<HTMLElement>(`[data-deficit="${id}"] .row`) as HTMLElement;
const heading = () => document.querySelector('h2.clinical-profile-name') as HTMLElement;
const meta = () => document.querySelector('.clinical-profile [role="status"]') as HTMLElement;
/** One finding's row, by its place in the profile. */
const finding = (index = 0) =>
  document.querySelectorAll<HTMLElement>('article.association summary')[index]!;
const openFindings = () =>
  [...document.querySelectorAll<HTMLElement>('article.association')]
    .filter((article) => article.querySelector('details')!.open)
    .map((article) => article.dataset.association);
const announced = () => document.querySelector('.visually-hidden[role="status"]')!.textContent;
/** Two animation frames: styles and layout have been applied. */
const settled = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

describe('the list', () => {
  test('groups the deficits under headings, each group named by its heading, and states its scope', async () => {
    await mount();
    const groups = document.querySelectorAll(
      '[data-testid="list"] [role="group"][aria-labelledby]',
    );
    expect(groups.length).toBeGreaterThan(3);
    for (const group of groups) {
      const label = document.getElementById(group.getAttribute('aria-labelledby')!)!;
      expect(label.tagName).toBe('H3');
    }
    expect(rows()).toHaveLength(222);
    expect(document.querySelector('.scope-note')!.textContent).toContain(
      '222 profiles of adult acquired deficits',
    );
    expect(document.querySelector('[role="group"][aria-label="Deficits"]')).not.toBeNull();
    await expect.element(page.getByRole('searchbox', { name: /search deficits/i })).toBeVisible();
  });

  test('explains a hit in a keyword, finding or network, and restores the ordinary domain', async () => {
    await mount();
    const caption = () => row('amnesia').querySelector('.secondary')!.textContent;
    for (const [query, expected] of [
      ['hippocampus', 'Keyword · hippocampus'],
      ['ca1', 'Finding · Anterograde amnesia after bilateral CA1 injury'],
      ['memory pathway', 'Network · Hippocampal–diencephalic memory pathway'],
      ['memory', 'Memory'],
      ['', 'Memory'],
    ] as const) {
      await userEvent.fill(field(), query);
      await expect.poll(caption).toBe(expected);
    }
  });

  test('the source of a French match is visible and part of the button name', async () => {
    await page.viewport(320, 568);
    const { view } = await mount();
    view.lang = 'fr';
    await page.getByRole('searchbox', { name: /Rechercher un déficit/ }).fill('hippocampe');
    const result = page.getByRole('button', { name: 'Amnésie Mot-clé · hippocampe' });
    await expect.element(result).toBeVisible();
    expect(result.element().scrollWidth).toBeLessThanOrEqual(result.element().clientWidth);
  });

  test('marks the matched words in the name, domain or explanation without changing the button name', async () => {
    const { view } = await mount();
    view.lang = 'fr';
    const search = page.getByRole('searchbox', { name: /Rechercher un déficit/ });
    for (const [query, expected] of [
      ['AMNE', 'Amné'],
      ['memoire', 'Mémoire'],
      ['CA1', 'CA1'],
      ['voie mnesique', 'Voie mnésique'],
    ] as const) {
      await search.fill(query);
      const result = row('amnesia');
      expect(result.querySelector('mark')?.textContent).toBe(expected);
      if (query === 'AMNE') await expect.element(result).toHaveAccessibleName('Amnésie Mémoire');
    }
    await search.fill('claude bernard horner');
    expect(row('central-horner-syndrome').querySelector('mark')!.textContent).toBe(
      'Claude Bernard-Horner',
    );
    await search.fill('voie mnesique');
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      const mark = row('amnesia').querySelector('mark')!;
      expect(getComputedStyle(mark).textDecorationLine).toBe('underline');
    });
    await search.fill('');
    expect(row('amnesia').querySelector('mark')).toBeNull();
  });

  test('typing filters the list, drops the scope note and says the count once typing pauses', async () => {
    await mount();
    await userEvent.fill(field(), 'dysphag');
    await expect.poll(() => rows().length).toBe(1);
    expect(document.querySelector('.scope-note')).toBeNull();
    expect(announced()).toBe('');
    await expect.poll(announced, { timeout: 2000 }).toBe('1 deficit');
  });

  test('Escape clears a filled field and keeps focus; the cleared list says its count', async () => {
    const { calls } = await mount();
    field().focus();
    await userEvent.keyboard('dysphag');
    await expect.poll(announced, { timeout: 2000 }).toBe('1 deficit');
    await userEvent.keyboard('{Escape}');
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
    expect(calls.at(-1)).toBe('query:');
    await expect.poll(announced, { timeout: 2000 }).toBe('222 deficits');
  });

  test('an equal sentence for a different query is said again', async () => {
    await mount();
    field().focus();
    await userEvent.keyboard('dysphag');
    await expect.poll(announced, { timeout: 2000 }).toBe('1 deficit');
    // Stands for the screen reader having spoken it: only a new write is said again.
    document.querySelector('.visually-hidden[role="status"]')!.textContent = '';
    await userEvent.fill(field(), 'astasi');
    await expect.poll(() => rows().length).toBe(1);
    await expect.poll(announced, { timeout: 2000 }).toBe('1 deficit');
  });

  test('focusSearch (the / key) focuses the field and selects its text', async () => {
    const { explorer } = await mount();
    await userEvent.fill(field(), 'aphas');
    (document.querySelector('.row') as HTMLElement).focus();
    explorer.focusSearch();
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 5]);
  });

  test('the / hint is shown', async () => {
    await mount();
    expect(document.querySelector('kbd.shortcut')!.textContent).toBe('/');
  });

  test('Escape on an empty field is left to the page', async () => {
    await mount();
    field().focus();
    const events: boolean[] = [];
    window.addEventListener('keydown', (event) => events.push(event.defaultPrevented), {
      once: true,
    });
    await userEvent.keyboard('{Escape}');
    expect(events).toEqual([false]);
  });

  test('Down from the field and Enter reach the first row; Up from the first row returns; the rows are one Tab stop', async () => {
    await mount();
    field().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows()[0]);
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows()[1]);
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(field());
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(rows()[0]);
    await userEvent.keyboard('{ArrowDown}{Tab}');
    expect(rows()).not.toContain(document.activeElement);
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(rows()[1]);
  });

  test('typing an exact name brings its group first and Enter reaches that profile', async () => {
    await mount();
    await userEvent.fill(field(), 'aphasi');
    expect(rows()[0]).not.toBe(row('aphasia'));
    await userEvent.keyboard('a');
    expect(rows()[0]).toBe(row('aphasia'));
    expect(document.activeElement).toBe(field());
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(row('aphasia'));
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => heading().textContent!.trim()).toBe('Aphasia');
  });

  test('the field shows its own name and aria-controls the list', async () => {
    await mount();
    expect(field().getAttribute('aria-label')).toBe('Search deficits');
    expect(field().placeholder).toBe('Search deficits');
    expect(field().getAttribute('aria-controls')).toBe(
      document.querySelector('[role="group"][aria-label="Deficits"]')!.id,
    );
  });

  test('each group is a list of its deficits', async () => {
    await mount();
    const groups = [...document.querySelectorAll('[role="group"][aria-labelledby]')];
    expect(groups.length).toBeGreaterThan(3);
    for (const group of groups) {
      const items = group.querySelectorAll('ul > li');
      expect(items.length).toBeGreaterThan(0);
      expect(group.querySelectorAll('ul > li > button.row')).toHaveLength(items.length);
    }
    expect(document.querySelectorAll('ul > li > button.row')).toHaveLength(222);
  });

  test('one clear control: the custom button, with the native cancel hidden', async () => {
    await mount();
    expect(document.querySelector('.search-clear, .clear')).toBeNull();
    await userEvent.fill(field(), 'aphas');
    const clear = page.getByRole('button', { name: 'Clear search' });
    await expect.element(clear).toBeVisible();
    const hidden = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .flatMap((rule) => (rule instanceof CSSLayerBlockRule ? [...rule.cssRules] : [rule]))
      .some(
        (rule) =>
          rule instanceof CSSStyleRule &&
          rule.selectorText.includes('::-webkit-search-cancel-button') &&
          rule.style.display === 'none',
      );
    expect(hidden).toBe(true);
    await clear.click();
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
  });

  test('no match: a title, a hint, and a suggestion that fills the field and keeps focus there', async () => {
    const { calls } = await mount();
    await userEvent.fill(field(), 'aphazia');
    await expect.poll(() => rows().length).toBe(0);
    expect(document.querySelector('.empty-title')!.textContent).toBe('No match for “aphazia”');
    expect(document.querySelector('.empty')!.textContent).toContain('Try another term');
    await expect.poll(announced, { timeout: 2000 }).toBe('No match');
    await page.getByRole('button', { name: /Did you mean/ }).click();
    expect(calls.at(-1)).toMatch(/^query:./);
    expect(document.activeElement).toBe(field());
  });

  test('with nothing here, a matching tab stands under the field and the correction before the advice', async () => {
    await mount({ functionMatches: 1 });
    await userEvent.fill(field(), 'aphazia');
    const correction = page.getByRole('button', { name: /Did you mean/ });
    const functions = page.getByRole('button', { name: 'Show in Functions, 1 match' });
    await expect.element(correction).toBeVisible();
    // The title speaks for this tab only: another one has a match.
    expect(document.querySelector('.empty-title')!.textContent).toBe(
      'No match for “aphazia” in Deficits',
    );
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(correction).toHaveFocus();
    const box = (node: Element) => node.getBoundingClientRect();
    const hint = page.getByText(/Try another term/).element();
    expect(box(functions.element()).top).toBeGreaterThanOrEqual(box(field()).bottom);
    expect(box(functions.element()).bottom).toBeLessThanOrEqual(box(correction.element()).top);
    expect(box(correction.element()).bottom).toBeLessThanOrEqual(box(hint).top);
  });

  test('a query other activation maps match offers the Functions tab', async () => {
    const { calls } = await mount({ functionMatches: 3 });
    await userEvent.fill(field(), 'memory');
    await expect
      .poll(announced, { timeout: 2000 })
      .toContain('Functions: 3 activation maps match “memory”');
    await page.getByRole('button', { name: 'Show in Functions, 3 matches' }).click();
    expect(calls.at(-1)).toBe('search-functions:memory');
  });

  test('the arrow keys go from the field to the rows; Tab reaches the other tabs between them', async () => {
    await mount({ functionMatches: 1 });
    await userEvent.fill(field(), 'memory');
    const functions = page.getByRole('button', { name: 'Show in Functions, 1 match' });
    await expect.element(functions).toBeVisible();
    field().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows()[0]);
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(field());
    // The field's own clear button comes first.
    await userEvent.keyboard('{Tab}{Tab}');
    await expect.element(functions).toHaveFocus();
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(rows()[0]);
  });

  test('registers the open deficit as the workspace’s current item', async () => {
    const { view } = await mount();
    expect(currentItem()).toBeNull();
    view.selectedDeficit = 'aphasia';
    await expect.poll(() => currentItem()).toBe(row('aphasia'));
    expect(row('aphasia').getAttribute('aria-current')).toBe('true');
  });
});

test('the default brain places every profile, so the list says none is elsewhere', async () => {
  await mount();
  expect(document.querySelector('[data-deficit="hemichorea"]')).not.toBeNull();
  expect(document.querySelector('.scope-note')!.textContent!.trim()).toBe(
    '222 profiles of adult acquired deficits',
  );
});

test('on a brain without the subthalamic nucleus, the list leaves hemichorea out and says one profile is on CDMD only', async () => {
  const note = () => document.querySelector('.scope-note');
  await loadTemplateCopy('mni152');
  let fixture: Fixture | undefined;
  const full = manifest as unknown as Manifest;
  render(Harness, {
    manifest: { ...full, regions: full.regions.filter(({ id }) => !id.endsWith(':subthalamic')) },
    complete: false,
    onready: (ready: Fixture) => (fixture = ready),
  } as never);
  await expect.poll(() => fixture).toBeDefined();
  expect(note()!.textContent!.trim()).toBe(
    '221 profiles of adult acquired deficits. 1 more profile maps structures this template does not have, and is on CDMD sub_013 only.',
  );
  expect(document.querySelector('[data-deficit="hemichorea"]')).toBeNull();
});

describe('opening a deficit', () => {
  test.each([
    ['cdmd', 'Reference anatomy.'],
    ['your-scan', 'Findings from other people, placed on your scan.'],
  ])('a profile on %s opens its caution with "%s"', async (anatomy, caution) => {
    onTestFinished(() => loadTemplateCopy('mni152'));
    await loadTemplateCopy(anatomy);
    await mount();
    await row('motor-neglect').click();
    await expect
      .poll(() => document.querySelector('.clinical-content .caveat')?.textContent)
      .toMatch(new RegExp(`^${caution}`));
  });

  test('a finding without parcel-level evidence shows its publications and no region buttons beside a mapped one', async () => {
    const { view } = await mount();
    await row('motor-neglect').click();
    await expect.poll(() => heading().textContent!.trim()).toBe('Motor neglect');
    const finding = (id: string) =>
      document.querySelector<HTMLElement>(`article.association[data-association="${id}"]`)!;
    const unmapped = finding('motor-neglect-parietal');
    expect(unmapped.querySelectorAll('button.region')).toHaveLength(0);
    expect(unmapped.querySelector('.regions')!.textContent!.trim()).toBe('Not mapped to a region');
    expect(finding('motor-neglect-putamen').querySelectorAll('button.region')).toHaveLength(1);
    unmapped.querySelector<HTMLElement>('summary')!.click();
    expect(unmapped.querySelectorAll('article.publication')).toHaveLength(3);
    view.lang = 'fr';
    await expect.poll(() => heading().textContent!.trim()).toBe('Négligence motrice');
    expect(unmapped.querySelector('.regions')!.textContent!.trim()).toBe(
      'Rattaché à aucune région',
    );
  });

  test('a finding whose regions another level draws has a hatched swatch until that level is shown', async () => {
    const { view, explorer } = await mount();
    await row('holmes-tremor').click();
    const swatch = () =>
      document.querySelector<HTMLElement>(
        '[data-association="holmes-tremor-pontine"] .network-swatch',
      )!;
    await expect.poll(swatch).not.toBeNull();
    explorer.deps.excursions.pickPaint(null);
    expect(getComputedStyle(swatch()).backgroundImage).toContain('repeating-linear-gradient');
    view.detail = 'nextbrain';
    await expect.poll(() => getComputedStyle(swatch()).backgroundImage).toBe('none');
  });

  test('the squares are empty while the brain does not wear the deficit’s colours', async () => {
    const { view, explorer } = await mount();
    await row('aphasia').click();
    await expect.poll(() => document.querySelectorAll('.association').length).toBeGreaterThan(1);
    const fills = () =>
      [...document.querySelectorAll('.association .network-swatch')].map(
        (swatch) => getComputedStyle(swatch).backgroundColor,
      );
    explorer.deps.excursions.pickPaint(null);
    await expect.poll(() => fills()[0]).toBe(`rgb(${FINDING_COLORS[0]!.join(', ')})`);
    view.paint = null;
    await expect.poll(() => new Set(fills())).toEqual(new Set(['rgba(0, 0, 0, 0)']));
    expect(
      getComputedStyle(document.querySelector('.association .network-swatch')!).boxShadow,
    ).not.toBe('none');
  });

  test('the heading takes focus once the profile for that deficit is in the page', async () => {
    const { calls } = await mount();
    await row('aphasia').click();
    expect(calls).toContain('deficit:aphasia');
    await expect.poll(() => document.activeElement).toBe(heading());
    expect(heading().textContent!.trim()).toBe('Aphasia');
    expect(heading().tabIndex).toBe(-1);
    expect(row('aphasia').getAttribute('aria-current')).toBe('true');
    // Another deficit: focus goes to its heading, not the previous one's.
    await row('amnesia').click();
    await expect.poll(() => heading().textContent!.trim()).toBe('Amnesia');
    expect(document.activeElement).toBe(heading());
  });

  test('the profile starts at its top', async () => {
    await mount();
    const rail = document.querySelector<HTMLElement>('[data-testid="detail"]')!;
    await row('neglect').click();
    await expect.poll(() => rail.scrollHeight).toBeGreaterThan(rail.clientHeight);
    rail.scrollTop = 200;
    await row('aphasia').click();
    await expect.poll(() => rail.scrollTop).toBe(0);
  });

  test('a notice arriving after preparation keeps the focused profile heading in view', async () => {
    let release!: (value: boolean) => void;
    const { explorer } = await mount({
      hold: [{ id: 'aphasia', release: new Promise((resolve) => (release = resolve)) }],
    });
    const opened = explorer.openDeficit('aphasia');
    await expect.poll(() => document.activeElement).toBe(heading());
    const rail = document.querySelector<HTMLElement>('[data-testid="detail"]')!;
    const notice = document.createElement('p');
    notice.style.height = `${rail.clientHeight}px`;
    rail.prepend(notice);
    expect(heading().getBoundingClientRect().bottom).toBeGreaterThan(
      rail.getBoundingClientRect().bottom,
    );
    release(true);
    await opened;
    expect(heading().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      rail.getBoundingClientRect().bottom,
    );
  });

  test('the meta line says what is opening, then the side and what the stage shows', async () => {
    let release!: (value: boolean) => void;
    const { view } = await mount({
      hold: [{ id: 'aphasia', release: new Promise((resolve) => (release = resolve)) }],
    });
    await row('aphasia').click();
    await expect.poll(() => meta().textContent).toBe('Opening anatomy…');
    release(true);
    await expect.poll(() => meta().textContent).toBe('Left hemisphere · 7 regions visible');
    expect(meta().getAttribute('role')).toBe('status');
    // The same mounted region is updated in place: it is the one the first text went into.
    view.hemisphere = 'right';
    await expect.poll(() => meta().textContent).toBe('Left hemisphere · 0 of 7 regions visible');
    view.hemisphere = 'left';
  });

  test('the meta line counts what is painted, in the paint’s own words', async () => {
    const { view } = await mount();
    view.paint = {
      id: 'deficit:aphasia',
      colors: new Map([['destrieux:left:38', [1, 2, 3]]]),
    } as never;
    await row('aphasia').click();
    await expect.poll(() => meta().textContent).toBe('Left hemisphere · 1 region coloured');
  });

  test('a later open overtakes an earlier one: only the latest reports', async () => {
    let release!: (value: boolean) => void;
    let releaseLatest!: (value: boolean) => void;
    const { explorer } = await mount({
      hold: [
        { id: 'aphasia', release: new Promise((resolve) => (release = resolve)) },
        { id: 'amnesia', release: new Promise((resolve) => (releaseLatest = resolve)) },
      ],
    });
    await row('aphasia').click();
    await row('amnesia').click();
    await expect.poll(() => heading().textContent!.trim()).toBe('Amnesia');
    release(false);
    await settled();
    // The overtaken run settled, but the latest is still preparing: the line still says so.
    expect(explorer.opening).toBe(true);
    expect(meta().textContent).toBe('Opening anatomy…');
    releaseLatest(true);
    await expect.poll(() => explorer.opening).toBe(false);
    expect(meta().textContent).toMatch(/regions? visible$/);
  });

  test('entry point: openDeficit(id) opens, scrolls, focuses the heading and awaits the preparation', async () => {
    const { explorer, calls } = await mount();
    await explorer.openDeficit('amnesia');
    expect(calls).toEqual(['deficit:amnesia']);
    expect(document.activeElement).toBe(heading());
  });

  test('a closed finding states its regions and what it rests on; open, its regions are buttons named with their side', async () => {
    await mount();
    await row('visual-extinction').click();
    const article = document.querySelector<HTMLElement>('article.association')!;
    expect(article.querySelector('.network-swatch')!.getAttribute('aria-hidden')).toBe('true');
    // Every finding is right-sided, so the profile states it once and the rows drop it.
    await expect.poll(() => meta().textContent).toMatch(/^Right hemisphere · /);
    const places = article.querySelector('[data-places]')!.textContent!;
    expect(places).not.toContain('Right');
    expect(article.querySelector('[data-basis]')!.textContent).toMatch(
      /\d\s.+(study|studies|case)/,
    );
    finding().click();
    flushSync();
    expect(article.querySelector('[data-places]')).toBeNull();
    const region = article.querySelector<HTMLElement>('button.region')!;
    expect(region.getAttribute('aria-label')).toMatch(/^Open region: .+ · Right$/);
    expect(places).toContain(region.textContent!.trim());
    expect(
      page.getByRole('heading', { level: 3, name: 'Lesion and clinical evidence' }).elements(),
    ).toHaveLength(1);
  });

  test('a finding on one side of a profile with both sides states it closed and open', async () => {
    await mount();
    await row('neglect').click();
    const places = () => document.querySelector('article.association [data-places]')!.textContent;
    expect(places()).toMatch(/Right · Angular gyrus/);
    finding(0).click();
    flushSync();
    expect(
      places()!
        .replace(/^[\s,]+/, '')
        .trim(),
    ).toBe('Right');
  });

  test('a finding on injuries to either side says so, and its row names a main site that is not drawn', async () => {
    await mount();
    await row('optic-ataxia').click();
    const places = () =>
      document
        .querySelector('article.association [data-places]')!
        .textContent!.replace(/^[\s,]+/, '')
        .trim();
    expect(places()).toBe('Either side · Angular gyrus, Superior occipital gyrus, Precuneus');
    await row('hemiparesis').click();
    await expect
      .poll(places)
      .toMatch(/^Left, right or both · .+ · Not drawn: internal capsule and corona radiata$/);
    finding(0).click();
    flushSync();
    expect(places()).toBe('Left, right or both · Not drawn: internal capsule and corona radiata');
  });

  test('the clinical caveat stands under the profile title, before its findings', async () => {
    await mount();
    await row('aphasia').click();
    const caveats = document.querySelectorAll('.clinical-content .caveat');
    expect(caveats).toHaveLength(1);
    expect(caveats[0]!.previousElementSibling).toBe(meta());
  });

  test('opening a finding shows it alone on the brain and closes the one before; closing it shows them all', async () => {
    const { view } = await mount();
    await row('aphasia').click();
    finding(0).click();
    await expect.poll(openFindings).toEqual(['aphasia-comprehension']);
    expect(view.selectedFinding).toBe('aphasia-comprehension');
    finding(3).click();
    await expect.poll(openFindings).toEqual(['aphasia-naming']);
    expect(view.selectedFinding).toBe('aphasia-naming');
    finding(3).click();
    await expect.poll(openFindings).toEqual([]);
    expect(view.selectedFinding).toBeNull();
  });

  test('a finding with no region opens with every finding still on the brain', async () => {
    const { view } = await mount();
    await row('neglect').click();
    finding(0).click();
    await expect.poll(() => view.selectedFinding).not.toBeNull();
    finding(5).click();
    await expect.poll(openFindings).toHaveLength(1);
    expect(finding(5).closest('details')!.open).toBe(true);
    expect(view.selectedFinding).toBeNull();
  });

  test('Related activation maps open the Functions explorer with that map', async () => {
    const { calls } = await mount();
    await row('aphasia').click();
    await page.getByText(/^Related activation maps/).click();
    await page.getByRole('button', { name: 'Language' }).click();
    expect(calls.at(-1)).toBe('function:language');
  });

  test('a deficit a guided circuit names lists that circuit after its findings, and the row opens its first landmark', async () => {
    const { view, calls } = await mount();
    await row('hemiparesis').click();
    const section = document.querySelector<HTMLElement>('[data-deficit-circuits]')!;
    const findings = document.querySelector('article.association')!;
    expect(
      findings.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(section.querySelector('summary')!.textContent).toContain('Guided circuits');
    section.querySelector('summary')!.click();
    const links = () =>
      [...section.querySelectorAll('button')].map((link) => link.textContent!.trim());
    expect(links()).toEqual(['Corticospinal descent and crossing']);
    view.lang = 'fr';
    await expect.poll(links).toEqual(['Descente corticospinale et croisement']);
    section.querySelector('button')!.click();
    expect(calls.at(-1)).toBe('landmark:corticospinal:0');
  });

  test('every circuit that names the deficit has a row; a deficit none names has no section', async () => {
    await mount();
    await row('aphasia').click();
    expect(document.querySelectorAll('[data-deficit-circuits] button')).toHaveLength(2);
    await row('acalculia').click();
    await expect.poll(() => heading().dataset.deficit).toBe('acalculia');
    expect(document.querySelector('[data-deficit-circuits]')).toBeNull();
  });

  test('no inner landmarks: sections carry no accessible name of their own', async () => {
    await mount();
    await row('aphasia').click();
    expect(document.querySelectorAll('.clinical-profile section[aria-labelledby]')).toHaveLength(0);
    expect(document.querySelectorAll('.clinical-profile section[aria-label]')).toHaveLength(0);
  });
});

describe('Compare deficits', () => {
  const compare = () => page.getByRole('button', { name: 'Compare deficits' });

  test('opens the comparison from the profile', async () => {
    const { view } = await mount();
    view.selectedDeficit = 'aphasia';
    await compare().click();
    await expect.element(page.getByRole('dialog')).toBeVisible();
  });

  test('a compared finding says its side and what it rests on', async () => {
    const { view } = await mount();
    view.selectedDeficit = 'aphasia';
    await compare().click();
    await userEvent.click(page.getByRole('dialog').getByRole('button', { name: /^Acalculia/ }));
    const naming = () =>
      [...document.querySelectorAll('dialog summary')].find((summary) =>
        summary.textContent!.trim().startsWith('Naming pictures'),
      )?.textContent;
    await expect
      .poll(naming)
      .toMatch(/Left hemisphere · 1\slesion-mapping study \(n\s=\s\d+\), qualified\sby\s1/);
  });

  test('another deficit opened while the dialog’s chunk loads ends the request', async () => {
    const rejected = vi.fn((event: PromiseRejectionEvent) => event.preventDefault());
    addEventListener('unhandledrejection', rejected);
    onTestFinished(() => removeEventListener('unhandledrejection', rejected));
    const { view } = await mount();
    view.selectedDeficit = 'aphasia';
    flushSync();
    (compare().element() as HTMLElement).click();
    view.selectedDeficit = 'amnesia';
    flushSync();
    await import('./EvidenceComparison.svelte');
    await settled();
    expect(rejected).not.toHaveBeenCalled();
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  test('a panel hidden while the dialog’s chunk loads leaves it shut', async () => {
    const { view } = await mount();
    view.selectedDeficit = 'aphasia';
    flushSync();
    const button = compare().element() as HTMLElement;
    const profile = button.closest<HTMLElement>('.clinical-profile')!;
    button.click();
    profile.parentElement!.hidden = true;
    await import('./EvidenceComparison.svelte');
    await settled();
    profile.parentElement!.hidden = false;
    expect(document.querySelector('dialog[open]')).toBeNull();
  });
});

describe('evidence', () => {
  test('each finding’s summary is named by the finding', async () => {
    await mount();
    await row('neglect').click();
    const titles = [...document.querySelectorAll('article.association h4')].map(
      (title) => title.textContent!,
    );
    expect(new Set(titles).size).toBe(6);
    titles.forEach((title, index) =>
      expect(finding(index).textContent!.trim().startsWith(title)).toBe(true),
    );
  });

  test('a toggled disclosure stays open across a language change and closes for another deficit', async () => {
    const { view } = await mount();
    await row('neglect').click();
    const first = document.querySelector<HTMLDetailsElement>('.clinical-profile details')!;
    first.querySelector('summary')!.click();
    await expect.poll(() => first.open).toBe(true);
    view.lang = 'fr';
    await expect.poll(() => heading().textContent!.trim()).toBe('Négligence spatiale');
    expect(document.querySelector<HTMLDetailsElement>('.clinical-profile details')!.open).toBe(
      true,
    );
    expect(finding().textContent).toMatch(/études? lésion–symptôme/);
    await row('aphasia').click();
    await expect.poll(() => heading().textContent!.trim()).toMatch(/Aphasie/);
    await row('neglect').click();
    await expect.poll(() => heading().textContent!.trim()).toBe('Négligence spatiale');
    // The bound `open` is applied once the page has settled.
    await settled();
    expect(document.querySelector<HTMLDetailsElement>('.clinical-profile details')!.open).toBe(
      false,
    );
  });

  test('publications link out with the new tab said in words, and English titles are marked in French', async () => {
    const { view } = await mount();
    await row('aphasia').click();
    finding().click();
    const link = document.querySelector<HTMLAnchorElement>('article.publication a')!;
    expect(link.target).toBe('_blank');
    expect(link.href).toMatch(/^https:\/\/doi\.org\//);
    expect(link.textContent).toContain('(opens in a new tab)');
    expect(link.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(link.querySelector('[lang]')).toBeNull();
    view.lang = 'fr';
    await expect.poll(() => link.textContent).toContain('(s’ouvre dans un nouvel onglet)');
    expect(link.querySelector('[lang="en"]')).not.toBeNull();
    expect(document.querySelector('article.publication p.note')!.getAttribute('lang')).toBe(null);
    expect(
      document.querySelectorAll('article.publication p.note[lang="en"]').length,
    ).toBeGreaterThan(0);
  });

  test('the profile links the English methods page, said so in French', async () => {
    const { view } = await mount();
    await row('aphasia').click();
    const methods = () =>
      document.querySelector<HTMLAnchorElement>('.clinical-profile .methods a')!;
    expect(methods().getAttribute('href')).toBe('/docs/features/deficits.html');
    expect(methods().hreflang).toBe('en');
    expect(methods().textContent).toBe('Method and limits (opens in a new tab)');
    view.lang = 'fr';
    await expect
      .poll(() => methods().textContent)
      .toBe('Méthode et limites (en anglais) (s’ouvre dans un nouvel onglet)');
  });
});

describe('the findings’ text, downloaded after the profile', () => {
  const { prose } = splitClinicalData(authored as AuthoredClinicalData);
  /** A download the test settles, asked for again by each Retry. */
  function download() {
    const reads: ReturnType<typeof deferred<ClinicalProse>>[] = [];
    return {
      reads,
      readProse: () => {
        reads.push(deferred());
        return reads.at(-1)!.promise;
      },
    };
  }
  const evidence = () =>
    document.querySelector<HTMLElement>('article.association[data-association] details')!;

  test.each([
    {
      lang: 'en',
      loading: 'Loading study details…',
      failed: 'The study details could not be downloaded.',
      retry: 'Retry',
    },
    {
      lang: 'fr',
      loading: 'Chargement du détail des études…',
      failed: 'Le détail des études n’a pas pu être téléchargé.',
      retry: 'Réessayer',
    },
  ] as const)(
    'an opened finding says it is loading, then that it failed, and Retry brings it ($lang)',
    async ({ lang, loading, failed, retry }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      onTestFinished(() => void vi.restoreAllMocks());
      const { reads, readProse } = download();
      const { view } = await mount({ readProse });
      // Asked for as the tab opens, before a deficit is chosen.
      expect(reads).toHaveLength(1);
      view.lang = lang;
      await row('neglect').click();
      await expect.poll(() => heading()).toBeTruthy();
      const id = document.querySelector<HTMLElement>('article.association')!.dataset.association!;
      finding().click();
      await expect
        .poll(() => evidence().querySelector('[role="status"]')?.textContent)
        .toBe(loading);
      expect(evidence().querySelector('h5')).toBeNull();

      reads[0]!.reject(new AssetError('asset-fetch', 'cut off'));
      await expect
        .poll(() => evidence().querySelector('[role="alert"]')?.textContent?.trim())
        .toBe(failed);
      await expectAxeClean();
      const button = evidence().querySelector<HTMLElement>('[role="alert"] ~ button')!;
      expect(button.textContent!.trim()).toBe(retry);
      button.click();
      await expect
        .poll(() => evidence().querySelector('[role="status"]')?.textContent)
        .toBe(loading);
      expect(document.activeElement).toBe(finding());

      reads[1]!.resolve(prose);
      await expect
        .poll(() => evidence().textContent)
        .toContain(prose.associations[id]!.limitation[lang]);
      expect(evidence().querySelector('[role="alert"], [role="status"]')).toBeNull();
      expect(reads).toHaveLength(2);
    },
  );

  test('a file a newer deploy replaced offers Reload, and records that do not match offer neither', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => void vi.restoreAllMocks());
    for (const [error, buttons] of [
      [new AssetError('asset-updated', 'gone'), ['Reload']],
      [new Error('Invalid clinical catalog'), []],
    ] as const) {
      await mount({ readProse: () => Promise.reject(error) });
      await row('neglect').click();
      await expect.poll(() => finding()).toBeTruthy();
      finding().click();
      await expect.poll(() => evidence().querySelector('[role="alert"]')).toBeTruthy();
      expect(
        [...evidence().querySelectorAll('.finding-evidence button, [role="alert"] ~ button')].map(
          (button) => button.textContent!.trim(),
        ),
      ).toEqual(buttons);
      cleanup();
    }
  });

  test('a comparison waits for the text before it offers its papers or its CSV', async () => {
    const { reads, readProse } = download();
    const { view } = await mount({ readProse });
    view.selectedDeficit = 'aphasia';
    await page.getByRole('button', { name: 'Compare deficits' }).click();
    const dialog = page.getByRole('dialog');
    await userEvent.click(dialog.getByRole('button', { name: /^Acalculia/ }));
    await expect.element(dialog.getByRole('status')).toHaveTextContent('Loading study details…');
    expect(dialog.getByRole('button', { name: /CSV/ }).query()).toBeNull();
    reads[0]!.resolve(prose);
    await expect.element(dialog.getByRole('button', { name: /CSV/ })).toBeVisible();
  });
});

describe('opening a region from the profile', () => {
  test('the region’s name takes focus, scrolled to the top of its view', async () => {
    const { calls } = await mount();
    await row('aphasia').click();
    finding().click();
    await page
      .getByRole('button', { name: /^Open region: Middle temporal gyrus/ })
      .first()
      .click();
    expect(calls.at(-1)).toBe('region:destrieux:left:38');
    await expect.poll(() => document.activeElement?.id).toBe('region-title');
    // Scrolled to the top of the detail view, not left where it was.
    const rail = document.querySelector<HTMLElement>('[data-testid="detail"]')!;
    expect(
      document.getElementById('region-title')!.getBoundingClientRect().top -
        rail.getBoundingClientRect().top,
    ).toBeLessThan(2);
  });

  test('Aphasia leads to the stroke cases of the region its row names, and only Aphasia does', async () => {
    const { view, calls } = await mount();
    const link = () => document.querySelector<HTMLButtonElement>('[data-stroke-cases] button');
    await row('acalculia').click();
    await expect.poll(() => heading().dataset.deficit).toBe('acalculia');
    expect(link()).toBeNull();
    await row('aphasia').click();
    await expect.poll(link).not.toBeNull();
    const region = manifest.regions.find(({ id }) => id === 'destrieux:left:34')!;
    expect(region.source_name).toBe('G_temp_sup-Lateral');
    await expect.poll(() => link()!.hasAttribute('aria-disabled')).toBe(false);
    expect(link()!.textContent).toMatch(
      /^\s*Stroke cases\s+Lateral aspect of the superior temporal gyrus · Left\s*$/,
    );
    view.lang = 'fr';
    await expect.poll(() => link()!.textContent).toMatch(/^\s*Cas d’AVC\s.*temporal.* · Gauche/);
    link()!.click();
    // The section opens once the region is in front, not before.
    await expect.poll(() => calls.slice(-2)).toEqual(['region:destrieux:left:34', 'reveal cases']);
  });

  test('while Aphasia opens, its stroke cases row says it is unavailable and does nothing', async () => {
    let release!: (value: boolean) => void;
    const { calls } = await mount({
      hold: [{ id: 'aphasia', release: new Promise((resolve) => (release = resolve)) }],
    });
    await row('aphasia').click();
    const link = document.querySelector<HTMLElement>('[data-stroke-cases] button')!;
    expect(link.getAttribute('aria-disabled')).toBe('true');
    link.click();
    release(true);
    await expect.poll(() => link.hasAttribute('aria-disabled')).toBe(false);
    expect(calls.filter((call) => /^(region:|reveal)/.test(call))).toEqual([]);
  });

  test('a region that cannot be opened reveals no stroke cases', async () => {
    const { calls } = await mount({ failWith: new Error('x') });
    await row('aphasia').click();
    const link = document.querySelector<HTMLElement>('[data-stroke-cases] button')!;
    // Unavailable until the profile's own paint is ready.
    await expect.poll(() => link.hasAttribute('aria-disabled')).toBe(false);
    link.click();
    await expect.poll(() => calls.some((call) => call.startsWith('failure:'))).toBe(true);
    await settled();
    expect(calls).not.toContain('reveal cases');
  });

  test('without a cohort, Aphasia has no link to the stroke cases', async () => {
    await mount({ strokeCases: false });
    await row('aphasia').click();
    await expect.poll(() => heading().dataset.deficit).toBe('aphasia');
    expect(document.querySelector('[data-stroke-cases]')).toBeNull();
  });

  test('while a deficit opens, region buttons keep focus and say they are unavailable', async () => {
    let release!: (value: boolean) => void;
    const { calls } = await mount({
      hold: [{ id: 'amnesia', release: new Promise((resolve) => (release = resolve)) }],
    });
    await row('aphasia').click();
    await expect.poll(() => document.activeElement).toBe(heading());
    await row('amnesia').click();
    await expect
      .poll(() => document.querySelector('button.region')!.getAttribute('aria-disabled'))
      .toBe('true');
    finding().click();
    flushSync();
    const disabled = document.querySelector<HTMLButtonElement>('button.region')!;
    expect(disabled.disabled).toBe(false);
    disabled.focus();
    expect(document.activeElement).toBe(disabled);
    disabled.click();
    expect(calls.filter((call) => call.startsWith('region:'))).toEqual([]);
    release(true);
    await expect
      .poll(() => document.querySelector('button.region')!.hasAttribute('aria-disabled'))
      .toBe(false);
  });

  test('a failure is worded for the reader on the meta line and heard by offerReload; focus stays put', async () => {
    const { calls } = await mount({ failWith: new Error('Unknown clinical region: x') });
    await row('aphasia').click();
    await expect.poll(() => document.activeElement).toBe(heading());
    finding().click();
    flushSync();
    const button = document.querySelector<HTMLButtonElement>('button.region')!;
    button.focus();
    button.click();
    await expect.poll(() => calls.some((call) => call.startsWith('failure:'))).toBe(true);
    await expect.poll(() => meta().textContent).toMatch(/Could not/);
    expect(meta().textContent).not.toContain('Unknown clinical region');
    expect(meta().className).toContain('error');
    expect(document.activeElement).toBe(button);
  });
});

describe('the Linked MRI', () => {
  test("a deficit's profile opens the Linked MRI on its paint, without motion at a key press", async () => {
    const { calls } = await mount();
    expect(document.querySelector('.clinical-profile .linked-mri')).toBeNull();
    await row('aphasia').click();
    const button = page.getByRole('button', { name: 'Linked MRI' });
    await userEvent.click(button);
    expect(calls.at(-1)).toBe('mri:aphasia:null:false');
    (button.element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    expect(calls.at(-1)).toBe('mri:aphasia:null:true');
  });
});

describe('the meta line', () => {
  test('a failure belongs to its profile: another language or deficit clears it', async () => {
    const { view } = await mount({ failWith: new Error('Unknown clinical region: x') });
    await row('aphasia').click();
    await expect.poll(() => document.activeElement).toBe(heading());
    document.querySelector<HTMLButtonElement>('button.region')!.click();
    await expect.poll(() => meta().className).toContain('error');
    view.lang = 'fr';
    await expect.poll(() => meta().className).not.toContain('error');
    expect(meta().textContent).toMatch(/^Hémisphère gauche · /);
    document.querySelector<HTMLButtonElement>('button.region')!.click();
    await expect.poll(() => meta().className).toContain('error');
    // Not through the runner, which would clear the failure itself.
    view.selectedDeficit = 'amnesia';
    await expect.poll(() => meta().className).not.toContain('error');
  });

  test('is one region updated in place across deficits and languages', async () => {
    const { view } = await mount();
    await row('aphasia').click();
    const node = meta();
    await expect.poll(() => node.textContent).toMatch(/^Left hemisphere/);
    await row('dystonia').click();
    await expect.poll(() => node.textContent).toMatch(/^Either side/);
    view.lang = 'fr';
    await expect.poll(() => node.textContent).toMatch(/^L’un ou l’autre côté/);
    expect(meta()).toBe(node);
    expect(node.isConnected).toBe(true);
  });
});

describe('Restore previous view', () => {
  test('is offered while a deficit is open and focuses the row of the deficit just left', async () => {
    const { calls } = await mount();
    expect(document.querySelector('.clinical-restore')).toBeNull();
    await row('aphasia').click();
    const restore = page.getByRole('button', { name: 'Restore previous view' });
    await restore.click();
    expect(calls.at(-1)).toBe('restore');
    await expect.poll(() => document.activeElement).toBe(row('aphasia'));
  });

  test('REGION-7 · a deficit reached from a region’s function returns focus to that region’s row', async () => {
    const regionRow = vi.fn(async () => {
      document.getElementById('region-title')!.focus();
      return true;
    });
    await mount({ regionRow });
    await row('aphasia').click();
    await page.getByRole('button', { name: 'Restore previous view' }).click();
    await expect.poll(() => regionRow.mock.calls.length).toBe(1);
    expect(document.activeElement?.id).toBe('region-title');
  });

  test('while it runs it stays, keeps focus, draws as unavailable and ignores a second press', async () => {
    let release!: () => void;
    const { calls } = await mount({
      restoreHold: new Promise<void>((resolve) => (release = () => resolve())),
    });
    await row('aphasia').click();
    await expect.poll(() => document.activeElement).toBe(heading());
    const restore = document.querySelector<HTMLButtonElement>('.clinical-restore')!;
    restore.focus();
    restore.click();
    await expect.poll(() => restore.getAttribute('aria-disabled')).toBe('true');
    expect(meta().textContent).toBe('Restoring the previous view…');
    const ink = (color: string) => {
      const probe = document.body.appendChild(document.createElement('span'));
      probe.style.color = color;
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    };
    expect(getComputedStyle(restore).color).toBe(ink('var(--text-tertiary)'));
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      expect(getComputedStyle(restore).color).toBe(ink('GrayText'));
    });
    expect(restore.disabled).toBe(false);
    restore.click();
    await settled();
    expect(calls.filter((call) => call === 'restore')).toHaveLength(1);
    expect(document.activeElement).toBe(restore);
    release();
    await expect.poll(() => document.querySelector('.clinical-restore')).toBeNull();
  });

  test('a failed restore says so on the meta line and focus stays on Restore', async () => {
    const { calls } = await mount({ restoreFails: new Error('boom') });
    await row('aphasia').click();
    await expect.poll(() => document.activeElement).toBe(heading());
    const restore = document.querySelector<HTMLButtonElement>('.clinical-restore')!;
    restore.focus();
    restore.click();
    await expect
      .poll(() => meta().textContent)
      .toBe('The previous view could not be fully restored.');
    expect(meta().className).toContain('error');
    expect(calls).toContain('failure:boom');
    expect(document.activeElement).toBe(restore);
  });

  test('is not offered when no earlier scene is held', async () => {
    await mount({ restorable: false });
    await row('aphasia').click();
    expect(document.querySelector('.clinical-restore')).toBeNull();
  });
});

describe('the selected region’s deficits', () => {
  const region = (id: string) =>
    (manifest as unknown as Manifest).regions.find((entry) => entry.id === id)!;
  const group = () =>
    document.querySelector<HTMLElement>('[data-testid="list"] [data-region-deficits]');
  const ids = (root: ParentNode) =>
    [...root.querySelectorAll<HTMLElement>('[data-deficit]')].map((item) => item.dataset.deficit);
  const showAll = () => group()?.querySelector<HTMLElement>('.show-all') ?? null;

  test('DEF-34 · a first group lists the deficits involving the region, in the list’s own order', async () => {
    const { view, explorer, calls } = await mount();
    // The left short insular gyri: aphasia and eleven more.
    view.selectedRegion = region('destrieux:left:18');
    await expect.poll(group).not.toBeNull();
    const first = document.querySelector('[data-testid="list"] [role="group"][aria-labelledby]')!;
    expect(first).toBe(group());
    expect(document.getElementById(first.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Involving this region',
    );
    showAll()!.click();
    await expect.poll(() => ids(group()!).length).toBe(13);
    const involving = new Set(
      [...explorer.involved('destrieux:left:18')].flatMap((id) =>
        explorer.deps.clinical.forRegion(id).map((association) => association.deficit),
      ),
    );
    expect(ids(group()!)).toContain('aphasia');
    await expectAxeClean();
    // Each keeps its place: the full list's rows, filtered.
    const listed = ids(document.querySelector('[data-testid="list"]')!).slice(13);
    expect(listed).toHaveLength(222);
    expect(ids(group()!)).toEqual(listed.filter((id) => involving.has(id!)));
    group()!.querySelector<HTMLElement>('[data-deficit="aphasia"] .row')!.click();
    expect(calls.at(-1)).toBe('deficit:aphasia');
  });

  test('DEF-35 · nothing selected, a region with no deficit, or a search: no group', async () => {
    const { view } = await mount();
    expect(group()).toBeNull();
    expect(rows()).toHaveLength(222);
    view.selectedRegion = region('destrieux:left:-1');
    await settled();
    expect(group()).toBeNull();
    view.selectedRegion = region('destrieux:left:12');
    await expect.poll(group).not.toBeNull();
    view.clinicalQuery = 'aphasia';
    await expect.poll(group).toBeNull();
  });

  test('DEF-36 · more than eight show eight and “Show all N”, which shows the rest and moves focus to the first of them', async () => {
    const { view } = await mount();
    // The left opercular inferior frontal gyrus: 11 deficits.
    view.selectedRegion = region('destrieux:left:12');
    await expect.poll(() => ids(group()!).length).toBe(8);
    expect(showAll()!.textContent!.trim()).toBe('Show all 11');
    showAll()!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => ids(group()!).length).toBe(11);
    expect(showAll()).toBeNull();
    expect(document.activeElement).toBe(group()!.querySelectorAll('.row')[8]);
    // Exactly eight: all shown, no command. Another region starts folded again.
    view.selectedRegion = region('destrieux:left:37');
    await expect.poll(() => ids(group()!).length).toBe(8);
    expect(showAll()).toBeNull();
    view.selectedRegion = region('destrieux:left:12');
    await expect.poll(() => showAll()).not.toBeNull();
    view.lang = 'fr';
    await expect.poll(() => showAll()!.textContent!.trim()).toBe('Afficher les 11');
    expect(group()!.querySelector('h3')!.textContent).toBe('Touchant cette région');
  });
});

describe('related deficits', () => {
  test('a region folds its linked deficits into one disclosure, and a link opens the profile', async () => {
    const { view, calls } = await mount();
    view.explorer = 'anatomy';
    view.selectedRegion = (manifest as unknown as Manifest).regions.find(
      (region) => region.id === 'destrieux:left:38',
    )!;
    const section = document.querySelector<HTMLElement>('section.related')!;
    await expect.poll(() => section.hidden).toBe(false);
    const detail = page.getByTestId('detail');
    const link = detail.getByRole('button', { name: /Aphasia/ });
    await expect.element(link).not.toBeInTheDocument();
    const summary = section.querySelector<HTMLElement>('summary')!;
    expect(summary.textContent).toMatch(/^Linked deficits, .+\u00a0·\u00a0\d+\s*$/);
    await userEvent.click(summary);
    expect(section.getAttribute('aria-labelledby')).toBeNull();
    // Each row shows its chevron at rest, as a link does, not only on hover.
    const chevrons = [...section.querySelectorAll<HTMLElement>('.chevron')];
    expect(chevrons.length).toBeGreaterThan(0);
    expect(chevrons.map((chevron) => getComputedStyle(chevron).opacity)).toEqual(
      chevrons.map(() => '1'),
    );
    await link.click();
    expect(calls.at(-1)).toBe('deficit:aphasia');
    await expect.poll(() => document.activeElement).toBe(heading());
  });

  test('a region with no deficit has no section', async () => {
    const { view } = await mount();
    view.selectedRegion = (manifest as unknown as Manifest).regions.find(
      (region) => region.id === 'destrieux:left:-1',
    )!;
    await expect
      .poll(() => document.querySelector<HTMLElement>('section.related')!.hidden)
      .toBe(true);
  });
});

describe('quality', () => {
  async function opened() {
    const fixture = await mount();
    await row('neglect').click();
    for (const summary of document.querySelectorAll<HTMLElement>('summary')) summary.click();
    return fixture;
  }

  test('axe: the list, the profile with its evidence open, and the French list', async () => {
    const { view } = await opened();
    await expectAxeClean();
    view.lang = 'fr';
    await page.getByRole('searchbox').fill('mém');
    await expectAxeClean();
  });

  test('200 % text: nothing overflows its column', async () => {
    await opened();
    document.documentElement.style.fontSize = '200%';
    try {
      await settled();
      for (const rail of document.querySelectorAll<HTMLElement>('.rail')) {
        expect(rail.scrollWidth, 'horizontal overflow').toBeLessThanOrEqual(rail.clientWidth);
      }
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });

  test('text spacing (WCAG 1.4.12): no horizontal overflow and no clipped control', async () => {
    await opened();
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = `*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important}
      p{margin-bottom:2em !important}`;
    try {
      await settled();
      for (const rail of document.querySelectorAll<HTMLElement>('.rail')) {
        expect(rail.scrollWidth).toBeLessThanOrEqual(rail.clientWidth);
      }
      for (const control of document.querySelectorAll<HTMLElement>('button, summary, input')) {
        expect(control.scrollHeight, control.outerHTML.slice(0, 80)).toBeLessThanOrEqual(
          control.clientHeight + 1,
        );
      }
    } finally {
      style.remove();
    }
  });

  test('coarse pointer: every target is 44 px tall', async () => {
    await opened();
    await userEvent.fill(field(), 'a');
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true);
      await settled();
      const targets = document.querySelectorAll<HTMLElement>(
        'button, summary, input[type="search"], a',
      );
      expect(targets.length).toBeGreaterThan(10);
      for (const target of targets) {
        // The location bar sizes its own trailing button. A closed dialog draws nothing.
        if (target.closest('[hidden], .trailing, dialog:not([open])')) continue;
        expect(
          target.getBoundingClientRect().height,
          target.outerHTML.slice(0, 100),
        ).toBeGreaterThanOrEqual(43.5);
      }
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test('forced colours: the focused heading keeps the system highlight ring and Restore is link-coloured', async () => {
    await opened();
    await withMedia([{ name: 'forced-colors', value: 'active' }], async () => {
      const system = (color: string) => {
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.color = color;
        const resolved = getComputedStyle(probe).color;
        probe.remove();
        return resolved;
      };
      const restore = document.querySelector<HTMLElement>('.clinical-restore')!;
      expect(getComputedStyle(restore).color).toBe(system('LinkText'));
      // A key press makes the next programmatic focus a focus-visible one.
      heading().blur();
      await userEvent.keyboard('{Shift}');
      heading().focus();
      expect(heading().matches(':focus-visible')).toBe(true);
      expect(getComputedStyle(heading()).outlineColor).toBe(system('Highlight'));
    });
  });

  test('a focused row is never under its sticky group heading, walking down, up and coming back with Shift+Tab (WCAG 2.4.11)', async () => {
    await mount();
    const rail = document.querySelector<HTMLElement>('[data-testid="list"]')!;
    const expectClear = () => {
      const focused = document.activeElement as HTMLElement;
      const group = focused.closest('[role="group"][aria-labelledby]')!.querySelector('h3')!;
      expect(focused.classList.contains('row')).toBe(true);
      expect(
        focused.getBoundingClientRect().top,
        `${focused.textContent} under ${group.textContent}`,
      ).toBeGreaterThanOrEqual(group.getBoundingClientRect().bottom - 1);
      expect(focused.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        rail.getBoundingClientRect().bottom + 1,
      );
    };
    // Into the third group and back: two headings crossed each way with the rail scrolled under
    // them. Walking every row of the published list three times grew with each profile added,
    // past the 15 s a browser test is given once the suite runs in parallel.
    const groups = [...rail.querySelectorAll('[role="group"][aria-labelledby]')];
    const end = rows().indexOf(groups[2]!.querySelector<HTMLElement>('.row')!);
    expect(end).toBeGreaterThan(0);
    field().focus();
    await userEvent.keyboard('{ArrowDown}');
    for (let step = 0; step < end; step += 1) {
      await userEvent.keyboard('{ArrowDown}');
      expectClear();
    }
    // The rows went past the rail's height, so the headings were stuck over a scrolled list.
    expect(rail.scrollTop).toBeGreaterThan(0);
    for (let step = 0; step < end; step += 1) {
      await userEvent.keyboard('{ArrowUp}');
      expectClear();
    }
    // Left, scrolled under its heading, and reached again.
    const row = rows()[end];
    row.focus();
    await userEvent.keyboard('{Tab}');
    expect(rows()).not.toContain(document.activeElement);
    const heading = groups[2]!.querySelector('h3')!;
    rail.scrollTop += row.getBoundingClientRect().top - heading.getBoundingClientRect().top;
    expect(row.getBoundingClientRect().top).toBeLessThan(
      heading.getBoundingClientRect().bottom - 1,
    );
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(row);
    expectClear();
  });
});

// The CDP session keeps its emulation after a test; withMedia restores it, this keeps a stray one from leaking.
beforeEach(async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});
