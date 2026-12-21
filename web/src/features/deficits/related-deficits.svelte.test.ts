// The linked deficits of a region, over the real clinical catalogue: named and ordered as the Deficits
// tab groups them, and on another atlas's cortex, the Destrieux regions that carry the evidence.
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

test('the closed row names a deficit from each of the first two groups and counts them all; the list keeps the tab’s order', async () => {
  mount(PRECENTRAL);
  const mapped = deficitsOn(PRECENTRAL);
  const groups = clinical
    .grouped('', 'en')
    .map(({ deficits }) => deficits.filter(({ id }) => mapped.has(id)).map(({ name }) => name.en))
    .filter((group) => group.length);
  expect(groups.length).toBeGreaterThan(1);
  expect(groups[0]!.length).toBeGreaterThan(1);
  expect(summary().textContent!.replace(/\s+/g, ' ').trim()).toBe(
    `Linked deficits, ${groups[0]![0]}, ${groups[1]![0]} · ${mapped.size}`,
  );
  await userEvent.click(summary());
  expect(names()).toEqual(groups.flat());
});

test('area 4 says its evidence is on Destrieux and lists the regions that carry it, never their deficits', async () => {
  mount(AREA_4);
  expect(summary().textContent).toMatch(/Mapped on Destrieux/);
  await userEvent.click(summary());
  expect(section().textContent).toContain('not on this region itself');
  expect(names()).toEqual([PRECENTRAL, PARACENTRAL].map((id) => labelOf(region(id), 'en')!.name));
  const seconds = [...section().querySelectorAll('.link-row .secondary')].map(
    (line) => line.textContent,
  );
  expect(seconds).toEqual([
    `Holds 32% of this region · ${deficitsOn(PRECENTRAL).size} deficits`,
    `Holds 27% of this region · ${deficitsOn(PARACENTRAL).size} deficit`,
  ]);
  for (const id of deficitsOn(PRECENTRAL))
    expect(section().textContent).not.toContain(clinical.get(id).name.en);
  await userEvent.click(section().querySelector<HTMLElement>('.link-row')!);
  expect(onregion).toHaveBeenCalledExactlyOnceWith(PRECENTRAL);
  expect(openDeficit).not.toHaveBeenCalled();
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
    await userEvent.click(section().querySelector<HTMLElement>('.link-row')!);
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
    expect(summary().textContent).toMatch(/Rattachés à Destrieux/);
    await userEvent.click(summary());
    expect(section().querySelector('.secondary')!.textContent).toBe(
      `Contient 32\u202f% de cette région · ${deficitsOn(PRECENTRAL).size} déficits`,
    );
    expect(section().scrollWidth).toBeLessThanOrEqual(section().clientWidth);
  } finally {
    await page.viewport(1280, 800);
  }
});
