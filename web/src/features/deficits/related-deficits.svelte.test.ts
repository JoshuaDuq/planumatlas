// The linked deficits of a region, over the real clinical catalogue: those with the most supporting
// studies first, and on another atlas's cortex, those of the Destrieux regions it overlaps.
import { beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import clinicalRecords from '../../../../data/neuropsychology.yaml';
import domains from '../../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import manifestFile from '../../../test/fixtures/cdmd-manifest.json';
import { labelOf } from '../../lib/core/catalog/labels.ts';
import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
import { createClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
import type { ClinicalData } from '../../lib/core/clinical/types.ts';
import type { View } from '../../lib/state/view.svelte.ts';
import type { Language, Manifest } from '../../lib/types/index.ts';
import { FOCUS_TARGETS, registerFocusTarget } from '../../lib/ui/focus.ts';
import '../../app/layout.css';
import type { DeficitsExplorer } from './explorer.svelte.ts';
import RelatedDeficits from './RelatedDeficits.svelte';

const manifest = manifestFile as unknown as Manifest;
const clinical = createClinicalCatalog(clinicalRecords as ClinicalData, manifest, domains.units);
const region = (id: string) => manifest.regions.find((entry) => entry.id === id)!;

const PRECENTRAL = 'destrieux:left:29';
const PARACENTRAL = 'destrieux:left:3';
const AREA_4 = 'hcp-mmp:left:8';
const overlaps: RegionOverlaps = {
  landmarks: {},
  evidence: {
    [AREA_4]: [
      [PRECENTRAL, 0.316],
      [PARACENTRAL, 0.266],
    ],
  },
};
const deficitsOn = (id: string) => new Set(clinical.forRegion(id).map(({ deficit }) => deficit));

const openDeficit = vi.fn();
const onregion = vi.fn(async () => {});
beforeEach(() => {
  openDeficit.mockClear();
  onregion.mockClear();
});

function mount(
  id: string,
  {
    lang = 'en' as Language,
    known = overlaps as RegionOverlaps | null,
    view = { lang, selectedRegion: region(id) } as unknown as View,
  } = {},
) {
  render(RelatedDeficits, {
    explorer: {
      involved: (selected: string) => new Set([selected]),
      deps: { clinical },
      openDeficit,
    } as unknown as DeficitsExplorer,
    view,
    overlaps: known,
    label: (named: string) => labelOf(region(named), lang)!.name,
    onregion,
  });
}
const section = () => document.querySelector<HTMLElement>('section.related')!;
const summary = () => section().querySelector('summary')!;
const names = () =>
  [...section().querySelectorAll('.link-row .name')].map((name) => name.textContent);

test('the closed row names the two deficits with the most supporting studies and counts them all; the list gives each its count', async () => {
  mount(PRECENTRAL);
  await userEvent.click(summary());
  const listed = names();
  expect(listed[0]).toBe('Post-stroke hemiparesis');
  expect(new Set(listed).size).toBe(deficitsOn(PRECENTRAL).size);
  expect(summary().textContent!.replace(/\s+/g, ' ').trim()).toBe(
    `Linked deficits, ${listed[0]}, ${listed[1]} · ${listed.length}`,
  );
  // The head names the figures, which run down.
  const heads = [...section().querySelectorAll('.heads > *')].map((head) => head.textContent);
  expect(heads).toEqual(['Group', 'Cases']);
  const counts = [...section().querySelectorAll('.link-row')].map((row) => {
    const [group, cases] = [...row.querySelectorAll('.figure')].map((figure) =>
      figure.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(group).toMatch(/^Group \d+$/);
    expect(cases).toMatch(/^Cases \d+$/);
    return Number(group!.match(/\d+/)![0]) + Number(cases!.match(/\d+/)![0]);
  });
  expect(counts).toHaveLength(listed.length);
  expect(counts).toEqual([...counts].sort((a, b) => b - a));
  expect(counts[0]).toBeGreaterThan(counts.at(-1)!);
});

test('hemiparesis rests mostly on case studies and aphasia on group studies in the precentral gyrus', async () => {
  mount(PRECENTRAL);
  await userEvent.click(summary());
  const figures = (name: string) => {
    const row = [...section().querySelectorAll('.link-row')].find(
      (entry) => entry.querySelector('.name')!.textContent === name,
    )!;
    return [...row.querySelectorAll('.figure')].map(
      (figure) => figure.textContent!.match(/\d+/)![0],
    );
  };
  expect(figures('Post-stroke hemiparesis')).toEqual(['2', '6']);
  expect(figures('Aphasia')).toEqual(['3', '0']);
});

test('area 4 says its evidence is on Destrieux and lists each region’s deficits under it with its share', async () => {
  mount(AREA_4);
  // Named once each, though both regions list some of them.
  const mapped = new Set([...deficitsOn(PRECENTRAL), ...deficitsOn(PARACENTRAL)]);
  expect(mapped.size).toBeLessThan(deficitsOn(PRECENTRAL).size + deficitsOn(PARACENTRAL).size);
  expect(summary().textContent!.replace(/\s+/g, ' ').trim()).toBe(
    `Linked deficits, Post-stroke hemiparesis, Aphasia · ${mapped.size} (via Destrieux)`,
  );
  await userEvent.click(summary());
  expect(section().textContent).toContain('not on this region itself');
  const groups = [...section().querySelectorAll('.overlap')];
  expect(
    groups.map((group) =>
      group.querySelector('.overlap-head')!.textContent!.replace(/\s+/g, ' ').trim(),
    ),
  ).toEqual([
    'Precentral gyrus Holds 32% of this region',
    'Paracentral lobule and sulcus Holds 27% of this region',
  ]);
  const listed = (group: Element) => group.querySelectorAll('.link-row').length;
  expect(groups.map(listed)).toEqual([3, deficitsOn(PARACENTRAL).size]);
  await userEvent.click(section().querySelector<HTMLElement>('.show-all')!);
  expect(listed(groups[0]!)).toBe(deficitsOn(PRECENTRAL).size);
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(groups[0]!.querySelectorAll('.link-row')[3]),
  );
  await userEvent.click(section().querySelector<HTMLElement>('.link-row')!);
  expect(openDeficit).toHaveBeenCalledExactlyOnceWith('hemiparesis');
  expect(onregion).not.toHaveBeenCalled();
  await userEvent.click(section().querySelector<HTMLElement>('.overlap-head button')!);
  expect(onregion).toHaveBeenCalledExactlyOnceWith(PRECENTRAL);
});

// The switch of atlas clears the selection on the way, and the workspace then focuses the tab.
test.each([
  ['open', PRECENTRAL, true],
  ['not opened', AREA_4, false],
])('focus goes from the tab to the region once it is %s', async (_, selected, moves) => {
  const view = { lang: 'en', selectedRegion: region(AREA_4) };
  const [tab, title] = ['button', 'h2'].map((tag) => document.createElement(tag));
  title!.tabIndex = -1;
  document.body.append(tab!, title!);
  const unregister = registerFocusTarget(FOCUS_TARGETS.regionTitle, () => title!);
  onregion.mockImplementationOnce(async () => {
    tab!.focus();
    view.selectedRegion = region(selected);
  });
  try {
    mount(AREA_4, { view: view as unknown as View });
    await userEvent.click(summary());
    await userEvent.click(section().querySelector<HTMLElement>('.overlap-head button')!);
    await vi.waitFor(() => expect(document.activeElement).toBe(moves ? title : tab));
  } finally {
    unregister();
    tab!.remove();
    title!.remove();
  }
});

test('until the overlaps are in, or without them, another atlas’s area has no section', () => {
  mount(AREA_4, { known: null });
  expect(section().hidden).toBe(true);
});

test('at 320 px in French the row and its note wrap inside the panel', async () => {
  await page.viewport(320, 640);
  try {
    mount(AREA_4, { lang: 'fr' });
    await userEvent.click(summary());
    expect(section().querySelector('.overlap-head span')!.textContent).toBe(
      'Contient 32\u202f% de cette région',
    );
    expect(section().scrollWidth).toBeLessThanOrEqual(section().clientWidth);
  } finally {
    await page.viewport(1280, 800);
  }
});
