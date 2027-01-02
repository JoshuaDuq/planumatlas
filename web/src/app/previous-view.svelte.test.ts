// Restore and Back, with the real stores and commands over the fake engine: what was drawn over the
// reader's own display (stroke cases, a map) comes back as it was, and never as the reader's choice.
import '../styles/index.css';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import domains from '../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import strokeCases from '../../../public/models/cdmd/stroke-cases.json' with { type: 'json' };
import published from '../../../public/models/cdmd/manifest.json' with { type: 'json' };
import manifestFile from '../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import { createFakeEngine } from '../lib/engine/fake.ts';
import type { FakeEngine } from '../lib/engine/fake.ts';
import type { MapSummary } from '../lib/core/user-map/display.ts';
import type { Manifest } from '../lib/types/index.ts';
import { START_DOT } from '../lib/state/visual-field-map.svelte.ts';
import { attachAnnouncer } from '../lib/ui/announcer.svelte.ts';
import AppShell from './App.svelte';
import { createApp } from './application.svelte.ts';
import type { App } from './application.svelte.ts';
import { shellOptions, startApp } from './boot.ts';

vi.mock('../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const manifest = { ...manifestFile, body_map: published.body_map } as unknown as Manifest;
const SEE_THROUGH = manifest.appearance.see_through_opacity!;
const REGION = 'destrieux:left:14';
const NEIGHBOUR = 'destrieux:left:30';
const CASE = 'M2001';

type World = NonNullable<App['world']>;
let engine: FakeEngine;
let app: App;
let shell: Record<string, unknown>;
let target: HTMLElement;
let detach: () => void;

async function boot(hash: string): Promise<World> {
  history.replaceState(null, '', `${location.pathname}#${hash}`);
  app = createApp();
  shell = mount(AppShell, { target, ...shellOptions(app) });
  await startApp(app, async ({ host }) => {
    host.prepend(engine.canvas);
    return engine;
  });
  flushSync();
  return app.world!;
}

beforeEach(() => {
  engine = createFakeEngine({
    manifest,
    domains: domains as never,
    strokeCases: strokeCases as never,
  });
  target = document.body.appendChild(document.createElement('div'));
  target.id = 'app';
  detach = attachAnnouncer(target.appendChild(document.createElement('p')));
  localStorage.clear();
  localStorage.setItem('planum.guide', 'seen');
});
afterEach(() => {
  app.dispose();
  unmount(shell);
  detach();
  target.remove();
  history.replaceState(null, '', location.pathname);
});

const display = () => {
  const { cortexOpacity, surfaceColor } = engine.model.settings;
  return { cortexOpacity, surfaceColor };
};
/** What a link written now says the reader chose. */
const written = (world: World) => {
  const { cortexOpacity, surfaceColor, strokeCases } = world.links.linkState();
  return {
    cortexOpacity,
    surfaceColor,
    strokeCases,
    region: world.view.current.selectedRegion?.id,
  };
};
const OWN = { cortexOpacity: 1, surfaceColor: 'atlas' };

function expectCaseDrawn(world: World) {
  expect(world.strokeCases.chosen).toEqual([CASE]);
  expect(display()).toEqual({ cortexOpacity: SEE_THROUGH, surfaceColor: 'tissue' });
  expect(written(world)).toEqual({ ...OWN, strokeCases: [CASE], region: REGION });
}

const restore = (world: World) => world.anatomy.restoreBeforeReveal();
const back = (world: World) => world.anatomy.returnFromLink();
/** The Circuits tab in front, as it is when one of its entries opens. */
function fromCircuits({ excursions }: World) {
  excursions.chooseExplorer('circuits');
  return excursions;
}
const leave = (world: World) => world.excursions.leaveLesson();

interface Command {
  act: (world: World) => unknown;
  restore: (world: World) => Promise<unknown>;
  /** Set up before the case's region is chosen. */
  before?: (world: World) => void;
}

const clearing: Record<string, Command> = {
  Hide: { act: (world) => world.anatomy.hideSelection(), restore },
  'a reveal on another atlas': {
    act: (world) => world.anatomy.revealRegion('other-atlas', 'hcp-mmp:left:1'),
    restore,
  },
  'Start over': { act: (world) => world.anatomy.startOver(), restore },
  'a definition link to another atlas': {
    act: (world) => world.anatomy.followLink('hcp-mmp:left:1'),
    restore: back,
  },
  'a circuit': { act: (world) => fromCircuits(world).openCircuit('vision'), restore: leave },
  'a circuit’s landmark': {
    act: (world) => world.excursions.openLessonLandmark('vision', 0),
    restore: leave,
  },
  'the body map': { act: (world) => fromCircuits(world).openCortexMap('body-map'), restore: leave },
  'the visual-field map': {
    act: (world) => fromCircuits(world).openMap(START_DOT),
    restore: leave,
  },
  'a function': {
    act: (world) => world.excursions.openFunction('language'),
    restore: (world) => world.excursions.restoreBeforeExcursion(),
  },
};

const keeping: Record<string, Command> = {
  'Reset display': { act: (world) => world.anatomy.resetDisplay(), restore },
  'a definition link on the same atlas': {
    act: (world) => world.anatomy.followLink(NEIGHBOUR),
    restore: back,
  },
  // Restore hides the revealed hemisphere again, which ends the selection on the way.
  'a reveal of the other hemisphere': {
    before: (world) => world.anatomy.setHemisphere('left'),
    act: (world) => world.anatomy.revealRegion('hemisphere', 'destrieux:right:30'),
    restore,
  },
};

for (const [kind, commands] of [
  ['clears', clearing],
  ['keeps', keeping],
] as const) {
  for (const [name, { before, act, restore }] of Object.entries(commands)) {
    test(`${name} ${kind} a stroke case, and going back draws it over the reader’s display`, async () => {
      const world = await boot(`lang=en&region=${REGION}&cases=${CASE}`);
      before?.(world);
      flushSync();
      expectCaseDrawn(world);
      await act(world);
      flushSync();
      expect(world.strokeCases.chosen).toEqual(kind === 'keeps' ? [CASE] : []);
      await restore(world);
      flushSync();
      expectCaseDrawn(world);
      // Put away, it gives the reader's display back.
      world.strokeCases.clear();
      expect(display()).toEqual(OWN);
    });
  }
}

test('a circuit given up while it loads leaves the stroke case as it was', async () => {
  const world = await boot(`lang=en&region=${REGION}&cases=${CASE}`);
  const opening = fromCircuits(world).openCircuit('vision');
  expect(world.strokeCases.chosen).toEqual([]);
  await world.excursions.cancelLessonStep();
  await opening;
  flushSync();
  expect(world.view.current.lesson.circuit).toBeNull();
  expectCaseDrawn(world);
});

const summary: MapSummary = {
  shape: [97, 115, 97],
  voxelMm: [2, 2, 2],
  range: [-5.2, 7.8],
  binary: false,
  intent: 5,
  description: '',
  volumes: 1,
  secondsPerVolume: null,
  cortexCovered: 0.99,
};

/** The reader's own file, read into an empty slot and drawn. */
async function drawMap(world: World) {
  const added = world.userMap.add(new File([new Uint8Array(4)], 'mine.nii'));
  const { slot } = world.userMap.listed[0]!;
  // The first map fetches the code that reads it.
  await expect.poll(() => engine.userMap.maps[slot]!.loading, { timeout: 10_000 }).toBe(true);
  engine.userMap.maps[slot]!.settle(summary);
  await added;
  const map = world.userMap.maps[slot]!;
  map.setSettings({ ...map.settings, threshold: 3 });
  flushSync();
  expect(display()).toEqual({ cortexOpacity: 1, surfaceColor: 'tissue' });
  return map;
}

const overMap: Record<string, Command> = {
  'a function': clearing['a function']!,
  Hide: clearing.Hide!,
  'a circuit': clearing['a circuit']!,
};
for (const [name, { act, restore }] of Object.entries(overMap)) {
  test(`${name} opened over the reader’s map, removed since, goes back to their own colour`, async () => {
    const world = await boot(`lang=en&region=${REGION}`);
    const map = await drawMap(world);
    await act(world);
    flushSync();
    map.remove();
    await restore(world);
    flushSync();
    expect(display()).toEqual(OWN);
    expect(written(world)).toMatchObject(OWN);
  });

  test(`${name} opened over the reader’s map goes back to the tissue under it, held for them`, async () => {
    const world = await boot(`lang=en&region=${REGION}`);
    const map = await drawMap(world);
    await act(world);
    flushSync();
    await restore(world);
    flushSync();
    expect(display()).toEqual({ cortexOpacity: 1, surfaceColor: 'tissue' });
    expect(written(world)).toMatchObject(OWN);
    map.remove();
    expect(display()).toEqual(OWN);
  });
}

test('a function opened over a lesion’s tract, which it takes off, goes back to the opaque cortex', async () => {
  const world = await boot(`lang=en&region=${REGION}`);
  world.lesion.restore({ centre: [-40, 10, 20], radius: 10 }, 'lesion', 'arcuate-left');
  flushSync();
  expect(display().cortexOpacity).toBeLessThan(1);
  await world.excursions.openFunction('language');
  flushSync();
  await world.excursions.restoreBeforeExcursion();
  flushSync();
  expect(world.lesion.selectedTract).toBeNull();
  expect(display()).toEqual(OWN);
});
