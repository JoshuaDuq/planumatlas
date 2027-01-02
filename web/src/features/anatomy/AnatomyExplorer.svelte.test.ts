// The anatomy explorer in Chromium: the search over a real catalog against the APG combobox table.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { cdp, page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { tick } from 'svelte';
import type { Elsewhere } from '../../lib/core/elsewhere.ts';
import { expectAxeClean, withMedia } from '../../lib/ui/a11y-test-support.ts';
import { sectionRequest } from '../../lib/state/section-request.svelte.ts';
import { loadDefinitionSearch, loadSectionSearch } from './definition-search.svelte.ts';
import Fixture from './anatomy-explorer-test-support.svelte';

type Props = Parameters<typeof render<typeof Fixture>>[1];

const mount = (props: NonNullable<Props> = {}) => {
  const calls: string[] = [];
  render(Fixture, { calls, ...props });
  return calls;
};
const field = () =>
  page.getByRole('combobox', { name: /^(Search regions|Rechercher des régions)$/ });
const input = () => field().element() as HTMLInputElement;
const grid = () => document.querySelector<HTMLElement>('[role="treegrid"]')!;
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const optionNamed = (name: string | RegExp) => page.getByRole('option', { name });
/** A result's side keys, in their order. */
const keysOf = (option: Element) => [...option.querySelectorAll<HTMLElement>('.side-key')];
const armed = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '');
const announced = () => document.getElementById('announcer')!.textContent;
const visible = (element: Element) => element.checkVisibility();

async function search(text: string) {
  input().focus();
  await userEvent.keyboard(text);
}

beforeEach(async () => {
  await page.viewport(1280, 800);
});
afterEach(() => cleanup());

describe('results', () => {
  test('a query lists one option per structure, named name, sides and group, arms the first and takes the place of the tree', async () => {
    mount();
    expect(visible(grid())).toBe(true);
    await search('cuneus');
    const cuneus = optionNamed('Cuneus, left and right, Occipital');
    await expect.element(cuneus).toBeInTheDocument();
    expect(options()).toHaveLength(1);
    // The two sides make one match.
    await expect.poll(() => announced()).toBe('1 match.');
    // Its sides are the tree's keys, left before right.
    expect(keysOf(cuneus.element()).map((key) => key.textContent)).toEqual(['L', 'R']);
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(armed()).toBe(cuneus.element());
    expect(visible(grid())).toBe(false);
    // Escape empties the field and brings the tree back.
    await userEvent.keyboard('{Escape}');
    expect(input().value).toBe('');
    expect(visible(grid())).toBe(true);
    expect(document.activeElement).toBe(input());
  });

  test('the match is marked whatever its case and accents, and an alias says why a name that does not contain the query matched', async () => {
    mount({ lang: 'fr' });
    await search('CUNEUS');
    await expect.element(optionNamed(/^Cunéus, gauche/)).toBeInTheDocument();
    expect([...document.querySelectorAll('mark.query-match')].map((m) => m.textContent)).toEqual([
      'Cunéus',
    ]);
    cleanup();

    mount();
    await search('ifg');
    const row = optionNamed('Opercular part of the inferior frontal gyrus, IFG, left, Frontal');
    await expect.element(row).toBeInTheDocument();
    expect(row.element().querySelector('mark.query-match')?.textContent).toBe('IFG');
    expect(row.element().textContent).toContain('(IFG)');
  });

  test('a structure not on screen says why in its name and is revealed by Enter, not selected', async () => {
    const calls = mount({ settings: { internalVisible: false } });
    await search('putamen');
    const hidden = optionNamed(
      'Putamen, left and right: Internal anatomy hidden. Activate to reveal.',
    );
    await expect.element(hidden).toBeInTheDocument();
    // Not a native `title`: the reason is in the name, and the page's one tooltip carries it on hover.
    expect(document.querySelectorAll('[role="listbox"] [title]')).toHaveLength(0);
    expect(hidden.element().querySelector('[data-tooltip]')?.getAttribute('data-tooltip')).toBe(
      'Putamen, left and right: Internal anatomy hidden. Activate to reveal.',
    );
    expect(hidden.element().textContent).toContain('Internal anatomy hidden');
    expect(armed()).toBe(hidden.element());
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['reveal internal-hidden a:left:putamen']);
    // The reveal may still fail its download: the controller empties the query once it selects.
    expect(input().value).toBe('putamen');
  });

  test('SEARCH-3 · a structure whose layer is still to download is selected and keeps the query', async () => {
    const calls = mount();
    await search('raphe');
    await expect.element(optionNamed(/^Dorsal raphe/)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select n:midline:raphe']);
    expect(input().value).toBe('raphe');
  });

  test('a structure with one side on screen names that side; Enter chooses it, the other side’s key reveals it', async () => {
    const calls = mount({ settings: { hemisphere: 'right' } });
    await search('cuneus');
    const cuneus = optionNamed('Cuneus, right, Occipital');
    await expect.element(cuneus).toBeInTheDocument();
    expect(keysOf(cuneus.element()).map((key) => [key.textContent, key.dataset.state])).toEqual([
      ['L', 'hidden'],
      ['R', 'shown'],
    ]);
    // The side on screen is chosen, so Enter changes nothing unasked.
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select d:right:cuneus']);
    await search('cuneus');
    await expect.element(cuneus).toBeInTheDocument();
    keysOf(cuneus.element())[0]!.click();
    expect(calls).toEqual(['select d:right:cuneus', 'reveal hemisphere d:left:cuneus']);
  });

  test('another structure set’s namesakes follow under its name, with no reason on each row', async () => {
    const calls = mount();
    await search('putamen');
    await expect.element(optionNamed('Putamen, left and right, Basal ganglia')).toBeInTheDocument();
    const group = page.getByRole('group', { name: 'Also in Teaching set' });
    await expect.element(group).toBeInTheDocument();
    const other = group.getByRole('option');
    expect(other.element().querySelector('.second')?.textContent).toBe('Basal ganglia');
    // Its name still says why it is not on screen and what a press does.
    expect(other.element().getAttribute('aria-labelledby') ?? '').toBe('');
    await expect
      .element(other)
      .toHaveAccessibleName('Putamen, left and right: In Teaching set. Activate to reveal.');
    // The shown set's own comes first.
    expect(options()[0]!.textContent).toContain('Basal ganglia');
    expect(options()[0]!.closest('[role="group"]')).toBeNull();
    keysOf(other.element())[1]!.click();
    expect(calls).toEqual(['reveal other-detail l:right:putamen']);
  });

  test('a row too small for the cut is disabled: named as not shown, skipped by the arrows, and does nothing', async () => {
    const calls = mount();
    // "nucleus" is both a cut-only region that can be shown and one that cannot.
    await search('nucleus');
    const tiny = optionNamed('Tiny nucleus, left, not shown: Too small for the cut.');
    await expect.element(tiny).toBeInTheDocument();
    expect(tiny.element().getAttribute('aria-disabled')).toBe('true');
    // The armed one is the other, which a section can show.
    expect(armed()).not.toBe(tiny.element());
    await userEvent.keyboard('{ArrowDown}{ArrowUp}');
    expect(armed()).not.toBe(tiny.element());
    (tiny.element() as HTMLElement).click();
    expect(calls).toEqual([]);
    expect(input().value).toBe('nucleus');
  });

  test('Enter selects the armed region and empties the query; focus stays in the field', async () => {
    const calls = mount();
    await search('cuneus');
    await expect.element(optionNamed(/^Cuneus, left/)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select d:left:cuneus']);
    expect(input().value).toBe('');
    expect(visible(grid())).toBe(true);
    expect(document.activeElement).toBe(input());
  });

  test('a click on the row chooses the left, on a side’s key that side; focus stays in the field', async () => {
    const calls = mount();
    await search('cuneus');
    await optionNamed(/^Cuneus/).click({ position: { x: 8, y: 8 } });
    expect(calls).toEqual(['select d:left:cuneus']);
    expect(visible(grid())).toBe(true);
    expect(document.activeElement).toBe(input());
    await search('cuneus');
    await userEvent.click(keysOf(optionNamed(/^Cuneus/).element())[1]!);
    expect(calls).toEqual(['select d:left:cuneus', 'select d:right:cuneus']);
    expect(document.activeElement).toBe(input());
  });

  test('a typed side overrides the previous selection, with only its key shown', async () => {
    const calls = mount({ lang: 'fr', selected: 'd:left:cuneus' });
    await search('cuneus droit');
    const row = optionNamed('Cunéus, droite, Occipital').element();
    expect(armed()).toBe(row);
    expect(keysOf(row).map((key) => key.textContent)).toEqual(['D']);
    expect(row.querySelector('mark')?.textContent).toBe('Cunéus');
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select d:right:cuneus']);
  });

  test('a side named in search is revealed even when the opposite side is visible', async () => {
    const calls = mount({ settings: { hemisphere: 'left' } });
    await search('right cuneus');
    const row = optionNamed('Cuneus, right: Right hemisphere hidden. Activate to reveal.');
    await expect.element(row).toBeVisible();
    await userEvent.click(row);
    expect(calls).toEqual(['reveal hemisphere d:right:cuneus']);
  });

  test('a structure’s own press keeps the selected region’s side, as the tree’s row does', async () => {
    const calls = mount({ selected: 'd:right:cuneus' });
    await search('putamen');
    await expect.element(optionNamed(/^Putamen, left and right, Basal/)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select a:right:putamen']);
  });

  test('aria-selected marks the armed option only; the selected region’s structure is aria-current, its side’s key marked', async () => {
    mount({ selected: 'd:right:cuneus' });
    // Central sulcus ranks before Cuneus, so the armed option is not the selected one.
    await search('c');
    const cuneus = optionNamed(/^Cuneus, left and right/);
    await expect.element(cuneus).toBeInTheDocument();
    expect(
      options()
        .filter((option) => option.getAttribute('aria-selected') === 'true')
        .map((option) => option.textContent),
    ).toEqual([armed()!.textContent]);
    expect(armed()).not.toBe(cuneus.element());
    expect(options().filter((option) => option.getAttribute('aria-current') === 'true')).toEqual([
      cuneus.element(),
    ]);
    expect(keysOf(cuneus.element()).map((key) => key.dataset.selected)).toEqual([
      undefined,
      'true',
    ]);
  });
});

describe('what the brain is', () => {
  /** One part of About this data, once it is opened and its wording has come. */
  const part = async (name = 'Source') => {
    if (!document.querySelector('.about-parts')) {
      await userEvent.click(page.getByText('About this data'));
      await expect.poll(() => document.querySelector('.about-parts')).not.toBeNull();
    }
    return [...document.querySelectorAll('.about-parts dt')].find((dt) => dt.textContent === name)!
      .nextElementSibling!.textContent!;
  };
  const source = () => part();
  const methods = () => document.querySelector<HTMLAnchorElement>('.about-methods a')!.href;

  test('one person’s brain is said to be one person’s', async () => {
    mount();
    expect(await source()).toMatch(/^The brain is MGH CDMD sub_013/);
  });

  test('the MNI template is said to be an average, and where it comes from', async () => {
    await loadTemplateCopy('mni152');
    mount({ template: true });
    expect(await source()).toMatch(/^The ICBM 152 2009c nonlinear asymmetric template/);
  });

  test('a T1 says how it was made and that the results are model estimates, and opens its own methods', async () => {
    await loadTemplateCopy(SCAN_ANATOMY);
    mount({ scan: 'scan' });
    expect(await source()).toMatch(/^The file you opened\./);
    expect(await part('Shows')).toMatch(/^Your T1, labelled by Brainchop’s MindSnap/);
    expect(await part('Caution')).toMatch(
      /^The labels and surfaces are model estimates, .* Not for diagnosis\. Unoutlined lesions are .* Do not read asymmetry from them\.$/,
    );
    expect(methods()).toMatch(/your-scan/);
  });

  test('a scan with a NextBrain folder says which borders are the atlas’s; another scan does not', async () => {
    await loadTemplateCopy(SCAN_ANATOMY);
    const said = () => document.querySelector('.about-data')!.textContent;
    mount({ scan: 'scan' });
    await source();
    expect(said()).not.toMatch(/NextBrain/);
    cleanup();
    mount({ scan: 'scan', nextbrain: true });
    await source();
    expect(said()).toMatch(/come mostly from the atlas; a 1\u202fmm T1 shows little of them/);
  });

  test('a subject folder says it was read, not made', async () => {
    await loadTemplateCopy(SCAN_ANATOMY);
    mount({ scan: 'subject' });
    expect(await source()).toMatch(/^Your own FreeSurfer or FastSurfer run/);
    expect(methods()).toMatch(/your-scan/);
  });
});

describe('the sentences after the list', () => {
  test('nothing found anywhere: the title and a hint, a collapsed field, and both said once', async () => {
    mount();
    // Browsing and an all-blank field show no sentence.
    expect(document.querySelector('.empty, .empty-title')).toBeNull();
    await search(' ');
    expect(document.querySelector('.empty, .empty-title')).toBeNull();
    await userEvent.keyboard('{Backspace}');
    await search('zzzz');
    await expect.element(page.getByText('No match for “zzzz”')).toBeInTheDocument();
    await expect
      .element(
        page.getByText(/^Cranial nerves, meninges, cisterns and blood vessels are not drawn\./),
      )
      .toBeInTheDocument();
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(options()).toEqual([]);
    await expect
      .poll(() => announced())
      .toMatch(
        /^No match for “zzzz”\. Cranial nerves, meninges, cisterns and blood vessels are not drawn\./,
      );
  });

  test('a misspelt name is a guess: under “Did you mean”, said to be no match, and opened only from the arrows', async () => {
    const calls = mount();
    await search('cunues');
    const guess = page.getByRole('group', { name: 'Did you mean' }).getByRole('option');
    await expect.element(guess).toHaveAccessibleName('Cuneus, left and right, Occipital');
    expect(document.querySelector('.none-here')!.textContent).toBe('No match for “cunues”');
    await loadDefinitionSearch();
    await tick();
    expect(
      [...document.querySelectorAll('.search-group-heading')].map((heading) => heading.textContent),
    ).toEqual(['Did you mean']);
    expect(document.querySelector('.empty')).toBeNull();
    await expect.poll(() => announced()).toBe('No match for “cunues”. Did you mean Cuneus.');
    expect(armed()).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual([]);
    expect(input().value).toBe('cunues');
    await userEvent.keyboard('{ArrowDown}');
    expect(armed()).toBe(guess.element());
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select d:left:cuneus']);
  });

  test('a brainstem nucleus outlined on a donor section is found there, said not to be this brain, and opens it', async () => {
    const calls = mount({ brainstem: true });
    await search('hypoglossal nucleus');
    const option = page.getByRole('option', { name: 'Hypoglossal nucleus Open medulla' });
    await expect.element(option).toBeInTheDocument();
    expect(document.querySelector('.search-group-heading')!.textContent).toBe(
      'On a section of donor tissue, not this brain',
    );
    expect(document.querySelector('.none-here')!.textContent).toBe(
      'No region matches “hypoglossal nucleus” in Destrieux',
    );
    await expect
      .poll(announced)
      .toContain('On a section of donor tissue, not this brain. Hypoglossal nucleus.');
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select aseg:midline:16']);
    expect(sectionRequest.for('aseg:midline:16')).toEqual({
      region: 'aseg:midline:16',
      level: 'open-medulla',
      structure: 'hypoglossal',
    });
  });

  test.for([
    ['en', 'left hypoglossal nucleus', 'Hypoglossal nucleus Open medulla'],
    ['fr', 'noyau hypoglosse gauche', 'Noyau hypoglosse Bulbe rachidien ouvert'],
  ] as const)(
    'a side typed with the name of an outlined structure still finds its section (%s)',
    async ([lang, query, name]) => {
      mount({ brainstem: true, lang });
      await search(query);
      await expect.element(page.getByRole('option', { name })).toBeInTheDocument();
    },
  );

  test.for([
    ['en', 'facial nucleus', 'Facial nucleus Caudal pons, abducens and facial nuclei'],
    ['fr', 'noyau facial', 'Noyau facial Pont caudal, noyaux abducens et facial'],
  ] as const)(
    'where the only region so named cannot be chosen, Enter opens the section (%s)',
    async ([lang, query, name]) => {
      const calls = mount({ brainstem: true, lang });
      await search(query);
      const option = page.getByRole('option', { name });
      await expect.element(option).toBeInTheDocument();
      expect(options()).toHaveLength(2);
      expect(options()[1]!.getAttribute('aria-disabled')).toBe('true');
      expect(document.querySelector('.none-here')).toBeNull();
      await expect.poll(armed).toBe(option.element());
      await userEvent.keyboard('{Enter}');
      expect(calls).toEqual(['select aseg:midline:16']);
      expect(sectionRequest.for('aseg:midline:16')).toMatchObject({
        level: 'abducens-facial',
        structure: 'facial',
      });
    },
  );

  test.for([
    ['en', 'open medulla', 'Open medulla Brainstem level'],
    ['fr', 'bulbe ouvert', 'Bulbe rachidien ouvert Niveau du tronc cérébral'],
  ] as const)(
    'a level of the donor sections is found by its name and opens with nothing marked (%s)',
    async ([lang, query, name]) => {
      const calls = mount({ brainstem: true, lang });
      await search(query);
      await expect.element(page.getByRole('option', { name })).toBeInTheDocument();
      expect(options()).toHaveLength(1);
      await userEvent.keyboard('{Enter}');
      expect(calls).toEqual(['select aseg:midline:16']);
      expect(sectionRequest.for('aseg:midline:16')).toEqual({
        region: 'aseg:midline:16',
        level: 'open-medulla',
        structure: null,
      });
    },
  );

  test('the exact label of an outlined structure lists its section after the region so named, which Enter still selects', async () => {
    const calls = mount({ brainstem: true, lang: 'fr' });
    // Another name of the mesencephalic reticular formation begins with it.
    await search('noyau cunéiforme');
    await expect.poll(() => options().length).toBe(2);
    expect(options()[0]!.textContent).toContain('Formation réticulée mésencéphalique');
    await expect
      .element(options()[1]!)
      .toHaveAccessibleName(
        'Noyau cunéiforme Bulbe rachidien caudal, noyaux gracile et cunéiforme',
      );
    expect(armed()).toBe(options()[0]);
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select n:left:mrt']);
  });

  test('part of a label lists no section beside the region it names', async () => {
    mount({ brainstem: true, lang: 'fr' });
    await loadSectionSearch();
    await search('noyau cunéi');
    await expect.poll(() => options().length).toBe(1);
    await tick();
    expect(options()).toHaveLength(1);
  });

  test('a region whose definition has the word is armed, above the names it comes close to', async () => {
    mount({ planum: true });
    // In the definition of the planum temporale, and one letter from the fixture's Speach nucleus.
    await search('speech');
    await expect
      .poll(() => options().map((option) => option.querySelector('.title')!.textContent!.trim()))
      .toEqual(['Planum temporale', 'Speach nucleus']);
    expect(armed()).toBe(options()[0]);
    expect(document.querySelector('.none-here')!.textContent).toBe(
      'No region matches “speech” in Destrieux',
    );
  });

  test('the count is said after typing pauses, and only for a list that is complete', async () => {
    mount();
    await search('cuneus');
    await expect.poll(() => announced()).toBe('1 match.');
  });

  test('a region only another atlas draws is listed under that atlas, armed for Enter, and revealed by it', async () => {
    const calls = mount();
    await search('v1');
    // The only match is HCP-MMP's, and the atlas shown is Destrieux.
    await expect.element(page.getByText('No region matches “v1” in Destrieux')).toBeInTheDocument();
    expect(page.getByText(/Try another spelling/).elements()).toEqual([]);
    await expect.element(page.getByRole('group', { name: 'In HCP-MMP' })).toBeInTheDocument();
    await expect
      .poll(() => announced())
      .toBe('No region matches “v1” in Destrieux. 1 match in HCP-MMP1.0 multimodal atlas.');
    expect(options()).toHaveLength(1);
    // Its sides are not hidden ones, whose letters are struck.
    expect(options()[0]!.querySelector('.side-key[data-state="hidden"]')).toBeNull();
    expect(armed()).toBe(options()[0]);
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['reveal other-atlas h:left:v1']);
  });

  test('another atlas with more matches shows the first four and a button that switches to it', async () => {
    const calls = mount({ crowd: 5, shownAtlas: 'destrieux' });
    await search('v1');
    await expect.poll(() => options()).toHaveLength(4);
    const destination = page.getByRole('button', {
      name: 'Switch to HCP-MMP 6 matches in HCP-MMP1.0 multimodal atlas.',
    });
    // The whole row, including the match information, switches atlas.
    await destination.getByText(/^6 matches in HCP-MMP1/).click();
    expect(calls).toEqual(['atlas hcp-mmp']);
    expect(document.activeElement).toBe(input());
    expect(input().value).toBe('v1');
    // The atlas is HCP-MMP's now: every match is listed.
    await expect.poll(() => options()).toHaveLength(6);
  });

  test('where this atlas has the words, another atlas’s matches are only counted, with the switch', async () => {
    mount({ area44: true });
    await search('broca');
    await expect.poll(() => options()).toHaveLength(1);
    await expect
      .element(
        page.getByRole('button', {
          name: 'Switch to HCP-MMP 1 match in HCP-MMP1.0 multimodal atlas.',
        }),
      )
      .toBeInTheDocument();
    expect(document.querySelector('.none-here')).toBeNull();
    await expect.poll(() => announced()).toBe('1 match. 1 match in HCP-MMP1.0 multimodal atlas.');
  });

  test('three numbers are offered as a coordinate to place, armed for Enter', async () => {
    const calls = mount();
    await search('-44, 22, 18');
    await expect
      .element(optionNamed(/^Place -44, 22, 18 As an MNI coordinate, in the template you choose$/))
      .toBeInTheDocument();
    expect(document.querySelector('.empty, .empty-title')).toBeNull();
    await expect.poll(() => announced()).toBe('Place -44, 22, 18.');
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['coordinate -44, 22, 18']);
  });

  test('a term only a definition holds lists the region under its own heading, with the sentence', async () => {
    const calls = mount({ planum: true });
    await search("wernicke's area");
    const group = page.getByRole('group', { name: 'Named in the definition of' });
    const planum = group.getByRole('option');
    await expect.element(planum).toBeInTheDocument();
    expect(planum.element().querySelector('.title')!.textContent).toContain('Planum temporale');
    expect(planum.element().querySelector('.second mark')!.textContent).toBe('Wernicke’s area');
    expect(document.querySelector('.none-here')!.textContent).toBe(
      "No region matches “wernicke's area” in Destrieux",
    );
    expect(document.querySelector('.empty')).toBeNull();
    await expect.poll(() => announced()).toContain('Named in the definition of Planum temporale.');
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual(['select destrieux:left:36']);
  });

  test('a position copied from this brain is not offered as an MNI coordinate', async () => {
    mount();
    await search('−44.0, +22.0, +18.0\u202fmm surface RAS');
    const said = 'This position is in surface RAS, not an MNI coordinate.';
    await expect.poll(() => document.querySelector('.empty-title')?.textContent).toBe(said);
    expect(page.getByRole('option').elements()).toEqual([]);
    await expect.poll(() => announced()).toBe(said);
  });

  test('a region another internal anatomy puts on the cut is listed, and revealed by that anatomy', async () => {
    const calls = mount({ settings: { cutAtlas: 'destrieux' } });
    await search('small');
    const small = optionNamed('Small nucleus, left: In NextBrain. Activate to reveal.');
    await expect.element(small).toBeInTheDocument();
    // There is no cut-labels switch to offer: the internal anatomy is the control.
    expect(page.getByRole('button', { name: /cut labels/i }).elements()).toEqual([]);
    (small.element() as HTMLElement).click();
    expect(calls).toEqual(['reveal other-detail t:left:small']);
  });

  test('a list cut off at fifty says how many there are', async () => {
    mount({ crowd: 60 });
    await search('v1');
    await expect
      .element(page.getByText('Showing 50 of 61 matches. Refine the search to narrow it.'))
      .toBeInTheDocument();
    expect(options()).toHaveLength(50);
    await expect
      .poll(() => announced())
      .toBe('Showing 50 of 61 matches. Refine the search to narrow it.');
  });

  test('the French field name fits a narrow landscape rail with a mouse or touch', async () => {
    await page.viewport(568, 320);
    mount({ lang: 'fr' });
    // The collapsed rail, allowing 12 px for a classic scrollbar.
    document.querySelector<HTMLElement>('.panel')!.style.width = '228px';
    const sample = document.createElement('span');
    const box = input();
    sample.textContent = box.placeholder;
    expect(box.placeholder).toBe('Rechercher des régions');
    document.body.appendChild(sample);
    const session = cdp();
    try {
      for (const touch of [false, true]) {
        await session.send('Emulation.setTouchEmulationEnabled', { enabled: touch });
        await expect.poll(() => matchMedia('(pointer: coarse)').matches).toBe(touch);
        const style = getComputedStyle(box);
        sample.style.font = style.font;
        await document.fonts.ready;
        // Not clientWidth: Chromium 159 leaves an input's padding out of it.
        const width = [
          style.borderLeftWidth,
          style.paddingLeft,
          style.paddingRight,
          style.borderRightWidth,
        ].reduce((room, edge) => room - parseFloat(edge), box.getBoundingClientRect().width);
        expect(sample.getBoundingClientRect().width).toBeLessThanOrEqual(width);
      }
    } finally {
      sample.remove();
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });
});

describe('the tree’s groups among the results', () => {
  const rowNamed = (name: string) => page.getByRole('row', { name, exact: true });

  test('a group comes before the regions, counts as a match, and leaves the first region one key away', async () => {
    const calls = mount();
    await search('frontal');
    await expect.element(optionNamed('Frontal, 1 region')).toBeInTheDocument();
    expect(
      options().map((option) => option.querySelector('.visually-hidden')!.textContent),
    ).toEqual(['Frontal, 1 region', 'Opercular part of the inferior frontal gyrus, left, Frontal']);
    await expect.poll(() => announced()).toBe('2 matches.');
    expect(armed()).toBe(options()[0]);
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(calls).toEqual(['select d:left:ifg']);
  });

  test('“frontal lobe” finds the group alone, which is no empty result', async () => {
    mount();
    await search('frontal lobe');
    await expect.element(optionNamed('Frontal, 1 region')).toBeInTheDocument();
    expect(options()).toHaveLength(1);
    expect(options()[0]!.querySelector('mark')!.textContent).toBe('Frontal');
    expect(document.querySelector('.empty-title')).toBeNull();
    await expect.poll(() => announced()).toBe('1 match.');
  });

  test('Enter on a group empties the search and opens it in the tree, with focus on its row', async () => {
    const calls = mount();
    await search('occipital lobe');
    await expect.element(optionNamed('Occipital, 2 regions')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    const row = rowNamed('Occipital, 2 regions');
    await expect.element(row).toHaveFocus();
    expect(input().value).toBe('');
    expect(row.element().getAttribute('aria-expanded')).toBe('true');
    await expect.element(rowNamed('Cuneus, left and right')).toBeVisible();
    // The other groups stay closed, and nothing was selected or revealed.
    expect(grid().querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
    expect(calls).toEqual([]);
  });

  test('a click on a group with hidden regions opens it without revealing them', async () => {
    const calls = mount({ settings: { internalVisible: false } });
    await search('cerebellum');
    await optionNamed('Cerebellum, 1 region').click();
    await expect.element(rowNamed('Cerebellum, 1 region')).toHaveFocus();
    expect(rowNamed('Cerebellum, 1 region').element().getAttribute('aria-expanded')).toBe('true');
    expect(calls).toEqual([]);
  });

  test('an open group scrolled halfway through is brought back to its start', async () => {
    mount({ crowd: 60 });
    const pane = document.querySelector<HTMLElement>('.tree-pane')!;
    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect.poll(() => pane.scrollHeight).toBeGreaterThan(pane.clientHeight * 2);
    // Its row is stuck to the top here, so the row's own place says nothing of the group's.
    pane.scrollTop = 600;
    input().focus();
    await field().fill('V–Z');
    await expect.element(optionNamed('V–Z, 61 regions')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await expect.element(rowNamed('V–Z, 61 regions')).toHaveFocus();
    const first = grid().querySelectorAll<HTMLElement>('[role="row"][aria-level="2"]')[0]!;
    expect(first.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      rowNamed('V–Z, 61 regions').element().getBoundingClientRect().bottom - 1,
    );
  });

  test('in French the lobe is found by its French name', async () => {
    mount({ lang: 'fr' });
    await search('lobe occipital');
    await expect.element(optionNamed('Occipital, 2 régions')).toBeInTheDocument();
  });
});

describe('the line of other tabs', () => {
  const elsewhere: Elsewhere[] = [
    { mode: 'deficits', count: 2 },
    { mode: 'diffusion', count: 1 },
  ];
  const line = () => document.querySelector<HTMLElement>('.other-tabs')!;

  test('stands between the field and the results, names each tab and its matches, and carries the search', async () => {
    const calls = mount({ elsewhere });
    expect(document.querySelector('.other-tabs')).toBeNull();
    await search('zzzz');
    // Nothing here, but the empty state speaks for this atlas only, and gives no hint of its own.
    await expect
      .element(page.getByText('No region matches “zzzz” in Destrieux'))
      .toBeInTheDocument();
    expect(page.getByText(/Try another spelling/).elements()).toEqual([]);
    const deficits = page.getByRole('button', { name: 'Show in Deficits, 2 matches' });
    await expect.element(deficits).toBeVisible();
    expect(deficits.element().textContent!.trim()).toMatch(/^Deficits\s2$/);
    const tracts = page.getByRole('button', { name: 'Show in Tracts, 1 match' });
    await expect
      .poll(() => announced())
      .toBe('No region matches “zzzz” in Destrieux. 2 matches in Deficits. 1 match in Tracts.');
    // After the field and its clear button, in the order drawn.
    await userEvent.keyboard('{Tab}{Tab}');
    await expect.element(deficits).toHaveFocus();
    await userEvent.keyboard('{Tab}');
    await expect.element(tracts).toHaveFocus();
    await tracts.click();
    expect(calls).toEqual(['tab diffusion']);
    expect(document.activeElement).toBe(input());
  });

  test('is no option, and stays with the field over a list that scrolls, covering no armed result', async () => {
    mount({ crowd: 60, elsewhere });
    await search('v1');
    await expect.poll(() => options().length).toBe(50);
    expect(document.querySelector('[role="listbox"]')!.contains(line())).toBe(false);
    await userEvent.keyboard('{ArrowDown>20/}{ArrowUp>15/}');
    expect(document.querySelector('.explorer')!.scrollTop).toBeGreaterThan(0);
    expect(line().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      document.querySelector('.search-box')!.getBoundingClientRect().bottom,
    );
    await expect
      .poll(() => armed()!.getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(line().getBoundingClientRect().bottom);
  });

  test('wraps at 320 px in French, with 24 px targets for a mouse and 44 px for a finger', async () => {
    await page.viewport(320, 568);
    mount({
      lang: 'fr',
      elsewhere: [
        { mode: 'functions', count: 128 },
        { mode: 'deficits', count: 118 },
        { mode: 'circuits', count: 14 },
        { mode: 'diffusion', count: 12 },
      ],
    });
    await search('cuneus');
    await expect
      .element(
        page.getByRole('button', { name: 'Afficher dans l’onglet Déficits, 118 correspondances' }),
      )
      .toBeVisible();
    const buttons = [...line().querySelectorAll('button')];
    const fits = (size: number) => {
      const frame = line().getBoundingClientRect();
      for (const button of buttons) {
        const box = button.getBoundingClientRect();
        expect(box.height).toBeGreaterThanOrEqual(size);
        expect(box.width).toBeGreaterThanOrEqual(size);
        expect(box.right).toBeLessThanOrEqual(frame.right + 1);
        expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 1);
      }
    };
    fits(24);
    expect(buttons.at(-1)!.getBoundingClientRect().top).toBeGreaterThan(
      buttons[0]!.getBoundingClientRect().top,
    );
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      await expect.poll(() => matchMedia('(pointer: coarse)').matches).toBe(true);
      fits(44);
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test('axe is clean with a group, a region and the line', async () => {
    mount({ elsewhere });
    await search('frontal');
    await expect.element(optionNamed('Frontal, 1 region')).toBeInTheDocument();
    await expectAxeClean();
  });
});

describe('browsing scope', () => {
  const radios = () => page.getByRole('radio');

  test('a radio group of the two scopes: arrows move and choose, the checked one is not chosen again', async () => {
    const calls = mount();
    expect(page.getByRole('radiogroup', { name: 'Browse' }).elements()).toHaveLength(1);
    await expect.element(page.getByRole('radio', { name: 'Whole brain' })).toBeChecked();
    expect(page.getByText('System picker').elements()).toEqual([]);
    (page.getByRole('radio', { name: 'Whole brain' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(calls).toEqual(['scope']);
    await expect.element(page.getByRole('radio', { name: 'By system' })).toBeChecked();
    // Inside the anatomy, the system picker shows under the scope.
    await expect.element(page.getByText('System picker')).toBeVisible();
    await page.getByRole('radio', { name: 'By system' }).click();
    expect(calls).toEqual(['scope']);
  });

  test('while a load runs the scope cannot change, but focus stays on its radio', async () => {
    const calls = mount();
    const first = radios().first().element() as HTMLElement;
    first.focus();
    // A programmatic press: a mouse press would take focus itself.
    document.getElementById('switch')!.click();
    await expect.poll(() => first.getAttribute('aria-disabled')).toBe('true');
    expect(first.hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(first);
    await userEvent.keyboard('{ArrowRight}');
    expect(calls).toEqual([]);
    expect(document.activeElement).toBe(radios().last().element());
    document.getElementById('switch')!.click();
    await expect.poll(() => first.hasAttribute('aria-disabled')).toBe(false);
  });

  test('searching puts the scope, the system picker and the tree away, and a French panel names it in French', async () => {
    mount({ lang: 'fr' });
    await expect.element(page.getByRole('radiogroup', { name: 'Parcourir' })).toBeVisible();
    await expect.element(page.getByRole('radio', { name: 'Cerveau entier' })).toBeChecked();
    await search('cun');
    expect(page.getByRole('radiogroup').elements()).toEqual([]);
    expect(visible(grid())).toBe(false);
  });
});

describe('keys from outside the field', () => {
  test('`/` focuses the field and selects its text', async () => {
    mount();
    await search('cuneus');
    (document.getElementById('before') as HTMLElement).focus();
    await page.getByRole('button', { name: 'search key' }).click();
    expect(document.activeElement).toBe(input());
    expect([input().selectionStart, input().selectionEnd]).toEqual([0, 6]);
  });

  test('Up and Down while searching go to the field, keeping the text; while browsing they walk the tree', async () => {
    mount();
    await search('cuneus');
    (document.getElementById('before') as HTMLElement).focus();
    await page.getByRole('button', { name: 'walk down' }).click();
    expect(document.activeElement).toBe(input());
    expect(input().value).toBe('cuneus');
    await userEvent.keyboard('{Escape}');
    (document.getElementById('before') as HTMLElement).focus();
    grid().querySelector<HTMLElement>('[role="row"]')!.focus();
    await page.getByRole('button', { name: 'walk down' }).click();
    expect((document.activeElement as HTMLElement).getAttribute('role')).toBe('row');
    expect(document.activeElement).not.toBe(grid().querySelector('[role="row"]'));
  });
});

describe('layout and accessibility', () => {
  test('axe is clean browsing, with results, and with the sentences, in English and French', async () => {
    for (const lang of ['en', 'fr'] as const) {
      mount({ lang });
      await expectAxeClean();
      await search(lang === 'en' ? 'cuneus' : 'cun');
      await expect.poll(() => options().length).toBeGreaterThan(0);
      await expectAxeClean();
      cleanup();
    }
    mount();
    await search('v1');
    await expect.element(page.getByText('No region matches “v1” in Destrieux')).toBeInTheDocument();
    await expectAxeClean();
    cleanup();
    mount({ crowd: 5, shownAtlas: 'destrieux' });
    await search('v1');
    await expect
      .element(page.getByText(/^6 matches in HCP-MMP1\.0 multimodal atlas/))
      .toBeInTheDocument();
    await expectAxeClean();
  });

  test('forced colours: the matched text is underlined, not only heavier', async () => {
    mount();
    await search('cuneus');
    await expect.element(optionNamed(/^Cuneus, left/)).toBeInTheDocument();
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      const mark = document.querySelector('mark.query-match')!;
      expect(getComputedStyle(mark).textDecorationLine).toBe('underline');
    });
  });

  test('reflow at 320 px under WCAG 1.4.12 text spacing: results wrap, nothing spills or is clipped', async () => {
    mount({ settings: { internalVisible: false } });
    await search('putamen');
    await expect.element(optionNamed(/^Putamen, left and right: Internal/)).toBeInTheDocument();
    await page.viewport(320, 700);
    const spacing = document.head.appendChild(document.createElement('style'));
    spacing.textContent =
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }';
    try {
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
      for (const option of options()) {
        expect(option.scrollWidth, option.textContent!).toBeLessThanOrEqual(option.clientWidth + 1);
        expect(option.scrollHeight, option.textContent!).toBeLessThanOrEqual(
          option.clientHeight + 1,
        );
      }
    } finally {
      spacing.remove();
    }
  });

  test('200 % text: result rows grow with it instead of clipping', async () => {
    mount();
    await search('cuneus');
    await expect.element(optionNamed(/^Cuneus, left/)).toBeInTheDocument();
    const normal = options()[0].getBoundingClientRect().height;
    document.documentElement.style.fontSize = '200%';
    try {
      expect(options()[0].getBoundingClientRect().height).toBeGreaterThan(normal * 1.5);
      for (const option of options()) {
        expect(option.scrollHeight).toBeLessThanOrEqual(option.clientHeight + 1);
      }
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });

  test('coarse pointer: the clear button and the scope radios are 44 px, the rows too', async () => {
    mount();
    await search('cuneus');
    await expect.element(optionNamed(/^Cuneus, left/)).toBeInTheDocument();
    const session = cdp();
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true);
      const clear = page.getByRole('button', { name: 'Clear search' }).element();
      expect(clear.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(clear.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
      for (const option of options()) {
        expect(option.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
      await userEvent.keyboard('{Escape}');
      await expect.element(page.getByRole('radio', { name: 'Whole brain' })).toBeVisible();
      for (const radio of page.getByRole('radio').elements()) {
        expect(radio.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
    } finally {
      await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test('the field stays pinned above a long result list that scrolls', async () => {
    mount({ crowd: 60 });
    const fieldTop = input().getBoundingClientRect().top;
    await search('v1');
    await expect.poll(() => options().length).toBe(50);
    const scroller = document.querySelector<HTMLElement>('.explorer')!;
    expect(input().getBoundingClientRect().top).toBe(fieldTop);
    expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    scroller.scrollTop = 400;
    const box = document.querySelector('.search-box')!.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(scroller.getBoundingClientRect().top);
    expect(box.top).toBeLessThan(scroller.getBoundingClientRect().top + 24);
  });

  test('a long result list scrolls inside the explorer without lengthening the page', async () => {
    mount({ crowd: 60 });
    await search('v1');
    await expect.poll(() => options().length).toBe(50);
    expect(document.documentElement.scrollHeight).toBe(window.innerHeight);
  });

  test('the armed result is never under the pinned field, after typing, arrowing, or text at 200 %', async () => {
    mount({ crowd: 60 });
    await search('v1');
    await expect.poll(() => options().length).toBe(50);
    const covered = () => {
      const box = armed()!.getBoundingClientRect();
      // One pixel into the row: its very top is what a covering field would hide.
      return !armed()!.contains(document.elementFromPoint(box.left + 40, box.top + 1));
    };
    await expect.poll(covered).toBe(false);
    await userEvent.keyboard('{ArrowDown>20/}');
    await expect.poll(covered).toBe(false);
    await userEvent.keyboard('{ArrowUp>20/}');
    expect(armed()).toBe(options()[0]);
    await expect.poll(covered).toBe(false);
    // The field grows with the text, and what scrolls into view must clear it at that size too.
    const field = document.querySelector('.search-box')!;
    const before = field.getBoundingClientRect().height;
    document.documentElement.style.fontSize = '200%';
    try {
      expect(field.getBoundingClientRect().height).toBeGreaterThan(before);
      // A size change reaches the page in its next rendered frame, as it would for a reader;
      // the keys below can otherwise all land inside the frame the text grew in.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      // Walking back to the first result scrolls it up to the larger field's edge.
      await userEvent.keyboard('{Escape}');
      await search('v1');
      await expect.poll(() => options().length).toBe(50);
      await userEvent.keyboard('{ArrowDown>20/}{ArrowUp>20/}');
      expect(armed()).toBe(options()[0]);
      await expect.poll(covered).toBe(false);
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });
});

describe('scroll edges', () => {
  const borderSubtle = () => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = 'var(--border-subtle)';
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  };

  test('the rule under the head shows once the tree has scrolled 8px; the tree fades its foot until its end', async () => {
    mount();
    const head = document.querySelector<HTMLElement>('.tree-head')!;
    const pane = document.querySelector<HTMLElement>('.tree-pane')!;
    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect.poll(() => pane.scrollHeight > pane.clientHeight + 12).toBe(true);
    const rule = () => getComputedStyle(head).borderBottomColor;
    const fade = () => getComputedStyle(pane).maskSize;
    await expect.poll(rule).toBe('rgba(0, 0, 0, 0)');
    await expect.poll(fade).toBe('100% 100%');
    pane.scrollTop = 8;
    await expect.poll(rule).toBe(borderSubtle());
    expect(fade()).toBe('100% 100%');
    pane.scrollTop = pane.scrollHeight;
    await expect.poll(fade).toBe('100% calc(100% + 12px)');
  });

  test('a list with nothing to scroll has neither the fade nor the rule', async () => {
    mount();
    await search('cuneus');
    await expect.element(optionNamed('Cuneus, left and right, Occipital')).toBeInTheDocument();
    const explorer = document.querySelector<HTMLElement>('.explorer')!;
    expect(explorer.scrollHeight).toBeLessThanOrEqual(explorer.clientHeight);
    expect(getComputedStyle(explorer).maskImage).toBe('none');
    const ground = document.querySelector('.search-box')!;
    expect(getComputedStyle(ground, '::before').borderBottomColor).toBe('rgba(0, 0, 0, 0)');
  });
});
