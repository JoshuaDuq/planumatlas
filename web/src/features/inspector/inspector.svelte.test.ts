// The region inspector in Chromium: the empty hint, the selected panel, the commands and their
// hand-offs, the disclosure sections and the constituents, against the frozen CDMD manifest
// (web/test/fixtures) and the published partitions. The view-models are tested in
// core/panels/inspector.test.ts.
import { flushSync, mount } from 'svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import boundaryFile from '../../../../public/models/cdmd/boundary-certainty.json';
import type { BoundaryCertainty } from '../../lib/core/catalog/boundary-certainty.ts';
import agreementFile from '../../../../public/models/cdmd/segmentation-agreement.json';
import type { SegmentationAgreement } from '../../lib/core/catalog/segmentation-agreement.ts';
import connectivityFile from '../../../../public/models/cdmd/functional-connectivity.json';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import type { RegionLabel } from '../../lib/core/catalog/labels.ts';
import type { FunctionalConnectivity } from '../../lib/core/catalog/functional-connectivity.ts';
import domainsFile from '../../../../public/models/cdmd/neuropsych-domains.json';
import termsFile from '../../../../public/models/cdmd/neurosynth-terms.json';
import manifest from '../../../test/fixtures/cdmd-manifest.json';
import {
  validateNeuropsychDomains,
  type NeuropsychDomains,
  type NeurosynthTerms,
  type TermKind,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import { decimal, quantity } from '../../lib/core/format.ts';
import { t } from '../../lib/core/i18n/index.ts';
import { createNetworks17Store } from '../../lib/state/networks-17.svelte.ts';
import type { Networks17, Region, Rgb } from '../../lib/types/index.ts';
import { expectAxeClean, withMedia } from '../../lib/ui/a11y-test-support.ts';
import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
import { FOCUS_TARGETS, requestFocus } from '../../lib/ui/focus.ts';
import '../../app/layout.css';
import Constituents from './Constituents.svelte';
import ConnectivitySection from './ConnectivitySection.svelte';
import DomainSection from './DomainSection.svelte';
import NetworkSection from './NetworkSection.svelte';
import { loadAgreementSection } from './agreement-section.svelte.ts';
import { loadBoundarySection } from './boundary-section.svelte.ts';
import { loadConnectivitySection } from './connectivity-section.svelte.ts';
import { loadFtractSection } from './ftract-section.svelte.ts';
import { loadReceptorSection } from './receptor-section.svelte.ts';
import { loadRegionDefinitions } from './region-definitions.svelte.ts';
import { loadStimulationSection } from './stimulation-section.svelte.ts';
import Fixture from './inspector-test-support.svelte';

const V1 = 'hcp-mmp:left:1';
const FRONTAL = 'hcp-mmp:left:50'; // an area CAB-NP assigns and the domains score
const CERUBELLUM = 'aseg:left:8';
const CHIASM = 'learning:midline:optic-chiasm';
const INNOMINATA = 'learning:left:innominata';
const THALAMUS = 'learning:left:thalamus';
const NOTED = 'pam50:left:gracile-fasciculus'; // carries notes
const STACKED = 'learning:left:caudate'; // three source labels

beforeEach(() => page.viewport(1280, 800));

const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
const root = () => document.querySelector('.region-detail') as HTMLElement;
/** A section by its summary; one of the research data's is reached by opening the row that holds them. */
const section = (name: RegExp | string) => {
  const found = [...document.querySelectorAll<HTMLDetailsElement>('details')].find((details) =>
    typeof name === 'string'
      ? text(details.querySelector('summary')!).startsWith(name)
      : name.test(text(details.querySelector('summary')!)),
  )!;
  const holder = found?.parentElement?.closest('details');
  if (holder) holder.open = true;
  return found;
};
/** Isolate and Hide wait behind More. */
const openMore = () => page.getByRole('button', { name: 'More', exact: true }).click();
const button = (name: RegExp | string) => page.getByRole('button', { name });

describe('empty state', () => {
  test('says no region is selected and what to do, with no commands or facts', async () => {
    render(Fixture, { regionId: null });
    await expect.element(page.getByRole('heading', { name: 'No region selected' })).toBeVisible();
    await expect
      .element(page.getByText('Select a region on the model or in the anatomy list.'))
      .toBeVisible();
    expect(document.querySelectorAll('button, dl')).toHaveLength(0);
    // The research data's row is in the page, with nothing to hold, and not drawn.
    expect(
      [...document.querySelectorAll('details')].filter((details) => details.checkVisibility()),
    ).toHaveLength(0);
  });

  test('says the cortex is hidden when it is', async () => {
    render(Fixture, { regionId: null, cortexVisible: false });
    await expect
      .element(page.getByText('Cortex is hidden. Internal structures are selectable.'))
      .toBeVisible();
  });

  test('outside Anatomy there is nothing to say', async () => {
    render(Fixture, { regionId: null, explorer: 'functions' });
    // Rendered text: an index caption with nothing under it is in the page but not drawn.
    expect(root().innerText.trim()).toBe('');
  });

  test('French', async () => {
    render(Fixture, { regionId: null, lang: 'fr' });
    await expect
      .element(page.getByRole('heading', { name: 'Aucune région sélectionnée' }))
      .toBeVisible();
  });
});

describe('selected region', () => {
  test('names the region, its side and group, then the commands and facts, in that order', async () => {
    render(Fixture, { regionId: V1 });
    const title = page.getByRole('heading', { level: 2 });
    // The code is titled as the area it names, over the division it belongs to.
    await expect.element(title).toHaveTextContent('Area V1');
    const context = root().querySelector('dl.selection-context')!;
    expect([...context.querySelectorAll('dt')].map(text)).toEqual(['Hemisphere', 'Named region']);
    expect([...context.querySelectorAll('dd')].map(text)).toEqual([
      'Left',
      'Primary visual cortex (V1)',
    ]);
    expect([...root().querySelectorAll('.actions button')].map(text)).toEqual([
      'Focus',
      'Linked MRI',
      'More',
      'Isolate',
      'Hide',
    ]);
    // Isolate and Hide are drawn once More is pressed, and it says so.
    const more = page.getByRole('button', { name: 'More', exact: true });
    const row = document.getElementById(more.element().getAttribute('aria-controls')!)!;
    expect([more.element().getAttribute('aria-expanded'), row.checkVisibility()]).toEqual([
      'false',
      false,
    ]);
    await more.click();
    expect([more.element().getAttribute('aria-expanded'), row.checkVisibility()]).toEqual([
      'true',
      true,
    ]);
    const facts = root().querySelector('dl.facts')!;
    expect([...facts.querySelectorAll('dt')].map(text)).toEqual([
      'Pial surface area',
      'Centroid',
      'Source label',
    ]);
    expect(text(facts.querySelectorAll('dd')[1]!)).toBe('−12.3, +56.8, −9.0 mm surface RAS');
    expect(text(facts.querySelectorAll('dd')[2]!)).toContain('· 1');
    // Order of the DOM is the order on screen (WCAG 1.3.2): name, context, commands, facts.
    const order = [...root().querySelectorAll('h2, dl.selection-context, .actions, dl.facts')];
    expect(order.map((node) => node.className || node.tagName)).toEqual([
      'region-name',
      'selection-context',
      'actions',
      'facts',
    ]);
  });

  test('a structure is measured by its volume; a missing centroid is a dash', async () => {
    render(Fixture, { regionId: CERUBELLUM });
    const facts = root().querySelector('dl.facts')!;
    expect(text(facts.querySelector('dt')!)).toBe('Volume');
    expect(text(facts.querySelectorAll('dd')[0]!)).toBe('49 790 mm³');
    expect(text(facts.querySelectorAll('dd')[1]!)).toBe('—');
  });

  test('French labels and decimal comma', async () => {
    render(Fixture, { regionId: V1, lang: 'fr' });
    const context = root().querySelector('dl.selection-context')!;
    expect(text(context.querySelectorAll('dd')[0]!)).toBe('Gauche');
    expect(
      [...root().querySelectorAll('.actions button')].map((node) => node.textContent!.trim()),
    ).toEqual(['Cibler', 'IRM liée', 'Plus', 'Isoler', 'Masquer']);
    expect(text(root().querySelectorAll('dl.facts dd')[1]!)).toContain('−12,3');
  });

  test('a region with notes keeps them in a closed row, except under a lesson, whose own notes hold them', async () => {
    const screen = await render(Fixture, { regionId: NOTED });
    expect(section('Segmentation limits').open).toBe(false);
    expect(text(section('Segmentation limits'))).toContain('Spinal Cord Toolbox');
    expect(root().querySelector('.selected-hint')).toBeNull();
    await screen.rerender({ regionId: NOTED, landmarkSelected: true });
    expect(section('Segmentation limits')).toBeUndefined();
  });

  test('a landmark placed by the atlas on the reader’s scan says so on its sheet', async () => {
    const nigra = { regionId: 'nextbrain:left:9001', landmarkSelected: true };
    const screen = await render(Fixture, { ...nigra, anatomy: 'cdmd' });
    expect(section('Segmentation limits')).toBeUndefined();
    await screen.rerender({ ...nigra, anatomy: 'your-scan' });
    expect(text(section('Segmentation limits'))).toContain('Draws NextBrain’s pars compacta');
  });

  test.each([
    ['en', 'Segmentation limits', 'claustrum and temporal claustrum', 'not the whole colliculus'],
    [
      'fr',
      'Limites de la segmentation',
      'claustrum et du claustrum temporal',
      'non le colliculus entier',
    ],
  ] as const)('teaching coverage follows the selection in %s', async (lang, row, first, second) => {
    const screen = await render(Fixture, { regionId: 'learning:left:claustrum', lang });
    expect(text(section(row))).toContain(first);
    await screen.rerender({ regionId: 'learning:left:inferior-colliculus', lang });
    expect(text(section(row))).toContain(second);
    expect(text(section(row))).not.toContain(first);
    await screen.rerender({ regionId: V1, lang });
    expect(section(row)).toBeUndefined();
  });

  test('an area projected over the hippocampus says so and gives no size, function, network or territory', async () => {
    await loadRegionDefinitions();
    const screen = await render(Fixture, { regionId: 'hcp-mmp:left:120' });
    expect(text(section('Segmentation limits'))).toContain('The hippocampus lies beneath');
    expect(text(root().querySelectorAll('dl.facts dd')[0]!)).toBe('—');
    for (const row of ['Functions', 'Network', 'Arterial territory'])
      expect(section(row), row).toBeUndefined();
    await screen.rerender({ regionId: V1 });
    expect(section('Segmentation limits')).toBeUndefined();
    for (const row of ['Functions', 'Network', 'Arterial territory'])
      expect(section(row), row).toBeDefined();
  });

  test('a structure too small for shares says the territories it names are only near it', async () => {
    const screen = await render(Fixture, { regionId: CHIASM });
    const value = () =>
      text(section(/Arterial territory|Territoire artériel/).querySelector('summary')!);
    expect(value()).toMatch(/Near: Middle cerebral artery/);
    await screen.rerender({ regionId: CHIASM, lang: 'fr' });
    expect(value()).toMatch(/À proximité : /);
    await screen.rerender({ regionId: V1, lang: 'en' });
    expect(value()).not.toContain('Near');
  });

  describe('definition', () => {
    beforeEach(() => loadRegionDefinitions());
    const definition = () => root().querySelector('.region-definition');

    test.each([
      ['en', 'The gyrus between the precentral and central sulci'],
      ['fr', 'Le gyrus situé entre le sillon précentral et le sillon central'],
    ] as const)('stands under the name in %s, with links to its papers', async (lang, start) => {
      await render(Fixture, { regionId: 'destrieux:right:29', lang });
      expect(text(definition()!).startsWith(start)).toBe(true);
      const links = definition()!.nextElementSibling!.querySelectorAll('a');
      expect([...links].map((link) => link.href)).toEqual([
        'https://doi.org/10.1016/j.neuroimage.2010.06.010',
        'https://doi.org/10.1177/1073858405284255',
        'https://doi.org/10.1038/s41586-023-05964-2',
        'https://doi.org/10.1002/dneu.22455',
        'https://doi.org/10.1016/b978-0-323-98817-9.00008-9',
        'https://doi.org/10.2340/16501977-1782',
      ]);
    });

    test('what anatomical studies say of its supply stands on the regions concerned only', async () => {
      const screen = await render(Fixture, { regionId: 'learning:left:accumbens' });
      expect(text(section('Arterial territory'))).toContain('The recurrent artery of Heubner');
      await screen.rerender({ regionId: CHIASM });
      expect(text(section('Arterial territory'))).not.toContain('Anatomical studies');
    });

    test.each([
      [
        'destrieux:right:12',
        'en',
        'middle temporal gyrus',
        '. This connection is usually larger on the left',
        'destrieux:right:38',
      ],
      [
        'learning:left:amygdala',
        'fr',
        'noyau du lit de la strie terminale',
        ', qui participe',
        'learning:left:bnST',
      ],
      ['destrieux:left:29', 'en', 'caudal medulla', '.', 'learning:caudal-medulla'],
    ] as const)(
      '%s ends with its connection, whose partner opens (%s)',
      async (regionId, lang, name, after, partner) => {
        const calls: string[] = [];
        await render(Fixture, { regionId, lang, calls });
        expect(text(definition()!)).toContain(` ${name}${after}`);
        const link = page.getByRole('button', { name, exact: true });
        await link.click();
        (link.element() as HTMLElement).focus();
        await userEvent.keyboard('{Enter}');
        await userEvent.keyboard(' ');
        expect(calls).toEqual(Array(3).fill(`partner:${partner}`));
      },
    );

    test('a partner opens at its name; a region chosen elsewhere leaves focus where it is', async () => {
      const title = () => document.querySelector('.region-name');
      const screen = await render(Fixture, { regionId: 'destrieux:left:26' });
      await screen.rerender({ regionId: 'destrieux:left:12' });
      expect(document.activeElement).not.toBe(title());
      await page.getByRole('button', { name: 'middle temporal gyrus', exact: true }).click();
      await screen.rerender({ regionId: 'destrieux:left:38' });
      expect(text(title()!)).toBe('Middle temporal gyrus');
      expect(document.activeElement).toBe(title());
    });

    test('names a partner the open brain does not draw without a link', async () => {
      await render(Fixture, { regionId: 'destrieux:left:28', without: 'learning:left:thalamus' });
      expect(text(definition()!)).toMatch(/through the thalamus\.$/);
      expect(definition()!.querySelector('[role=button]:not([data-function])')).toBeNull();
    });

    test.each([
      ['destrieux:left:15', 'en', 'working memory', 'working-memory'],
      ['destrieux:right:21', 'fr', 'visages', 'faces'],
      ['learning:left:amygdala', 'en', 'emotion', 'emotion'],
    ] as const)('%s opens a function from its words (%s)', async (regionId, lang, name, id) => {
      const calls: string[] = [];
      await render(Fixture, { regionId, lang, calls });
      const link = page.getByRole('button', { name, exact: true });
      await link.click();
      (link.element() as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      expect(calls).toEqual(Array(3).fill(`function:${id}`));
    });

    test('links a function only on the side its map reaches, and leaves the text as written', async () => {
      const links = () => [...definition()!.querySelectorAll('[data-function]')].map(text);
      const screen = await render(Fixture, { regionId: 'desikan:right:35' });
      expect(links()).toEqual(['taste', 'emotion', 'social processing']);
      const written = text(definition()!);
      expect(written).toMatch(
        /front part to emotion, social processing and cognitive tasks such as working memory\. /,
      );
      await screen.rerender({ regionId: 'desikan:left:35' });
      expect(links()).toEqual(['taste', 'emotion']);
      expect(text(definition()!)).toBe(written);
    });

    test('Restore returns to the word that opened the function, on that region alone', async () => {
      let back!: () => Promise<boolean>;
      const props = { onopened: (restore: () => Promise<boolean>) => (back = restore) };
      const screen = await render(Fixture, { regionId: 'destrieux:left:15', ...props });
      await page.getByRole('button', { name: 'working memory', exact: true }).click();
      await screen.rerender({ regionId: null });
      expect(await back()).toBe(false);
      await screen.rerender({ regionId: 'destrieux:left:15' });
      expect(await back()).toBe(true);
      expect(text(document.activeElement!)).toBe('working memory');
    });

    test('takes the place of the note on what the unit gathers, which opens with its parts', async () => {
      await render(Fixture, { regionId: THALAMUS });
      expect(text(definition()!)).toMatch(/^An ovoid group of nuclei/);
      expect(section('Segmentation limits')).toBeUndefined();
      expect(text(section('Parts'))).toContain('Combines the selected thalamic labels');
    });

    test('leaves the note of a misplaced structure out of its parts', async () => {
      await render(Fixture, { regionId: 'learning:left:substantia-nigra' });
      expect(text(definition()!)).toMatch(/^A nucleus of the ventral midbrain/);
      expect(text(section('Segmentation limits'))).toContain('2 mm too ventral');
      expect(text(section('Parts'))).not.toContain('2 mm too ventral');
    });

    test('is shared with the source region, which keeps a note of its own', async () => {
      await render(Fixture, { regionId: 'nextbrain:left:9001' });
      expect(text(definition()!)).toMatch(/substantia nigra|midbrain/i);
      expect(text(section('Segmentation limits'))).toContain('2 mm too ventral');
    });

    test('is absent under a lesson, and on a region that has none', async () => {
      const screen = await render(Fixture, { regionId: THALAMUS, landmarkSelected: true });
      expect(definition()).toBeNull();
      await screen.rerender({ regionId: 'nextbrain:left:9002', landmarkSelected: undefined });
      expect(definition()).toBeNull();
      expect(section('Segmentation limits')).toBeDefined();
    });
  });

  test('related links are in About this region and the comparison is in Research data', async () => {
    render(Fixture, { regionId: V1 });
    const about = document.querySelector('[data-index=about]')!;
    const research = document.querySelector('[data-index=research]')!;
    const slots = (index: Element) =>
      [...index.querySelectorAll<HTMLElement>('[data-slot]')].map((slot) => slot.dataset.slot);
    expect(slots(about)).toEqual(['deficits', 'circuits']);
    expect(slots(research)).toEqual(['comparison']);
  });

  test('INSP-47 · an HCP-MMP area lists About this region, then Research data, each over its own sections', async () => {
    render(Fixture, { regionId: FRONTAL });
    const indexes = [...document.querySelectorAll<HTMLElement>('.region-index')].filter(
      (index) => getComputedStyle(index).display !== 'none',
    );
    expect(indexes).toHaveLength(2);
    expect(text(indexes[0]!.querySelector('.index-caption')!)).toBe('About this region');
    // The research data is one closed row, its sections inside it.
    const holder = indexes[1]!.querySelector<HTMLDetailsElement>(':scope > details')!;
    expect(text(holder.querySelector(':scope > summary')!)).toBe('Research data');
    expect(holder.open).toBe(false);
    const summaries = (index: Element) =>
      [...index.querySelectorAll(':scope > * > details > summary, :scope > details > summary')].map(
        (summary) =>
          text(summary.querySelector('.summary-text') ?? summary)
            .split(',')[0]!
            .trim(),
      );
    expect(summaries(indexes[0]!)).toEqual([
      'Functions',
      'Network',
      'Functional division',
      'Arterial territory',
    ]);
    expect(summaries(holder)).toEqual(['Atlas overlap']);
    for (const details of document.querySelectorAll<HTMLDetailsElement>('.region-index details'))
      expect(details.open).toBe(false);
  });

  test('a caption with no section under it is not drawn', async () => {
    // The left lateral ventricle: nothing is known about it; only the overlap stub is research.
    render(Fixture, { regionId: 'aseg:left:4' });
    const index = (name: string) => document.querySelector<HTMLElement>(`[data-index=${name}]`)!;
    expect(getComputedStyle(index('about')).display).toBe('none');
    expect(getComputedStyle(index('research')).display).not.toBe('none');
    // The measurements follow the commands on a rule of their own, and one rule parts them from the research data.
    const measurements = root().querySelector<HTMLElement>('.measurements')!;
    const styles = [
      measurements,
      index('research'),
      index('research').querySelector('details')!,
    ].map((element) => getComputedStyle(element));
    expect(styles.map((style) => style.borderTopWidth)).toEqual(['1px', '0px', '0px']);
    expect(styles[0]!.borderBottomWidth).toBe('1px');
    expect(index('research').getBoundingClientRect().top).toBeCloseTo(
      measurements.getBoundingClientRect().bottom,
      0,
    );
  });

  test('the measurements continue the sections above them under one rule', async () => {
    await render(Fixture, { regionId: V1 });
    const about = document.querySelector<HTMLElement>('[data-index=about]')!;
    const measurements = root().querySelector<HTMLElement>('.measurements')!;
    expect(getComputedStyle(measurements).borderTopWidth).toBe('0px');
    expect(measurements.getBoundingClientRect().top).toBeCloseTo(
      about.getBoundingClientRect().bottom,
      0,
    );
  });

  test('INSP-61 · linked deficits follow the functions and guided circuits the network; a lesson’s notes come before them all', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    // Each section by its heading, each slot by its name, in page order.
    const order = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '[data-index=about] > .evidence-section, [data-index=about] > [data-slot]',
        ),
      ].map((node) => node.dataset.slot ?? text(node.querySelector('summary')!).split(',')[0]);
    expect(order()).toEqual([
      'Functions',
      'deficits',
      'Network',
      'circuits',
      'Functional division',
      'Arterial territory',
    ]);
    // With a lesson open the circuits' slot holds the lesson's sequence and notes: over its landmark's
    // data sheet, and after the sheet of any other region the reader opened.
    const about = document.querySelector('[data-index=about]')!;
    const research = document.querySelector('[data-index=research]')!;
    const lesson = () => document.querySelector('[data-slot=circuits]')!;
    await screen.rerender({ regionId: V1, landmarkSelected: true });
    expect(order()).not.toContain('circuits');
    expect(lesson().compareDocumentPosition(about)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await screen.rerender({ regionId: V1, landmarkSelected: false });
    expect(lesson().compareDocumentPosition(research)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  test.each(['en', 'fr'] as const)(
    'at 320 px a closed section’s value wraps clear of the chevron, %s',
    async (lang) => {
      await page.viewport(320, 640);
      // Two territories with long names, then long function names.
      const screen = await render(Fixture, { regionId: 'nextbrain:left:103', lang });
      const clear = () => {
        const values = [...root().querySelectorAll<HTMLElement>('.summary-text')].filter((node) =>
          node.checkVisibility(),
        );
        for (const value of values) {
          const summary = value.closest('summary')!;
          // The chevron's 12 px slot stays whole at the end of the row.
          expect(value.getBoundingClientRect().right).toBeLessThanOrEqual(
            summary.getBoundingClientRect().right - 12,
          );
          expect(summary.scrollWidth).toBeLessThanOrEqual(summary.clientWidth);
        }
        // Whatever the length of its name, every value starts on one column.
        const starts = values.flatMap((value) => {
          const answer =
            value.closest('.evidence-section') && value.querySelector('.summary-value');
          return answer ? [answer.getBoundingClientRect().left] : [];
        });
        expect(starts.length).toBeGreaterThan(1);
        expect(new Set(starts).size).toBe(1);
        return values.length;
      };
      expect(clear()).toBeGreaterThan(1);
      await screen.rerender({ regionId: 'learning:right:hippocampus', lang });
      expect(clear()).toBeGreaterThan(2);
    },
  );

  test('the title is the region-title focus target and takes focus by request', async () => {
    render(Fixture, { regionId: V1 });
    expect(requestFocus(FOCUS_TARGETS.regionTitle)).toBe(true);
    expect(document.activeElement).toBe(root().querySelector('h2'));
    expect(document.activeElement!.getAttribute('tabindex')).toBe('-1');
  });

  test('a lesson landmark hides the name and the context; another region is a ruled, smaller subject', async () => {
    const screen = await render(Fixture, { regionId: V1, landmarkSelected: true });
    expect(getComputedStyle(root().querySelector('.selection-head')!).display).toBe('none');
    expect(getComputedStyle(root().querySelector('.selection-context')!).display).toBe('none');
    await screen.rerender({ regionId: V1, landmarkSelected: false });
    expect(getComputedStyle(root().querySelector('.selection-context')!).display).toBe('flex');
    expect(getComputedStyle(root()).borderTopWidth).toBe('1px');
    expect(getComputedStyle(root().querySelector('.region-name')!).fontSize).toBe('16px');
  });

  test('under a profile the rule and the smaller name need a name to apply to', async () => {
    const screen = await render(Fixture, {
      regionId: null,
      explorer: 'functions',
      underProfile: true,
    });
    expect(getComputedStyle(root()).borderTopWidth).toBe('0px');
    await screen.rerender({ regionId: V1, underProfile: true });
    expect(getComputedStyle(root()).borderTopWidth).toBe('1px');
    expect(getComputedStyle(root().querySelector('.region-name')!).fontSize).toBe('16px');
    await screen.rerender({ regionId: V1, underProfile: false });
    expect(getComputedStyle(root()).borderTopWidth).toBe('0px');
  });

  test('the context follows the language and leaves with the selection', async () => {
    const screen = await render(Fixture, { regionId: THALAMUS });
    const read = () => [...root().querySelectorAll('.selection-context dd')].map(text);
    const [side, group] = read();
    expect(side).toBe('Left');
    await screen.rerender({ regionId: THALAMUS, lang: 'fr' });
    const [sideFr, groupFr] = read();
    expect(sideFr).toBe('Gauche');
    expect(groupFr).not.toBe(group);
    expect(groupFr!.length).toBeGreaterThan(0);
    await screen.rerender({ regionId: null, lang: 'fr' });
    expect(root().querySelector('.selection-context')).toBeNull();
    expect(root().querySelector('dl.facts')).toBeNull();
  });

  test('the research index closes the detail with its bottom inset, even with nothing to list', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    const research = () => document.querySelector<HTMLElement>('.region-research')!;
    expect(getComputedStyle(root()).paddingBottom).toBe('0px');
    expect(getComputedStyle(research()).paddingBottom).not.toBe('0px');
    await screen.rerender({ regionId: 'destrieux:left:-1', slots: false });
    expect(getComputedStyle(research()).paddingBottom).not.toBe('0px');
  });

  test('on a phone the inspector keeps its Clear button beside the region headline', async () => {
    render(Fixture, { regionId: V1 });
    await page.viewport(390, 844);
    expect(getComputedStyle(root().querySelector('.selection-clear')!).display).not.toBe('none');
    await page.viewport(1280, 800);
    expect(getComputedStyle(root().querySelector('.selection-clear')!).display).not.toBe('none');
  });
});

describe('commands', () => {
  test('Focus, Hide and Clear call their handlers', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: V1, calls });
    await button('Focus').click();
    await openMore();
    await button('Hide').click();
    await button('Clear selection').click();
    expect(calls).toEqual(['focus', 'hide', 'clear']);
  });

  test.each([
    ['en', 'Parts', 'Show its parts alone, as NextBrain draws them'],
    ['fr', 'Parties', 'Afficher ses parties seules, telles que NextBrain les dessine'],
  ] as const)(
    'INSP-63 · a unit whose parts can be shown alone offers it after Linked MRI, %s',
    async (lang, name, hint) => {
      const calls: unknown[] = [];
      const parts = { detail: 'nextbrain', system: 'Thalamus' };
      render(Fixture, { regionId: THALAMUS, lang, calls, parts });
      const show = page.getByRole('button', { name, exact: true }).element() as HTMLElement;
      // Said as a tooltip and, without a hover, as the button's description.
      expect(show.dataset.tooltip).toBe(hint);
      expect(document.getElementById(show.getAttribute('aria-describedby')!)!.textContent).toBe(
        hint,
      );
      expect(show.previousElementSibling!.classList.contains('linked-mri')).toBe(true);
      await userEvent.click(show);
      expect(calls).toEqual([{ parts }]);
    },
  );

  test('INSP-63 · a region with no parts view has no such button', async () => {
    render(Fixture, { regionId: THALAMUS });
    await expect.element(button('Focus')).toBeVisible();
    expect(document.querySelector('.show-parts')).toBeNull();
  });

  test('Focus keeps its name, and is drawn and announced as pressed while it holds', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: V1, calls });
    const focus = () => root().querySelectorAll<HTMLElement>('.actions button')[0]!;
    expect(focus().getAttribute('aria-pressed')).toBe('false');
    expect(focus().getAttribute('data-active')).toBe('false');
    await screen.rerender({ regionId: V1, calls, focused: true });
    expect(text(focus())).toBe('Focus');
    expect(focus().getAttribute('aria-pressed')).toBe('true');
    expect(focus().getAttribute('data-active')).toBe('true');
  });

  test('Isolate becomes Restore, is drawn as selected and never claims to be pressed', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: V1, calls });
    const isolate = () => root().querySelector<HTMLElement>('.actions .more-row button')!;
    await openMore();
    expect(isolate().getAttribute('data-active')).toBe('false');
    expect(isolate().hasAttribute('aria-pressed')).toBe(false);
    await button('Isolate').click();
    expect(calls).toEqual(['isolate']);
    await screen.rerender({ regionId: V1, calls, isolated: true });
    expect(text(isolate())).toBe('Restore');
    expect(isolate().getAttribute('data-active')).toBe('true');
    expect(isolate().hasAttribute('aria-pressed')).toBe(false);
    expect(document.activeElement).toBe(isolate());
  });

  test('INSP-57 · More holds Highlight, a toggle that says when the set is full and then adds nothing', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, {
      regionId: V1,
      calls,
      highlight: { pressed: false, full: false },
    });
    await openMore();
    const highlight = button('Highlight');
    expect([...root().querySelectorAll('.more-row button')].map(text)).toEqual([
      'Isolate',
      'Hide',
      'Highlight',
    ]);
    expect(highlight.element().getAttribute('aria-pressed')).toBe('false');
    await highlight.click();
    expect(calls).toEqual(['highlight']);
    await screen.rerender({ regionId: V1, calls, highlight: { pressed: true, full: true } });
    expect(highlight.element().getAttribute('aria-pressed')).toBe('true');
    expect(highlight.element().getAttribute('data-active')).toBe('true');
    // A highlighted region can always be taken out of a full set.
    expect(highlight.element().hasAttribute('aria-disabled')).toBe(false);
    await highlight.click();
    expect(calls).toEqual(['highlight', 'highlight']);
    await screen.rerender({ regionId: V1, calls, highlight: { pressed: false, full: true } });
    expect(highlight.element().getAttribute('aria-disabled')).toBe('true');
    const said = document.getElementById(highlight.element().getAttribute('aria-describedby')!)!;
    expect(text(said)).toBe('At most 12 regions can be highlighted; remove one first');
    // Playwright will not press an aria-disabled control; the press is dispatched, as a reader's would be.
    (highlight.element() as HTMLButtonElement).click();
    expect(calls).toEqual(['highlight', 'highlight']);
    await screen.rerender({ regionId: V1, calls, highlight: null });
    expect([...root().querySelectorAll('.more-row button')].map(text)).toEqual(['Isolate', 'Hide']);
  });

  test('Linked MRI is latched while the MRI is open, and a press then closes it', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: V1, calls });
    const mri = button('Linked MRI');
    expect(mri.element().getAttribute('aria-pressed')).toBe('false');
    await screen.rerender({ regionId: V1, calls, mriOpen: true });
    expect(mri.element().getAttribute('aria-pressed')).toBe('true');
    expect(mri.element().getAttribute('data-active')).toBe('true');
    await mri.click();
    expect(calls).toEqual(['close mri']);
  });

  test('Linked MRI: a keyboard activation is instant, a pointer click is not', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: V1, calls });
    const mri = button('Linked MRI');
    await mri.click();
    mri.element().focus();
    await userEvent.keyboard('{Enter}');
    expect(calls).toEqual([
      { mri: { atRegion: true, instant: false } },
      { mri: { atRegion: true, instant: true } },
    ]);
    expect(mri.element().textContent!.trim()).toBe('Linked MRI');
    expect(mri.element().hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(mri.element().hasAttribute('aria-label')).toBe(false);
    expect(mri.element().getAttribute('data-tooltip')).toBe('Open linked MRI slices');
  });

  test('Focus, Isolate and Hide say what they do, described without a hover and shown on keyboard focus', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    const said = {
      Focus: 'Frame this region in its colour, with the rest in grey',
      Isolate: 'Show this region alone, framed',
      Hide: 'Remove this region from view; Undo brings it back',
    };
    await openMore();
    for (const [name, hint] of Object.entries(said)) {
      await expect.element(button(name)).toHaveAccessibleDescription(hint);
      expect(button(name).element().getAttribute('data-tooltip')).toBe(hint);
    }
    // The tooltip shown on keyboard focus says it once, not as a second description.
    // The pointer an earlier test left over a command would show that command's tooltip.
    await userEvent.hover(page.getByRole('heading', { level: 2 }));
    root().querySelector<HTMLElement>('.selection-clear')!.focus();
    await userEvent.keyboard('{Tab}');
    // The tooltip draws Focus's key after its words; the description leaves the key out.
    await expect.element(page.getByRole('tooltip')).toHaveTextContent(`${said.Focus}F`);
    await expect.element(button('Focus')).toHaveAccessibleDescription(said.Focus);
    await screen.rerender({ regionId: V1, isolated: true });
    await expect
      .element(button('Restore'))
      .toHaveAccessibleDescription('Show the rest of the brain again, framed whole');
    await screen.rerender({ regionId: V1, lang: 'fr' });
    // The accessible description folds the narrow no-break space into a plain one.
    const hide = button('Masquer').element();
    expect(document.getElementById(hide.getAttribute('aria-describedby')!)!.textContent).toBe(
      'Retirer cette région de la vue\u202f; Annuler la rétablit',
    );
  });

  test('Tab walks Clear, the commands, each section and the measurements, then Enter toggles one', async () => {
    render(Fixture, { regionId: V1 });
    const walked: string[] = [];
    (document.querySelector('.selection-clear') as HTMLElement).focus();
    for (let step = 0; step < 10; step++) {
      if (step > 0) await userEvent.keyboard('{Tab}');
      walked.push(text(document.activeElement!));
    }
    // More is closed, so Isolate and Hide take no Tab stop.
    expect(walked.slice(0, 4)).toEqual(['', 'Focus', 'Linked MRI', 'More']);
    // The measurements are one closed row whose summary gives the area, before the research data's.
    expect(walked.slice(4)).toEqual([
      'Functions, Visual perception',
      'Network, Yeo 7 · Visual 100%',
      'Functional division, Primary visual cortex (V1)',
      'Arterial territory, Posterior cerebral artery, occipital >99%',
      `Measurements, ${text(root().querySelector('dl.facts dd')!)}`,
      'Research data',
    ]);
    await userEvent.keyboard('{Shift>}{Tab}{Tab}{Tab}{Tab}{/Shift}');
    const networks = section('Network');
    expect(document.activeElement).toBe(networks.querySelector('summary'));
    expect(networks.open).toBe(false);
    await userEvent.keyboard('{Enter}');
    expect(networks.open).toBe(true);
    await userEvent.keyboard(' ');
    expect(networks.open).toBe(false);
  });
});

describe('copying facts', () => {
  test('area, centroid and source ids are each copied as shown; an absent value is not a button', async () => {
    const region = document.body.appendChild(document.createElement('div'));
    const detach = attachAnnouncer(region);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    try {
      const screen = await render(Fixture, { regionId: V1 });
      const facts = () => root().querySelector('dl.facts')!;
      // Opened, the row stays open for the next region.
      root().querySelector<HTMLElement>('.measurements summary')!.click();
      const copies = () =>
        [...facts().querySelectorAll<HTMLButtonElement>('button.copy-value')].map((node) =>
          node.getAttribute('aria-label'),
        );
      const dd = (index: number) => facts().querySelectorAll('dd')[index]!;
      expect(copies()).toEqual([
        '2\u202f783\u202fmm², Copy',
        '\u221212.3, +56.8, \u22129.0\u202fmm surface\u00a0RAS, Copy',
        '1, Copy',
      ]);
      await page
        .getByRole('button', {
          name: '\u221212.3, +56.8, \u22129.0\u202fmm surface\u00a0RAS, Copy',
        })
        .click();
      expect(write).toHaveBeenCalledExactlyOnceWith(
        '\u221212.3, +56.8, \u22129.0\u202fmm surface\u00a0RAS',
      );
      await expect.poll(() => region.textContent).toBe('Copied');

      // No centroid: the dash stays plain text.
      await screen.rerender({ regionId: CERUBELLUM });
      expect(text(dd(1))).toBe('—');
      expect(dd(1).querySelector('button')).toBeNull();
      expect(dd(0).querySelector('button.copy-value')!.textContent).toBe('49\u202f790\u202fmm³');
    } finally {
      write.mockRestore();
      detach();
      region.remove();
    }
  });
});

describe('source label', () => {
  test('one id sits beside its atlas; three or more stack under the label', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    const dd = () => root().querySelectorAll<HTMLElement>('dl.facts dd')[2]!;
    expect(dd().className).not.toContain('stacked');
    expect(dd().querySelector('.code')!.textContent).toBe('1');
    await screen.rerender({ regionId: STACKED });
    expect(dd().className).toContain('stacked');
  });

  test('past eight ids the list is a native disclosure that stays open until the region changes', async () => {
    const screen = await render(Fixture, { regionId: THALAMUS });
    const disclosure = () => root().querySelector<HTMLDetailsElement>('.source-labels details')!;
    expect(text(disclosure().querySelector('summary')!)).toMatch(/\b53 labels$/);
    expect(text(disclosure().querySelector('.code')!)).toBe(
      '190, 191, 218, 219, 220, 221, 222, 223, 224, 225, 252, 253, 254, 274, 282, 283, 284, 285, 286, 303, 312, 313, 314, 350, 378, 379, 380, 381, 382, 394, 395, 396, 397, 398, 399, 423, 424, 425, 426, 441, 443, 454, 458, 478, 479, 492, 508, 512, 517, 519, 578, 811, 813',
    );
    disclosure().open = true;
    await screen.rerender({ regionId: THALAMUS, isolated: true, cortexVisible: false });
    expect(disclosure().open).toBe(true);
    await screen.rerender({ regionId: THALAMUS, lang: 'fr' });
    expect(text(disclosure().querySelector('summary')!)).toMatch(/\b53 étiquettes$/);
    expect(disclosure().open).toBe(false);
    disclosure().open = true;
    await screen.rerender({ regionId: 'learning:right:thalamus' });
    expect(disclosure().open).toBe(false);
  });
});

describe('evidence sections', () => {
  test('functions, network, functional division and arterial supply, then the measurements, collapsed, each with its answer', async () => {
    render(Fixture, { regionId: FRONTAL });
    const sections = [...root().querySelectorAll('details')].filter(
      (details) => !details.closest('.source-labels'),
    );
    // A summary names its section, then the headline value it holds without a fetch (2.2).
    expect(sections.map((details) => text(details.querySelector('summary')!))).toEqual([
      'Functions, Visual perception, Working memory · 32',
      expect.stringMatching(/^Neurosynth terms, \d+$/),
      'Network, Yeo 7 · Dorsal attention 93%',
      'Functional division, Superior parietal cortex',
      'Arterial territory, Anterior cerebral artery 55%',
      expect.stringMatching(/^Measurements, \d\S*\smm²$/),
    ]);
    for (const details of sections) {
      expect(details.open).toBe(false);
      expect(details.querySelector('summary h1, summary h2, summary h3')).toBeNull();
    }
    // The index caption is the only heading: the research data is a row, not a caption.
    expect([...document.querySelectorAll('h3')].map((h3) => h3.className.split(' ')[0])).toEqual([
      'index-caption',
    ]);
  });

  test('networks show the Yeo shares with a bar and a percentage, CAB-NP at 100 %, and the caveat', async () => {
    render(Fixture, { regionId: FRONTAL });
    const networks = section('Network');
    networks.open = true;
    const rows = [...networks.querySelectorAll('.network-row')].map(text);
    expect(rows.at(-1)).toMatch(/ 100\s?%$/);
    expect(rows[0]).toMatch(/%$/);
    expect(networks.querySelectorAll('.network-bar[aria-hidden=true]').length).toBe(rows.length);
    expect(text(networks)).toContain(
      'Group resting-state networks, not measured function in this brain.',
    );
    expect(text(networks)).toContain('Yeo 7 networks');
    expect(text(networks)).toContain('CAB-NP networks');
  });

  describe('Yeo’s 17 networks', () => {
    const regions = new Map((manifest.regions as unknown as Region[]).map((r) => [r.id, r]));
    const record = {
      networks: ['SalVentAttnB', 'ContA', 'DefaultB'],
      colors: { SalVentAttnB: [255, 152, 213], ContA: [230, 148, 34], DefaultB: [205, 62, 78] },
    } as unknown as Networks17;
    const counts = {
      regions: {
        [FRONTAL]: [
          ['ContA', 60],
          ['SalVentAttnB', 37],
          ['DefaultB', 3],
        ],
      },
    };
    const shown = (fetch: () => Promise<ArrayBuffer>) => {
      const shares17 = createNetworks17Store({
        url: new URL('https://planum.test/networks-17.json'),
        regions,
        record,
        fetch,
      });
      render(NetworkSection, {
        region: regions.get(FRONTAL)!,
        lang: 'en',
        colors: manifest.networks.colors as unknown as Record<string, Rgb>,
        cabNp: null,
        yeo17: record,
        shares17,
      });
      return section('Network');
    };

    test('the open section downloads the region’s shares once and lists those of 5% or more, named and coloured', async () => {
      let asked = 0;
      const networks = shown(async () => {
        asked += 1;
        return new TextEncoder().encode(JSON.stringify(counts)).buffer as ArrayBuffer;
      });
      // Closed, nothing is downloaded.
      expect(asked).toBe(0);
      networks.open = true;
      networks.dispatchEvent(new Event('toggle'));
      await expect.poll(() => text(networks)).toContain('Frontoparietal control A');
      expect(asked).toBe(1);
      const rows = [...networks.querySelectorAll('.network-row')].map(text);
      expect(rows.slice(-2)).toEqual([
        expect.stringMatching(/^Frontoparietal control A 60\s?%$/),
        expect.stringMatching(/^Salience \/ ventral attention B 37\s?%$/),
      ]);
      expect(text(networks)).toContain('Yeo 17 networks');
      expect(text(networks)).toContain(
        'A second clustering of the same data, not a subdivision of the seven',
      );
      // The seven's shares stay above them.
      expect(text(networks).indexOf('Yeo 7 networks')).toBeLessThan(
        text(networks).indexOf('Yeo 17 networks'),
      );
      await expectAxeClean();
    });

    test('a download that fails says so, and the seven’s shares stay', async () => {
      const networks = shown(() => Promise.reject(new Error('offline')));
      networks.open = true;
      networks.dispatchEvent(new Event('toggle'));
      await expect.poll(() => text(networks)).toContain('The 17 networks could not be loaded.');
      expect(networks.querySelectorAll('.network-row').length).toBeGreaterThan(0);
    });

    test('without the published networks the section lists none', async () => {
      render(Fixture, { regionId: FRONTAL });
      const networks = section('Network');
      networks.open = true;
      expect(text(networks)).not.toContain('Yeo 17 networks');
    });
  });

  test('a striatal structure under 100 mm³ names the networks round it, with no shares or confidence', async () => {
    // The right posteroventral putamen, 35 mm³.
    render(Fixture, { regionId: 'nextbrain:right:10349' });
    const networks = section('Network');
    networks.open = true;
    expect(text(networks)).toContain('Striatal networks (Choi et al. 2012)');
    const rows = [...networks.querySelectorAll('.network-row')].map(text);
    expect(rows.slice(0, 2)).toEqual(['Frontoparietal control', 'Limbic']);
    expect(networks.querySelector('.network-bar, .network-share')).toBeNull();
    expect(text(networks)).toContain(
      'A border between networks passes within 3 mm of this structure',
    );
    expect(text(networks)).toContain('A structure under 100 mm³ is given no shares');
    expect(text(networks)).not.toContain('Choi’s confidence');
    expect(text(networks)).toContain('borders sit a few millimetres off');
  });

  test('a striatal structure lists its networks’ striatal territories; a territory says what it is', async () => {
    const screen = await render(Fixture, { regionId: 'aseg:left:12' });
    const networks = () => section('Network');
    networks().open = true;
    expect(text(networks())).toContain('Striatal networks (Choi et al. 2012)');
    expect(text(networks())).not.toContain('Yeo 7 networks');
    const rows = [...networks().querySelectorAll('.network-row')].map(text);
    expect(rows.some((row) => /^Somatomotor .*%$/.test(row))).toBe(true);
    expect(text(networks())).toContain(
      'Share of this structure’s voxels in each network’s striatal territory.',
    );
    expect(text(networks())).toContain('borders sit a few millimetres off');
    expect(text(networks())).toContain('nearest labelled voxel in the same structure');
    expect(text(networks())).toMatch(/Choi’s confidence: \d+\s?% of its labelled voxels confident/);
    expect(text(networks())).toContain('a share of at least 0.5 of the voxel’s 25 most correlated');
    expect(text(networks())).toContain('least confident around the dorsal putamen');
    // A caudate gets its confidence but not the putamen's warning.
    await screen.rerender({ regionId: 'aseg:left:11' });
    networks().open = true;
    expect(text(networks())).toContain('Choi’s confidence:');
    expect(text(networks())).not.toContain('dorsal putamen');
    await screen.rerender({ regionId: 'choi:left:SomMot' });
    networks().open = true;
    expect([...networks().querySelectorAll('.network-row')].map(text)).toEqual([
      expect.stringMatching(/^Somatomotor .*100\s?%$/),
    ]);
    expect(text(networks())).toContain(
      'Striatal voxels assigned to this cortical network in the registered map',
    );
  });

  test('functional division names the section, the source and the areas', async () => {
    render(Fixture, { regionId: V1 });
    const division = section('Functional division');
    division.open = true;
    const rows = [...division.querySelectorAll('.network-row')].map(text);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatch(/^.+Section 1 · Glasser et al\. \(2016\) · HCP‑MMP areas: .+/);
  });

  test('a contested area adds the published disagreement to the note', async () => {
    const { regions } = (await import('../../../test/fixtures/cdmd-manifest.json')).default as {
      regions: { id: string; source_name?: string }[];
    };
    const contested = regions.find((region) => region.source_name === 'L_23c_ROI')!;
    render(Fixture, { regionId: contested.id });
    expect(text(section('Functional division'))).toContain(
      'Glasser’s Table 1 gives section 7 as this area’s primary section',
    );
  });

  test('domains list the strongest first with their z; a structure uses its own note', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    const domains = () => section('Functions');
    domains().open = true;
    expect(text(domains().querySelector('.link-row')!)).toMatch(/“.+” z \d+\.\d\d$/);
    expect(text(domains())).toContain('this whole HCP-MMP area');
    // The left amygdala, a sampled structure that lists functions.
    await screen.rerender({ regionId: 'aseg:left:18' });
    expect(text(domains())).toContain('over this whole structure');
  });

  test('INSP-12a · a scored region with no function and no term has no functions row; with terms alone, a row without a value', async () => {
    const summary = () =>
      [...document.querySelectorAll('details > summary')]
        .map(text)
        .find((words) => words.startsWith('Functions'));
    // The cerebellar cortex is sampled and reaches no function or term.
    const screen = await render(Fixture, { regionId: CERUBELLUM });
    expect(summary()).toBeUndefined();
    // Area 7Pm: one searched term, no curated function.
    await screen.rerender({ regionId: 'hcp-mmp:left:29' });
    expect(summary()).toBe('Functions');
    const domains = section('Functions');
    domains.open = true;
    expect(domains.querySelector(':scope > :not(summary) .function-links')).not.toBeNull();
    expect(text(section('Neurosynth terms').querySelector('summary')!)).toBe('Neurosynth terms, 1');
    expect(text(domains)).toMatch(/No function reaches z\s3 here\./);
    // One with functions names them.
    await screen.rerender({ regionId: V1 });
    expect(summary()).toBe('Functions, Visual perception');
  });

  test('FUNC-41 · a Julich-Brain area says its scores are means over its own parcel, not a structure’s', async () => {
    render(Fixture, { regionId: 'julich:left:2' });
    const domains = section('Functions');
    domains.open = true;
    expect(text(domains)).toContain('this whole Julich-Brain area on fsaverage');
    expect(text(domains)).not.toContain('SynthSeg');
  });

  test('“Show all” in the sheet hands focus to the rows it added', async () => {
    render(Fixture, { regionId: 'hcp-mmp:left:50' });
    const domains = section('Functions');
    domains.open = true;
    // The functions' own, not the folded terms'.
    const more = () => domains.querySelector<HTMLElement>(':scope > .show-all');
    more()!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(more).toBeNull();
    expect(domains.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  test('FUNC-58 · a Destrieux or Desikan region lists the share its HCP-MMP areas cover, and a row opens its function', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: 'destrieux:left:33', calls });
    const domains = () => section('Functions');
    domains().open = true;
    const first = domains().querySelector<HTMLElement>('.link-row')!;
    expect(text(first)).toBe('Auditory perception “auditory” % of region 100 z 22.20');
    expect(text(domains())).toContain('The share of this Destrieux region lying in HCP-MMP areas');
    // The heads hold the units, each over its own column's right edge.
    const heads = [...domains().querySelectorAll('.heads')][0]!;
    expect([...heads.children].map(text)).toEqual(['% of region', 'z']);
    const edges = (row: Element) =>
      [...row.querySelectorAll('.figure')].map((cell) => cell.getBoundingClientRect().right);
    expect(edges(first)).toEqual(edges(heads));
    await userEvent.click(first);
    expect(calls).toContain('function:auditory-perception');
    // Pars opercularis: language, at 99%, before motor at 100%, by share times z.
    await screen.rerender({ regionId: 'desikan:left:18' });
    expect(text(domains().querySelector('.link-row')!)).toBe(
      'Language “language” % of region 99 z 15.02',
    );
  });

  test('FUNC-59 · the searched terms fold under the functions, clinical groups marked, each opening its map', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: 'hcp-mmp:left:50', calls });
    section('Functions').open = true;
    const terms = section('Neurosynth terms');
    expect(terms.open).toBe(false);
    await userEvent.click(terms.querySelector('summary')!);
    const rows = [...terms.querySelectorAll<HTMLElement>('.link-row')];
    expect(rows.length).toBeLessThanOrEqual(8);
    expect(text(rows[0]!)).toMatch(/^.+ z \d+\.\d\d$/);
    await userEvent.click(rows[0]!);
    expect(calls.some((call) => String(call).startsWith('function:term:'))).toBe(true);
    // A Destrieux parcel's terms carry their share; a clinical group says so.
    await screen.rerender({ regionId: 'destrieux:left:33', lang: 'fr' });
    const fold = section('Termes Neurosynth');
    expect(text(fold.querySelector('.link-row')!)).toMatch(/ % de la région \d+ z \d+,\d\d$/);
    expect(fold.querySelector('.link-row .name')!.getAttribute('lang')).toBe('en');
    await userEvent.click(fold.querySelector<HTMLElement>('.show-all')!);
    expect(text(fold)).toMatch(/Groupe clinique % de la région \d+ z/);
    // A clinical group listed brings its caveat.
    expect(text(fold)).toContain('La carte montre où elles rapportent des coordonnées');
  });

  test('REGION-6 · a term behind Show all is returned to: its list unfolded, its scroll and its focus', async () => {
    const regions = manifest.regions as unknown as Region[];
    const domains = validateNeuropsychDomains(
      structuredClone(domainsFile) as unknown as NeuropsychDomains,
      new Map(regions.map((entry) => [entry.id, entry])),
      termsFile as unknown as NeurosynthTerms,
    );
    const region = regions.find((entry) => entry.id === 'destrieux:left:33')!;
    const other = regions.find((entry) => entry.id === 'destrieux:left:34')!;
    // The detail's scrolling body, which the row's scroll offset belongs to.
    const body = document.body.appendChild(document.createElement('div'));
    body.className = 'detail-body';
    body.style.cssText = 'height: 240px; overflow: auto';
    let back!: () => Promise<boolean>;
    const screen = await render(DomainSection, {
      target: body,
      props: {
        region,
        lang: 'en',
        domains,
        onfunction: (_id: string, restoreRow: () => Promise<boolean>) => (back = restoreRow),
      },
    });
    const functions = section('Functions');
    await userEvent.click(functions.querySelector('summary')!);
    // Not `section`, which opens the fold's holder.
    const terms = () => functions.querySelector<HTMLDetailsElement>('.terms details')!;
    await userEvent.click(terms().querySelector('summary')!);
    await userEvent.click(terms().querySelector<HTMLElement>('.show-all')!);
    const ninth = terms().querySelectorAll<HTMLElement>('.link-row')[8]!;
    const name = text(ninth);
    await userEvent.click(ninth);
    const scrollTop = body.scrollTop;
    expect(scrollTop).toBeGreaterThan(0);

    // What the excursion leaves: the list folded again, the sections closed, the panel at the top.
    await screen.rerender({ region: other });
    await screen.rerender({ region });
    expect(terms().querySelector('.show-all')).not.toBeNull();
    await userEvent.click(terms().querySelector('summary')!);
    await userEvent.click(functions.querySelector('summary')!);
    expect(terms().checkVisibility()).toBe(false);
    body.scrollTop = 0;
    document.body.focus();
    expect(await back()).toBe(true);
    expect(text(document.activeElement!)).toBe(name);
    expect(terms().open).toBe(true);
    expect(terms().querySelector('.show-all')).toBeNull();
    expect(body.scrollTop).toBe(scrollTop);

    // Another region in front: the row is not this one's to return to.
    await screen.rerender({ region: other });
    expect(await back()).toBe(false);
    body.remove();
  });

  test.each([
    ['population', 'populationCaveat', 'termCaveat'],
    ['function', 'termCaveat', 'populationCaveat'],
  ] as const)(
    'FUNC-59 · terms all of kind %s carry only the %s',
    async (kind: TermKind, given, left) => {
      // The published terms, each relabelled as this kind.
      const terms = structuredClone(termsFile) as unknown as NeurosynthTerms;
      for (const record of terms.terms) record[2] = kind;
      const regions = manifest.regions as unknown as Region[];
      const domains = validateNeuropsychDomains(
        structuredClone(domainsFile) as unknown as NeuropsychDomains,
        new Map(regions.map((entry) => [entry.id, entry])),
        terms,
      );
      const region = regions.find((entry) => entry.id === FRONTAL)!;
      await render(DomainSection, { region, lang: 'en', domains, onfunction() {} });
      const note = text(section('Neurosynth terms').querySelector(':scope > .detail-note')!);
      const copy = t('en', 'functions');
      expect(note).toBe(copy[given]);
      expect(note).not.toContain(copy[left]);
    },
  );

  // By share: vision reaches 64% of the calcarine sulcus, memory 11%, which the closed row leaves to the list.
  test.each([
    ['destrieux:left:45', /^Functions, Visual perception · \d+$/],
    ['destrieux:left:29', /^Functions, Motor functions, Touch \(somatosensation\) · \d+$/],
  ])(
    'closed, %s names the functions over half of it and counts them all',
    async (regionId, value) => {
      render(Fixture, { regionId });
      expect(text(section('Functions').querySelector('summary')!)).toMatch(value);
    },
  );

  test('each section ends on links to the papers behind it', async () => {
    render(Fixture, { regionId: V1, cited: true });
    const links = (name: string) => {
      const opened = section(name);
      opened.open = true;
      return [...opened.querySelectorAll<HTMLAnchorElement>('.stimulation-sources a')].map(
        (link) => [text(link), link.href],
      );
    };
    expect(links('Functions')).toEqual([
      [
        'Neurosynth (Yarkoni et al. 2011) (opens in a new tab)',
        'https://doi.org/10.1038/nmeth.1635',
      ],
    ]);
    expect(links('Network')).toEqual([
      ['Yeo et al. (2011) (opens in a new tab)', 'https://doi.org/10.1152/jn.00338.2011'],
      ['Ji et al. (2019) (opens in a new tab)', 'https://doi.org/10.1016/j.neuroimage.2018.10.006'],
    ]);
    expect(links('Functional division')).toEqual([
      ['Glasser et al. (2016) (opens in a new tab)', 'https://doi.org/10.1038/nature18933'],
    ]);
    expect(links('Arterial territory')).toEqual([
      ['Liu et al. (2023) (opens in a new tab)', 'https://doi.org/10.1038/s41597-022-01923-0'],
    ]);
  });

  test('a teaching unit lists its structure’s functions and says it takes that score', async () => {
    const screen = await render(Fixture, { regionId: 'aseg:left:18' });
    const domains = () => section('Functions');
    domains().open = true;
    const rows = () => [...domains().querySelectorAll('.link-row')].map(text);
    const amygdala = rows();
    expect(text(domains())).not.toContain('This teaching-set unit');
    await screen.rerender({ regionId: 'learning:left:amygdala' });
    expect(rows()).toEqual(amygdala);
    // Highest z first, where share of peak had put disgust first.
    expect(rows()[0]).toBe('Emotion “emotion” z 23.52');
    expect(text(domains())).toContain('This teaching-set unit takes the score');
  });

  test('a region outside every partition has no evidence sections', async () => {
    render(Fixture, { regionId: INNOMINATA });
    expect(section('Functional')).toBeUndefined();
    expect(section('Functions')).toBeUndefined();
    expect(section('Network')).toBeUndefined();
  });

  test('each section keeps its open state from one selection to the next', async () => {
    const screen = await render(Fixture, { regionId: V1 });
    await userEvent.click(section('Network').querySelector('summary')!);
    expect(section('Network').open).toBe(true);
    await screen.rerender({ regionId: INNOMINATA });
    await screen.rerender({ regionId: FRONTAL });
    expect(section('Network').open).toBe(true);
  });

  test('French', async () => {
    render(Fixture, { regionId: V1, lang: 'fr' });
    expect(section('Division fonctionnelle')).not.toBeUndefined();
    expect(section('Fonctions')).not.toBeUndefined();
  });
});

describe('boundary certainty', () => {
  beforeEach(() => loadBoundarySection());

  // Right rostral VPL: fourteen rated neighbours, three of them soft.
  const VPL = 'nextbrain:right:10394';
  const rated = (id: string) =>
    (boundaryFile as unknown as BoundaryCertainty).pairs
      .filter(([a, b]) => a === id || b === id)
      .map(([a, b, voxels, near]) => ({ id: a === id ? b : a, voxels, share: near / voxels }))
      .sort((x, y) => y.voxels - x.voxels);

  test('a NextBrain region lists its eight largest boundaries first under Research data, collapsed', async () => {
    render(Fixture, { regionId: VPL });
    const boundaries = section('Boundary certainty');
    expect(boundaries.open).toBe(false);
    const research = document.querySelector('[data-index=research]')!;
    expect(research.querySelector('details details')).toBe(boundaries);
    boundaries.open = true;
    const expected = rated(VPL);
    expect(expected.length).toBeGreaterThan(8);
    const rows = [...boundaries.querySelectorAll('.network-row')];
    expect(rows).toHaveLength(8);
    expected.slice(0, 8).forEach((boundary, index) => {
      const row = rows[index]!;
      const soft = boundary.share >= 1 / 3;
      expect(row.querySelector('.edge-glyph')!.getAttribute('data-soft')).toBe(String(soft));
      expect(text(row)).toMatch(
        new RegExp(`, ${soft ? 'soft' : 'firm'} .*${Math.round(boundary.share * 100)}%$`),
      );
    });
    expect(text(boundaries)).toContain(`${expected.length - 8} smaller boundaries not listed.`);
    expect(text(boundaries)).toContain('in 0.4 mm voxels');
    expect(text(boundaries)).toContain('within 0.2 of each other');
    await expectAxeClean();
  });

  test('a neighbour’s name selects it', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: VPL, calls });
    section('Boundary certainty').open = true;
    const first = rated(VPL)[0]!;
    await userEvent.click(section('Boundary certainty').querySelector('.boundary-neighbour')!);
    expect(calls).toEqual([`select:${first.id}`]);
  });

  test('a region with no rated boundary has no section', async () => {
    render(Fixture, { regionId: V1 });
    expect(section('Boundary certainty')).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: VPL, lang: 'fr' });
    const boundaries = section('Certitude des limites');
    boundaries.open = true;
    expect(text(boundaries)).toContain('en voxels de 0,4 mm');
    expect(text(boundaries)).toMatch(/Quasi-égalité sur \d+ % des limites évaluées/);
  });
});

describe('segmentation agreement', () => {
  beforeEach(() => loadAgreementSection());

  const published = agreementFile as unknown as SegmentationAgreement;
  // The left amygdala: validation's documented exception, where the two disagree most.
  const amygdala = published.structures.find(
    (structure) => structure.structure === 'amygdala' && structure.hemisphere === 'left',
  )!;

  test('an aseg structure gives the three counts and their Dice, and shows them on the linked MRI', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: amygdala.regions.aseg, calls });
    const agreement = section('Segmentation agreement');
    expect(agreement.open).toBe(false);
    agreement.open = true;
    const rows = [...agreement.querySelectorAll('.network-row')].map(text);
    const { both, aseg_only, nextbrain_only } = amygdala.voxels;
    // `text` collapses the unit's no-break space, as it collapses every space.
    const volume = (voxels: number) => quantity(voxels, 'mm³').replace(/\s+/g, ' ');
    expect(rows).toEqual([
      `Both segmentations ${volume(both)}`,
      `aseg only ${volume(aseg_only)}`,
      `NextBrain only ${volume(nextbrain_only)}`,
    ]);
    const dice = (2 * both) / (2 * both + aseg_only + nextbrain_only);
    expect(text(agreement)).toContain(`Dice ${decimal(dice, 2)}`);
    expect(text(agreement)).not.toContain('Compared as part of');
    await userEvent.click(button('Show on linked MRI'));
    expect(calls).toEqual([{ agreement: amygdala.code, instant: false }]);
    await expectAxeClean();
  });

  test('a NextBrain label inside a compared union says it is compared as part of it', async () => {
    render(Fixture, { regionId: amygdala.regions.nextbrain[0]! });
    const agreement = section('Segmentation agreement');
    agreement.open = true;
    expect(text(agreement)).toMatch(/^Segmentation agreement Compared as part of NextBrain’s \S/);
  });

  test('a region outside the compared structures has no section', async () => {
    render(Fixture, { regionId: V1 });
    expect(section('Segmentation agreement')).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: amygdala.regions.learning, lang: 'fr' });
    const agreement = section('Accord des segmentations');
    agreement.open = true;
    expect(text(agreement)).toContain('aseg seule');
    expect(text(agreement)).toContain('grille de 1 mm d’aseg');
  });
});

describe('constituents', () => {
  test('a part a cut can show is a button that opens it; one too small for any cut is text', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: INNOMINATA, calls });
    const constituents = section('Parts');
    expect(text(constituents.querySelector('summary')!)).toMatch(/^Parts, \d+$/);
    constituents.open = true;
    const rows = [...constituents.querySelectorAll('li')];
    for (const row of rows) (row.querySelector('button') as HTMLElement).click();
    expect(calls).toEqual(['region:nextbrain:left:108', 'region:nextbrain:left:128']);
    expect(rows.map(text).filter((row) => row.includes('Cut only'))).toHaveLength(1);
    expect(text(constituents)).toContain('Union of source regions.');
  });

  test('a part another part gathers is listed under that part; one on no cut is text', async () => {
    const part = (id: string, more: Partial<Region> = {}) =>
      ({ id, atlas: 'nextbrain', kind: 'tissue-region', hemisphere: 'left', ...more }) as Region;
    const parts = new Map(
      [
        part('layer'),
        part('subiculum'),
        part('sliver', { cut_atlases: [] }),
        part('field', { kind: 'structure', constituent_regions: ['layer'] }),
      ].map((region) => [region.id, region]),
    );
    render(Constituents, {
      region: part('hippocampus', { constituent_regions: [...parts.keys()] }),
      lang: 'en',
      get: (id: string) => ({ region: parts.get(id)! }),
      label: (id: string) => ({ name: id }) as RegionLabel,
      onregion: () => {},
    });
    const list = section('Parts');
    expect(text(list.querySelector('summary')!)).toBe('Parts, 3');
    expect([...list.querySelectorAll('button')].map(text)).toEqual(['subiculum', 'field']);
    expect(text(list.querySelector('li > span:not(.constituent-set)')!)).toBe('sliver');
  });

  test('parts of one side show no side; parts of both name it to a reader and show a glyph', async () => {
    const screen = await render(Fixture, { regionId: INNOMINATA });
    expect(document.querySelector('.constituent-side')).toBeNull();
    expect(document.querySelector('.constituents-list .visually-hidden')).toBeNull();
    await screen.rerender({ regionId: CHIASM });
    const rows = [...document.querySelectorAll('.constituents-list li')];
    expect(rows).toHaveLength(2);
    const names = rows.map((row) => text(row.querySelector('button')!));
    expect(names[0]).toMatch(/, left$/);
    expect(names[1]).toMatch(/, right$/);
    expect([...document.querySelectorAll('.constituent-side')].map(text)).toEqual(['L', 'R']);
    for (const glyph of document.querySelectorAll('.constituent-side')) {
      expect(glyph.getAttribute('aria-hidden')).toBe('true');
    }
    section('Parts').open = true;
    await expect.element(page.getByRole('button', { name: /, left$/ })).toBeVisible();
  });

  test('names follow a language switch', async () => {
    const screen = await render(Fixture, { regionId: CHIASM });
    const names = () =>
      [...document.querySelectorAll('.constituents-list button')].map((node) => text(node));
    expect(names()[0]).toMatch(/^Optic chiasm, left$/i);
    await screen.rerender({ regionId: CHIASM, lang: 'fr' });
    expect(names()[0]).toMatch(/^Chiasma optique, gauche$/);
  });

  test("the side glyph is set like the tree's: secondary ink, 600, right-aligned", async () => {
    render(Fixture, { regionId: CHIASM });
    const glyph = getComputedStyle(document.querySelector('.constituent-side')!);
    expect(glyph.fontWeight).toBe('600');
    expect(glyph.textAlign).toBe('right');
    expect(glyph.whiteSpace).toBe('nowrap');
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = 'var(--text-secondary)';
    expect(glyph.color).toBe(getComputedStyle(probe).color);
    probe.remove();
  });

  test('French side words', async () => {
    render(Fixture, { regionId: CHIASM, lang: 'fr' });
    expect(text(document.querySelector('.constituents-list button')!)).toMatch(/, gauche$/);
  });
});

describe('targets, reflow and text spacing', () => {
  for (const regionId of [CHIASM, FRONTAL]) {
    test(`a fine pointer gets at least 24 px; a coarse pointer 44 (${regionId})`, async () => {
      const targets = () =>
        [...root().querySelectorAll<HTMLElement>('button, summary')].map(
          (node) =>
            [
              text(node) || node.getAttribute('aria-label'),
              node.getBoundingClientRect().height,
            ] as const,
        );
      render(Fixture, { regionId });
      await openMore();
      for (const details of root().querySelectorAll('details')) details.open = true;
      expect(targets().length).toBeGreaterThan(5);
      for (const [name, height] of targets())
        expect(height, String(name)).toBeGreaterThanOrEqual(24);
      const session = cdp();
      await session.send('Emulation.setTouchEmulationEnabled', {
        enabled: true,
        maxTouchPoints: 5,
      });
      try {
        await page.viewport(1180, 820);
        expect(matchMedia('(pointer: coarse)').matches).toBe(true);
        for (const [name, height] of targets())
          expect(height, String(name)).toBeGreaterThanOrEqual(44);
      } finally {
        await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      }
    });
  }

  test('200 % text and the WCAG 1.4.12 spacing keep every line inside the panel, down to 320 px', async () => {
    const screen = await render(Fixture, { regionId: FRONTAL });
    for (const details of root().querySelectorAll('details')) details.open = true;
    document.documentElement.style.fontSize = '200%';
    const spacing = document.head.appendChild(document.createElement('style'));
    spacing.textContent =
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
    try {
      for (const lang of ['en', 'fr'] as const) {
        await screen.rerender({ regionId: FRONTAL, lang });
        for (const width of [1280, 320]) {
          await page.viewport(width, 800);
          const spilling = [
            ...root().querySelectorAll<HTMLElement>(
              'h2, dt:not(.visually-hidden), dd, li, p, summary, button',
            ),
          ]
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => text(element));
          expect(spilling, `${lang} ${width}px`).toEqual([]);
          // A button's border still encloses its text: nothing is taller than the box it sits in.
          for (const control of root().querySelectorAll<HTMLElement>('.actions button')) {
            expect(control.scrollHeight, text(control)).toBeLessThanOrEqual(control.clientHeight);
          }
          expect(document.documentElement.scrollWidth, `${lang} ${width}px`).toBeLessThanOrEqual(
            document.documentElement.clientWidth,
          );
        }
      }
    } finally {
      spacing.remove();
      document.documentElement.style.fontSize = '';
    }
  });

  test('a very long name wraps instead of widening the panel', async () => {
    await page.viewport(320, 800);
    render(Fixture, { regionId: CHIASM });
    const name = root().querySelector<HTMLElement>('.region-name')!;
    name.textContent = 'W'.repeat(200);
    expect(root().scrollWidth).toBeLessThanOrEqual(root().clientWidth);
  });
});

describe('accessibility', () => {
  for (const [lang, regionId] of [
    ['en', CHIASM],
    ['fr', CHIASM],
    ['en', FRONTAL],
    ['fr', FRONTAL],
  ] as const) {
    test(`axe is clean, light and dark, desktop and phone (${lang}, ${regionId}, sections open)`, async () => {
      render(Fixture, { regionId, lang });
      for (const details of root().querySelectorAll('details')) details.open = true;
      await expectAxeClean();
    });
  }

  test('axe is clean for the empty state and for the long source list', async () => {
    const screen = await render(Fixture, { regionId: null });
    await expectAxeClean();
    await screen.rerender({ regionId: THALAMUS });
    for (const details of root().querySelectorAll('details')) details.open = true;
    await expectAxeClean();
  });

  test('increased contrast gives the commands an edge', async () => {
    render(Fixture, { regionId: CHIASM });
    const first = () => getComputedStyle(root().querySelector('.actions button')!).borderTopColor;
    expect(first()).toBe('rgba(0, 0, 0, 0)');
    await withMedia([{ name: 'prefers-contrast', value: 'more' }], () =>
      expect.poll(first).not.toBe('rgba(0, 0, 0, 0)'),
    );
  });

  test('increased contrast keeps the accent edge of Restore', async () => {
    render(Fixture, { regionId: CHIASM, isolated: true });
    const edge = () =>
      getComputedStyle(root().querySelector('.actions [data-active=true]')!).borderTopColor;
    const accent = document.body.appendChild(document.createElement('span'));
    accent.style.color = 'var(--accent)';
    const accentColour = getComputedStyle(accent).color;
    accent.remove();
    await expect.poll(edge).toBe(accentColour);
    await withMedia([{ name: 'prefers-contrast', value: 'more' }], async () => {
      // The other commands take --border-control (primary ink here); once their edge has
      // transitioned in, a Restore that lost its accent would have too.
      const other = () =>
        getComputedStyle(root().querySelector('.actions button:not([data-active=true])')!)
          .borderTopColor;
      await expect.poll(other).not.toBe('rgba(0, 0, 0, 0)');
      expect(edge()).toBe(accentColour);
    });
  });

  test('forced colours keep an edge on the commands and on Restore; reduced motion stops the chevron', async () => {
    render(Fixture, { regionId: CHIASM, isolated: true });
    await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
      const restore = root().querySelector<HTMLElement>('.actions [data-active="true"]')!;
      expect(text(restore)).toBe('Restore');
      expect(getComputedStyle(restore).outlineStyle).toBe('solid');
      expect(getComputedStyle(restore).borderTopColor).not.toBe('rgba(0, 0, 0, 0)');
    });
    await withMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }], () => {
      const summary = root().querySelector<HTMLElement>('.evidence-section > details > summary')!;
      expect(getComputedStyle(summary, '::before').transitionDuration).toBe('0s');
    });
  });
});

describe('failure', () => {
  test('a constituent the catalog does not know throws, naming it', async () => {
    const { default: Constituents } = await import('./Constituents.svelte');
    expect(() =>
      flushSync(() =>
        mount(Constituents, {
          target: document.body,
          props: {
            region: { id: 'x', constituent_regions: ['ghost'] } as never,
            lang: 'en',
            get: () => null,
            label: () => ({}) as never,
            onregion: () => {},
          },
        }),
      ),
    ).toThrow('Missing learning constituent: ghost');
  });
});

describe('receptor densities', () => {
  beforeEach(() => loadReceptorSection());
  const AREA_44 = 'julich:left:2';
  const IFS1 = 'julich:left:75';
  const PF = 'julich:left:65';
  const FO1 = 'julich:left:3'; // no fingerprint is published for it
  const PUTAMEN = 'aseg:left:12';
  const row = (details: Element, receptor: string) =>
    [...details.querySelectorAll('.receptor-row')].find((item) =>
      text(item).startsWith(`${receptor} `),
    );

  test('Research data closed by the reader stays closed on the next regions, its sections still open', async () => {
    const view = await render(Fixture, { regionId: AREA_44 });
    const row = document.querySelector<HTMLDetailsElement>('[data-index=research] > details')!;
    row.open = true;
    section('Receptor densities').open = true;
    await new Promise((done) => requestAnimationFrame(done));
    row.open = false;
    for (const regionId of [FO1, IFS1]) {
      await view.rerender({ regionId });
      // `toggle` is a task after the section is put back.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      expect(row.open).toBe(false);
    }
    expect(section('Receptor densities').open).toBe(true);
  });

  test('a comparison open when another region is shown does not open on that region', async () => {
    const view = await render(Fixture, { regionId: AREA_44 });
    document.querySelector<HTMLDetailsElement>('[data-index=research] > details')!.open = true;
    section('Receptor densities').open = true;
    section('Receptor densities').querySelector<HTMLButtonElement>('.compare')!.click();
    await expect.poll(() => document.querySelector('dialog[open]')).not.toBeNull();
    await view.rerender({ regionId: IFS1 });
    expect(document.querySelector('dialog')).not.toBeNull();
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  test('an area sampled in two parts shows each part’s fingerprint by transmitter', async () => {
    render(Fixture, { regionId: AREA_44 });
    const receptors = section('Receptor densities');
    expect(receptors.open).toBe(false);
    expect(
      document.querySelector('[data-slot=comparison]')!.compareDocumentPosition(receptors) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    receptors.open = true;
    expect([...receptors.querySelectorAll('.network-map')].map(text)).toEqual([
      'Glutamate',
      'GABA',
      'Acetylcholine',
      'Noradrenaline',
      'Serotonin',
      'Dopamine',
    ]);
    expect(text(row(receptors, 'NMDA')!)).toBe('NMDA 964 ± 95');
    expect(row(receptors, 'mGluR2/3')).toBeUndefined();
    expect(text(receptors)).toContain('Not measured: mGluR2/3, A1.');
    expect(text(receptors)).toContain(
      'autoradiography of 4 hemispheres from 3 post-mortem brains aged 72–77',
    );
    expect(text(receptors)).toContain('Measured in: Dorsal part of Area 44 (IFG).');
    expect([...receptors.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      'https://doi.org/10.25493/yqcr-1dq',
      'https://doi.org/10.1016/j.cortex.2014.07.007',
    ]);
    await userEvent.click(page.getByRole('radio', { name: 'Ventral' }));
    expect(text(row(receptors, 'NMDA')!)).toBe('NMDA 1 129 ± 382');
    expect(text(row(receptors, 'mGluR2/3')!)).toBe('mGluR2/3 3 545 ± 913');
    expect(text(receptors)).toContain('Measured in: Ventral part of Area 44 (IFG).');
    await expectAxeClean();
  });

  test('the chosen part holds across a region without parts and back', async () => {
    const screen = await render(Fixture, { regionId: AREA_44 });
    section('Receptor densities').open = true;
    await userEvent.click(page.getByRole('radio', { name: 'Ventral' }));
    await screen.rerender({ regionId: PUTAMEN });
    expect(text(row(section('Receptor densities'), 'NMDA')!)).toMatch(/^NMDA [\d ]+ ± [\d ]+$/);
    await screen.rerender({ regionId: AREA_44 });
    expect(text(row(section('Receptor densities'), 'NMDA')!)).toBe('NMDA 1 129 ± 382');
    expect(
      page.getByRole('radio', { name: 'Ventral' }).element().getAttribute('aria-checked'),
    ).toBe('true');
  });

  test('a withheld SD gives its reason, and an unpublished one says so', async () => {
    const screen = await render(Fixture, { regionId: IFS1 });
    section('Receptor densities').open = true;
    expect(text(row(section('Receptor densities'), 'D1')!)).toBe('D1 78 ± —, no SD');
    expect(text(section('Receptor densities'))).toContain(
      'D1 SD withheld (published as 863): The published SD equals the same file',
    );
    // Its paper found the hemispheres to differ; the pooled values do not show it.
    expect(text(section('Receptor densities'))).toContain(
      'Ruland et al. (2022) report major differences between the hemispheres',
    );
    await screen.rerender({ regionId: PF });
    expect(text(row(section('Receptor densities'), 'α2')!)).toBe('α2 837 ± —, no SD');
    expect(text(section('Receptor densities'))).toContain('No SD published for α2.');
    expect(text(section('Receptor densities'))).not.toContain(
      'differences between the hemispheres',
    );
  });

  test('a deep structure takes the fingerprint of what was measured; a region without one has no section', async () => {
    const screen = await render(Fixture, { regionId: PUTAMEN });
    section('Receptor densities').open = true;
    expect(text(section('Receptor densities'))).toContain('from 2 post-mortem brains');
    expect(text(section('Receptor densities'))).toContain('Measured in: Putamen.');
    expect(section('Receptor densities').querySelector('[role=radiogroup]')).toBeNull();
    await screen.rerender({ regionId: FO1 });
    expect(section('Receptor densities')).toBeUndefined();
    await screen.rerender({ regionId: V1 });
    expect(section('Receptor densities')).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: AREA_44, lang: 'fr' });
    const receptors = section('Densités de récepteurs');
    receptors.open = true;
    expect(page.getByRole('radio', { name: 'Dorsale' }).element()).toBeTruthy();
    expect(text(receptors)).toContain('Acétylcholine');
    expect(text(receptors)).toContain('de 4 hémisphères issus de 3 cerveaux post mortem');
  });
});

describe('stimulation responses', () => {
  beforeEach(() => loadStimulationSection());

  const TRIANGULAR = 'destrieux:left:14'; // takes LFC from 91 cortical channels
  const LATERAL_SULCUS = 'destrieux:left:41'; // mixed channels: no label
  const rows = (details: Element) => [...details.querySelectorAll('.stimulation-row')].map(text);

  test('a parcel labelled by its contacts lists drawn rates first, then counts too thin for a rate', async () => {
    render(Fixture, { regionId: TRIANGULAR });
    const responses = section('Stimulation responses');
    expect(responses.open).toBe(false);
    responses.open = true;
    expect(
      page.getByRole('radio', { name: 'Stimulated here' }).element().getAttribute('aria-checked'),
    ).toBe('true');
    const outbound = rows(responses);
    expect(outbound[0]).toBe('Middle thalamus 75% 167 of 223 pairs · 12 people');
    expect(outbound.at(-2)).toBe('Frontal pole no rate 39 of 45 pairs · 1 person');
    expect(text(responses)).toContain(
      'Takes the authors’ label Lateral frontal cortex: 92% of the 91 cortical channels from 20 people',
    );
    expect([...responses.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      'https://doi.org/10.1038/s41593-025-02009-x',
      'https://doi.org/10.5281/zenodo.16939708',
    ]);
    await userEvent.click(page.getByRole('radio', { name: 'Recorded here' }));
    await userEvent.click(page.getByRole('radio', { name: 'Opposite side' }));
    expect(rows(responses)[0]).toBe('Medial frontal cortex 37% 109 of 293 pairs · 7 people');
    await expectAxeClean();
  });

  test('the thalamus offers its three sites by position; a parcel without a label has no section', async () => {
    const screen = await render(Fixture, { regionId: THALAMUS });
    const responses = section('Stimulation responses');
    responses.open = true;
    // Three full names overflow the sheet's segmented track; the sites are drawn short.
    expect(
      [...page.getByRole('radiogroup', { name: 'Thalamic site' }).element().children].map(text),
    ).toEqual(['Anterior', 'Middle', 'Posterior']);
    await userEvent.click(page.getByRole('radio', { name: 'Posterior thalamus' }));
    expect(rows(responses)[0]).toBe('Middle thalamus 81% 39 of 48 pairs · 12 people');
    expect(text(responses)).toContain('Not tested: Insula–lateral frontal border.');
    expect(text(responses)).toContain('grouped thalamic contacts by position, not by nucleus');
    expect(text(responses)).toContain(
      'Matched by name to the authors’ label Anterior thalamus, Middle thalamus, Posterior thalamus.',
    );
    await screen.rerender({ regionId: LATERAL_SULCUS });
    expect(section('Stimulation responses')).toBeUndefined();
    await screen.rerender({ regionId: V1 });
    expect(section('Stimulation responses')).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: TRIANGULAR, lang: 'fr' });
    const responses = section('Réponses à la stimulation');
    responses.open = true;
    expect(page.getByRole('radio', { name: 'Stimulé ici' }).element()).toBeTruthy();
    expect(rows(responses)[0]).toBe('Thalamus moyen 75 % 167 paires sur 223 · 12 personnes');
  });
});

describe('Functional connectivity', () => {
  beforeEach(() => loadConnectivitySection());

  const AREA_45 = 'julich:left:1';
  const AREA_44 = 'julich:left:2';
  const HEADING = 'Functional connectivity (resting fMRI)';
  const rows = (details: Element) =>
    [...details.querySelectorAll('[data-connectivity-partners] li')].map(text);

  test('INSP-50 · a Julich-Brain area lists its ten strongest partners; a name selects it; Paint asks for the area', async () => {
    const calls: unknown[] = [];
    render(Fixture, { regionId: AREA_45, calls });
    const details = section(HEADING);
    expect(details.open).toBe(false);
    details.open = true;
    const listed = rows(details);
    expect(listed).toHaveLength(10);
    expect(listed.slice(0, 3)).toEqual([
      'Area 44 (IFG) · left 0.58',
      'Area IFS3 (IFS) · left 0.49',
      'Area 45 (IFG) · right 0.48',
    ]);
    expect(text(details)).toContain('A correlation is not a connection.');
    expect(
      [...details.querySelectorAll('.stimulation-sources a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['https://doi.org/10.25493/3PMM-FPW', 'https://pubmed.ncbi.nlm.nih.gov/34746628/']);
    await userEvent.click(page.getByRole('button', { name: 'Area 44 (IFG) · left' }));
    await userEvent.click(page.getByRole('button', { name: 'Paint on the brain' }));
    expect(calls).toEqual([`select:${AREA_44}`, `paint:${AREA_45}`]);
    await expectAxeClean();
  });

  test('INSP-51 · while the stage shows an area’s connectivity a ruled strip says so with Restore, and another area offers its own', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, {
      regionId: AREA_45,
      calls,
      connectivityPainted: AREA_45,
    });
    const details = section(HEADING);
    details.open = true;
    expect(text(details.querySelector('[role="status"]')!)).toBe(
      'The brain shows resting connectivity with Area 45 (IFG) · left. Restore previous view',
    );
    expect(page.getByRole('button', { name: 'Paint on the brain' }).query()).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Restore previous view' }));
    expect(calls).toEqual(['restore-connectivity']);
    await screen.rerender({ regionId: AREA_44 });
    expect(page.getByRole('button', { name: 'Paint on the brain' }).query()).not.toBeNull();
    // Another tab cannot show the paint, so it offers none.
    await screen.rerender({ explorer: 'functions', connectivityPainted: null });
    expect(page.getByRole('button', { name: 'Paint on the brain' }).query()).toBeNull();
    // A region of another atlas has no row.
    await screen.rerender({ regionId: V1, explorer: 'anatomy' });
    expect(section(HEADING)).toBeUndefined();
  });

  test('CONN-1 · CONN-2 · focus follows a keyboard Paint to Restore, and Restore back to Paint', async () => {
    const regions = manifest.regions as unknown as Region[];
    const catalog = createCatalog({ regions }, 'en');
    // The stage shows the paint as soon as it is asked for, as the paint store does.
    const props = $state({
      region: regions.find((entry) => entry.id === AREA_45)!,
      lang: 'en' as const,
      connectivity: connectivityFile as unknown as FunctionalConnectivity,
      catalog,
      painted: null as string | null,
      onselect() {},
      onpaint: (id: string) => (props.painted = id),
      onrestore: () => (props.painted = null),
    });
    await render(ConnectivitySection, { props });
    section(HEADING).open = true;
    button('Paint on the brain').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(button('Restore previous view').element());
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(button('Paint on the brain').element());
  });
});

describe('Brain differences in disorders', () => {
  const HIPPOCAMPUS = 'aseg:left:17';
  const HIPPOCAMPUS_UNIT = 'learning:left:hippocampus';
  const OPERCULAR = 'desikan:left:18';
  const rows = (details: Element) =>
    [...details.querySelectorAll('[data-disorder-effects] li')].map(text);

  test('INSP-54 · a reported region lists its disorders largest first; a row paints its disorder', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, { regionId: HIPPOCAMPUS, calls });
    const details = section('Case–control differences');
    expect(details.open).toBe(false);
    details.open = true;
    expect(rows(details).slice(0, 4)).toEqual([
      'Left temporal lobe epilepsy with hippocampal sclerosis smaller −1.73',
      '22q11.2 deletion syndrome smaller −0.79',
      'Schizophrenia smaller −0.43',
      'Bipolar disorder smaller · bipolar I disorder · both sides together −0.20',
    ]);
    expect(text(details)).toContain(
      'Volume adjusted for head size, patients minus controls (Cohen’s d)',
    );
    expect(text(details)).toContain('5% false discovery rate');
    await userEvent.click(
      page.getByRole('button', { name: 'Paint Schizophrenia, smaller, on the brain' }),
    );
    expect(calls).toEqual(['disorder:schizophrenia']);
    // The teaching set's hippocampus reads its aseg structure's rows.
    await screen.rerender({ regionId: HIPPOCAMPUS_UNIT });
    expect(rows(section('Case–control differences'))[0]).toBe(
      'Left temporal lobe epilepsy with hippocampal sclerosis smaller −1.73',
    );
    // A Desikan-Killiany region reads thickness, in both directions.
    await screen.rerender({ regionId: OPERCULAR });
    expect(rows(section('Case–control differences'))).toEqual([
      '22q11.2 deletion syndrome thicker 0.57',
      'Schizophrenia thinner −0.38',
      'Bipolar disorder thinner · adults −0.29',
    ]);
    await expectAxeClean();
  });

  test('INSP-54 · the painted disorder takes a ruled strip with its cohort, paper and Restore; another tab offers no paint', async () => {
    const calls: unknown[] = [];
    const screen = await render(Fixture, {
      regionId: HIPPOCAMPUS,
      calls,
      disorderPainted: 'schizophrenia',
    });
    const details = section('Case–control differences');
    details.open = true;
    const status = details.querySelector('[role="status"]')!;
    expect(text(status)).toBe(
      'On the brain: Schizophrenia. Paper (opens in a new tab) Restore previous view',
    );
    expect(status.querySelector('a')!.getAttribute('href')).toBe(
      'https://pubmed.ncbi.nlm.nih.gov/26033243/',
    );
    expect(
      page.getByRole('button', { name: 'Paint Schizophrenia, smaller, on the brain' }).element(),
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(page.getByRole('button', { name: 'Restore previous view' }));
    expect(calls).toEqual(['restore-disorder']);
    await screen.rerender({ explorer: 'functions', disorderPainted: null });
    expect(
      page.getByRole('button', { name: 'Paint Schizophrenia, smaller, on the brain' }).query(),
    ).toBeNull();
    // A region no table reports has no section.
    await screen.rerender({ regionId: 'destrieux:left:1', explorer: 'anatomy' });
    expect(section('Case–control differences')).toBeUndefined();
  });
});

describe('F-TRACT stimulation responses', () => {
  beforeEach(() => loadStimulationSection());

  const AREA_45 = 'julich:left:1';
  const AREA_6V1 = 'julich:left:117'; // carved by Julich-Brain 3.1 out of a 3.0 gap map
  const rows = (details: Element) => [...details.querySelectorAll('.stimulation-row')].map(text);

  test('a Julich-Brain area lists its drawn rates, the first ten in view, and counts the rest', async () => {
    render(Fixture, { regionId: AREA_45 });
    // The section is a chunk of its own, which the first Julich-Brain area fetches.
    await expect.poll(() => section('Stimulation responses')).toBeDefined();
    const responses = section('Stimulation responses');
    expect(responses.open).toBe(false);
    responses.open = true;
    const outbound = rows(responses);
    // Peak delays as F-TRACT's matrices give them: 13.086 ms within Area 45, 18 ms to Op9.
    expect(outbound.slice(0, 2)).toEqual([
      'Within this area 84% 37 pairs · 6 implantations · peak 13 ms',
      'Area Op9 (Frontal Operculum) 83% 53 pairs · 18 implantations · peak 18 ms',
    ]);
    const more = section('71 more areas');
    expect(more.open).toBe(false);
    expect(outbound).toHaveLength(81);
    expect(text(responses)).toContain(
      'Too few pairs or implantations for a rate: 41 areas. Never tested: 35 areas.',
    );
    expect(text(responses)).toContain(
      'Matched by name to F-TRACT’s Julich-Brain 3.0 area Area 45 (IFG).',
    );
    expect(
      [...responses.querySelectorAll('.stimulation-sources a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toEqual([
      'https://doi.org/10.25493/JYVR-WJ7',
      'https://doi.org/10.1016/j.neuroimage.2018.07.039',
    ]);
    await userEvent.click(page.getByRole('radio', { name: 'Recorded here' }));
    await userEvent.click(page.getByRole('radio', { name: 'Opposite side' }));
    expect(rows(responses)[0]).toBe('Area Fo3 (OFC) 8% 13 pairs · 6 implantations');
    expect(section('71 more areas')).toBeUndefined();
    await expectAxeClean();
  });

  test('an area F-TRACT does not have, and a region of another atlas, show no F-TRACT section', async () => {
    await loadFtractSection();
    const screen = await render(Fixture, { regionId: AREA_6V1 });
    expect(section('Stimulation responses')).toBeUndefined();
    await screen.rerender({ regionId: V1 });
    expect(section('Stimulation responses')).toBeUndefined();
    // A Destrieux parcel has Lyu et al.'s section alone.
    await screen.rerender({ regionId: 'destrieux:left:14' });
    expect(
      [...document.querySelectorAll('details')].filter((details) =>
        text(details.querySelector('summary')!).startsWith('Stimulation responses'),
      ),
    ).toHaveLength(1);
    expect(document.querySelector('a[href="https://doi.org/10.25493/JYVR-WJ7"]')).toBeNull();
  });

  test('French', async () => {
    await loadFtractSection();
    render(Fixture, { regionId: AREA_45, lang: 'fr' });
    const responses = section('Réponses à la stimulation');
    responses.open = true;
    expect(rows(responses)[1]).toBe(
      'Aire Op9 (Frontal Operculum) 83 % 53 paires · 18 implantations · pic à 18 ms',
    );
  });
});

describe('arterial territory', () => {
  test('a deep structure lists its territories by voxel share, with the caveat', async () => {
    render(Fixture, { regionId: 'aseg:left:12' });
    const supply = section('Arterial territory');
    expect(supply.open).toBe(false);
    supply.open = true;
    const rows = [...supply.querySelectorAll('.network-row')].map(text);
    expect(rows[0]).toBe('Lateral lenticulostriate 87%');
    // Closed, the row gives the largest.
    expect(text(supply.querySelector('summary')!)).toBe(
      'Arterial territory, Lateral lenticulostriate 87%',
    );
    expect(rows.length).toBeGreaterThan(1);
    expect(text(supply)).toContain('Share of this region’s voxels in each territory.');
    expect(text(supply)).toContain('not this brain’s own vessels');
    await expectAxeClean();
  });

  test('cortical shares use mid-thickness samples and are absent for territories and unreached regions', async () => {
    const screen = await render(Fixture, { regionId: 'julich:left:2' });
    section('Arterial territory').open = true;
    expect(text(section('Arterial territory'))).toContain(
      'Share of this region’s vertices in each territory, sampled halfway between the pial and white matter surfaces.',
    );
    expect(text(section('Arterial territory').querySelector('.network-row')!)).toMatch(
      /^Middle cerebral artery, frontal \d+%$/,
    );
    await screen.rerender({ regionId: 'arterial:left:aca' });
    expect(section('Arterial territory')).toBeUndefined();
    await screen.rerender({ regionId: NOTED });
    expect(section('Arterial territory')).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: 'aseg:left:12', lang: 'fr' });
    const supply = section('Territoire artériel');
    supply.open = true;
    expect(text(supply.querySelector('.network-row')!)).toMatch(
      /^Lenticulo-striées latérales 87\s?%$/,
    );
  });

  test('a structure under 100 mm³ names the territory round it, with no shares', async () => {
    // One territory reaches 1% of the labelled voxels within 3 mm of this nucleus.
    const screen = await render(Fixture, { regionId: 'nextbrain:left:285' });
    const supply = () => section('Arterial territory');
    supply().open = true;
    expect([...supply().querySelectorAll('.network-row')].map(text)).toEqual([
      'Posterior choroidal and thalamoperforating',
    ]);
    const answer = () => text(supply().querySelector('summary')!);
    expect(answer()).toBe('Arterial territory, Posterior choroidal and thalamoperforating');
    expect(supply().querySelector('.network-bar, .network-share')).toBeNull();
    expect(text(supply())).toContain(
      'Only this territory accounts for at least 1% of the labelled voxels within 3 mm of this structure.',
    );
    expect(text(supply())).toContain(
      'A structure under 100 mm³ is given no shares: registration lands one structure in ten more than 3 mm off.',
    );
    expect(text(supply())).not.toContain('Share of this region’s voxels');
    expect(text(supply())).toContain('not this brain’s own vessels');
    await expectAxeClean();
    // The medial septal nucleus, 98 mm³: a border within 3 mm, the larger neighbour first.
    await screen.rerender({ regionId: 'nextbrain:left:103' });
    supply().open = true;
    expect([...supply().querySelectorAll('.network-row')].map(text)).toEqual([
      'Lateral lenticulostriate',
      'Posterior choroidal and thalamoperforating',
    ]);
    expect(text(supply())).toContain('A territory border passes within 3 mm of this structure');
    expect(answer()).toBe(
      'Arterial territory, Near: Lateral lenticulostriate; Posterior choroidal and thalamoperforating',
    );
    // Three territories near: two named, then how many.
    await screen.rerender({ regionId: 'nextbrain:right:10349' });
    expect(answer()).toBe(
      'Arterial territory, Near: Middle cerebral artery, temporal; Anterior choroidal and thalamoperforating · 3',
    );
    await screen.rerender({ regionId: 'nextbrain:left:103', lang: 'fr' });
    section('Territoire artériel').open = true;
    expect(text(section('Territoire artériel'))).toContain(
      'Une limite de territoire passe à moins de 3 mm de cette structure',
    );
  });
});

describe('functional cerebellar regions', () => {
  const HEADING = 'Functional regions';

  test('the aseg cerebellar cortex spans several lobules', () => {
    render(Fixture, { regionId: 'aseg:left:8' });
    const regions = section(HEADING);
    regions.open = true;
    expect(text(regions)).toContain(
      'Share of the selected structure’s voxels in each functional region.',
    );
    expect(text(regions.querySelector('.network-row')!)).toContain('15%');
  });

  test('a lobule lists its regions by voxel share with their domain, and says it is a group map', async () => {
    render(Fixture, { regionId: 'learning:lobule-v-left' });
    const regions = section(HEADING);
    expect(regions.open).toBe(false);
    expect(text(regions.querySelector('summary')!)).toBe('Functional regions, M3 · hand 49%');
    regions.open = true;
    const rows = [...regions.querySelectorAll('.network-row')].map(text);
    expect(rows[0]).toBe('M3 · hand · left Motor 49%');
    // Its few shares across the midline say which side they are; this lobule has one.
    expect(rows.some((row) => row.includes('· right'))).toBe(true);
    expect(text(regions)).toContain(
      'Share of the selected structure’s voxels in each functional region.',
    );
    expect(text(regions)).toMatch(/\d+% lies in no region the atlas draws on this brain\./);
    expect(text(regions)).toContain('not this brain’s measured function');
    await expectAxeClean();
  });

  test('a functional region chosen on a cut says what the paper found it does; other regions have none', async () => {
    const screen = await render(Fixture, { regionId: 'nettekoven:right:s2' });
    section(HEADING).open = true;
    expect(text(section(HEADING))).toContain('Social, linguistic and spatial');
    expect(text(section(HEADING))).toContain('theory-of-mind task on the right');
    await screen.rerender({ regionId: 'aseg:left:12' });
    expect(section(HEADING)).toBeUndefined();
  });

  test('French', async () => {
    render(Fixture, { regionId: 'learning:lobule-v-left', lang: 'fr' });
    const regions = section('Régions fonctionnelles');
    regions.open = true;
    expect(text(regions.querySelector('.network-row')!)).toMatch(
      /^M3 · main · gauche Moteur 49\s?%$/,
    );
  });
});
