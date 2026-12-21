// The guided circuits a cortical region reaches through another atlas, over the real catalogues and the
// S3 controller. The direct links are circuits.svelte.test.ts's; the pure rules circuits-view.test.ts's.
import { flushSync } from 'svelte';
import { expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
import '../../app/layout.css';
import { createWorld } from './circuits-test-world.ts';
import Fixture from './circuits-test-support.svelte';

const PRECENTRAL = 'destrieux:left:29';
const ANGULAR = 'destrieux:left:25';
const overlaps: RegionOverlaps = {
  landmarks: {
    [PRECENTRAL]: [['hcp-mmp:left:8', 0.316, 0.206]],
    [ANGULAR]: [['hcp-mmp:left:148', 0.31, 0.72]],
  },
  evidence: {},
};

async function mount(region: string, props: { overlaps?: RegionOverlaps | null } = { overlaps }) {
  const world = createWorld();
  await world.commands.openRegion(region, () => true);
  flushSync();
  render(Fixture, { world, ...props });
  return { world };
}
const summary = () => document.querySelector<HTMLElement>('.related summary');
const row = (circuit: string) =>
  document.querySelector<HTMLElement>(`[data-landmark-circuit="${circuit}"]`)!;
const relation = (circuit: string) =>
  row(circuit).querySelector('.link-relation')?.textContent ?? null;

test('the Destrieux precentral gyrus lists the circuits through area 4, and by how much; a row opens the landmark', async () => {
  const { world } = await mount(PRECENTRAL);
  const through = world.circuits.all.filter(({ steps }) =>
    steps.some((step) => step.region === 'hcp-mmp:left:8'),
  );
  expect(through.length).toBeGreaterThan(1);
  expect(summary()!.textContent).toBe(`In guided circuits, ${through.length}`);
  await userEvent.click(summary()!);
  for (const { id } of through) expect(relation(id)).toBe('Holds 32% of the landmark (area 4)');
  await userEvent.click(row('motor'));
  await expect.poll(() => world.lesson.state).toMatchObject({ circuit: 'motor', step: 0 });
  expect(world.session.state.explorer).toBe('circuits');
  // In front on Circuits, the lesson takes their place.
  await expect.poll(summary).toBeNull();
});

test('direct landmarks come without a relation, those overlapped after them, and the count covers both', async () => {
  const { world } = await mount(ANGULAR);
  await userEvent.click(summary()!);
  const rows = [...document.querySelectorAll<HTMLElement>('[data-landmark-circuit]')];
  expect(rows.map((entry) => entry.dataset.landmarkCircuit)).toEqual([
    'mdlf-parietotemporal',
    'slf3-opercular',
  ]);
  expect(summary()!.textContent).toBe('In guided circuits, 2');
  expect(relation('mdlf-parietotemporal')).toBeNull();
  const { code } = world.explorer.regionLabel('hcp-mmp:left:148');
  expect(relation('slf3-opercular')).toBe(`72% of this region lies in the landmark (area ${code})`);
});

test('until the overlaps are in, or without them, the direct links stand alone', async () => {
  await mount(ANGULAR, { overlaps: null });
  expect(summary()!.textContent).toBe('In guided circuits, 1');
});

test('at 320 px in French, a relation wraps inside its row', async () => {
  await page.viewport(320, 640);
  try {
    const { world } = await mount(PRECENTRAL);
    world.session.setLang('fr');
    flushSync();
    await userEvent.click(summary()!);
    expect(relation('motor')).toBe('Contient 32\u202f% du repère (aire 4)');
    expect(row('motor').scrollWidth).toBeLessThanOrEqual(row('motor').clientWidth);
  } finally {
    await page.viewport(1280, 800);
  }
});
