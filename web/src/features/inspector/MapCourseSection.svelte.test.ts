import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import * as mapCourse from '../../lib/core/i18n/areas/mapCourse.ts';
import * as overlayTable from '../../lib/core/i18n/areas/overlayTable.ts';
import type { MapCourse } from '../../lib/core/user-map/course.ts';
import type { MapSummary } from '../../lib/core/user-map/display.ts';
import { createFakeUserMap } from '../../lib/engine/fake/user-map.ts';
import { createUserMapStore } from '../../lib/state/user-map.svelte.ts';
import type { CoordinateSpaces, Language, Region } from '../../lib/types/index.ts';
import MapCourseSection from './MapCourseSection.svelte';

const copy = mapCourse.en;
const summary: MapSummary = {
  shape: [97, 115, 97],
  voxelMm: [2, 2, 2],
  range: [-1, 4],
  binary: false,
  intent: 5,
  description: '',
  volumes: 4,
  secondsPerVolume: 2,
  cortexCovered: 1,
};
const courses: Record<string, MapCourse> = {
  v1: {
    means: Float32Array.of(0.5, 2.25, Number.NaN, -1),
    counts: Uint32Array.of(10, 10, 0, 9),
    points: 12,
  },
  silent: { means: Float32Array.of(NaN, NaN, NaN, NaN), counts: new Uint32Array(4), points: 3 },
};

/** The space an unstated map is read in: carried by a registration, or this brain's own. */
const spacesOf = (native?: object) =>
  ({
    spaces: [{ id: 'mni', native }],
    unstated: { reads_as: 'mni', alternatives: [] },
  }) as unknown as CoordinateSpaces;
const spaces = spacesOf();

afterEach(() => {
  cleanup();
});

/** A series read into `slot`; the section is handed both maps, as the region sheet hands them. */
async function shown(
  region: string,
  volumes = 4,
  slot = 0,
  {
    mm3,
    lang = 'en',
    read = spaces,
    within = document.body,
  }: { mm3?: number; lang?: Language; read?: CoordinateSpaces; within?: HTMLElement } = {},
) {
  const engines = createFakeUserMap(true, undefined, (id) => courses[id] ?? null);
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  const map = maps.maps[slot]!;
  const reading = map.open(new File([new Uint8Array(4)], 'fir.nii'));
  await expect.poll(() => engines.maps[slot]!.loading).toBe(true);
  engines.maps[slot]!.settle({ ...summary, volumes });
  await reading;
  map.setStatistic('z');
  const view = await render(MapCourseSection, {
    target: within,
    props: {
      region: { id: region, segmentation_volume_mm3: mm3 } as Region,
      lang,
      maps,
      spaces: read,
      label: (id: string) => ({ name: id === 'v1' ? 'V1' : id }),
    },
  });
  return Object.assign(map, { rerender: view.rerender });
}

test('the plot is a slider over the volumes: it says each mean and draws the volume chosen', async () => {
  const map = await shown('v1');
  const plot = page.getByRole('slider', { name: copy.courseLabel('fir', 'V1') });
  await expect.element(plot).toHaveAttribute('aria-valuetext', '0 s: z 0.5');
  await expect
    .element(page.getByText(copy.courseCounts('10', '12'), { exact: true }))
    .toBeInTheDocument();
  await userEvent.click(plot);
  await userEvent.keyboard('{End}');
  expect(map.volume).toBe(3);
  await expect.element(plot).toHaveAttribute('aria-valuetext', '6 s: z −1');
  await userEvent.keyboard('{ArrowLeft}');
  expect(map.volume).toBe(2);
  await expect.element(plot).toHaveAttribute('aria-valuetext', `4 s: ${copy.courseNoValue}`);
});

test('a region without a solid, or where the map has no value, says so instead of a plot', async () => {
  await shown('thalamus');
  await expect.element(page.getByText(copy.courseNone)).toBeInTheDocument();
  cleanup();
  await shown('silent');
  await expect.element(page.getByText(copy.courseEmpty)).toBeInTheDocument();
  await expect.element(page.getByRole('slider')).not.toBeInTheDocument();
});

test('the same region handed in again, as each volume placed hands it, keeps its plot and is not read again', async () => {
  const engines = createFakeUserMap(true, undefined, (id) => courses[id] ?? null);
  const engine = engines.maps[0]!;
  let reads = 0;
  const course = engine.course;
  engine.course = (id) => (reads++, course(id));
  const maps = createUserMapStore({ engine: engines, display: { color: 'atlas', setColor() {} } });
  const map = maps.maps[0]!;
  const reading = map.open(new File([new Uint8Array(4)], 'fir.nii'));
  await expect.poll(() => engine.loading).toBe(true);
  engine.settle(summary);
  await reading;
  const label = (id: string) => ({ name: id });
  const view = await render(MapCourseSection, {
    region: { id: 'v1' } as Region,
    lang: 'en',
    maps,
    spaces,
    label,
  });
  const plot = page.getByRole('slider');
  await expect.element(plot).toBeInTheDocument();
  expect(reads).toBe(1);
  await view.rerender({ region: { id: 'v1' } as Region, lang: 'en', maps, spaces, label });
  await expect.element(plot).toBeInTheDocument();
  expect(reads).toBe(1);
});

test('a structure under 100 mm³ has no course of a registered map, and says why; a map in this brain’s own space keeps it', async () => {
  const { en, fr } = overlayTable;
  for (const [lang, words] of Object.entries({ en, fr }) as [Language, typeof en][]) {
    await shown('v1', 4, 0, { mm3: 99.9, lang });
    await expect.element(page.getByText(words.small('100\u202fmm³'))).toBeVisible();
    await expect.element(page.getByRole('slider')).not.toBeInTheDocument();
    cleanup();
  }
  await shown('v1', 4, 0, { mm3: 100 });
  await expect.element(page.getByRole('slider')).toBeInTheDocument();
  cleanup();
  await shown('v1', 4, 0, { mm3: 99.9, read: spacesOf({}) });
  await expect.element(page.getByRole('slider')).toBeInTheDocument();
  await expect.element(page.getByText(en.small('100\u202fmm³'))).not.toBeInTheDocument();
});

test('the series opens the row that holds it once; closed by the reader, the row stays closed on other regions', async () => {
  const row = document.body.appendChild(document.createElement('details'));
  const { rerender } = await shown('v1', 4, 0, { within: row });
  expect(row.open).toBe(true);
  row.open = false;
  for (const region of [null, { id: 'silent' } as Region]) {
    await rerender({ region });
    expect(row.open).toBe(false);
  }
  expect(row.querySelector('details')!.open).toBe(true);
  row.remove();
});

test('a single map has no course', async () => {
  await shown('v1', 1);
  await expect.element(page.getByText(copy.course)).not.toBeInTheDocument();
});

test('FUNC-62 · a series read into the second slot has its course, read from that slot', async () => {
  const map = await shown('v1', 4, 1);
  const plot = page.getByRole('slider', { name: copy.courseLabel('fir', 'V1') });
  await expect.element(plot).toHaveAttribute('aria-valuetext', '0 s: z 0.5');
  await userEvent.click(plot);
  await userEvent.keyboard('{End}');
  expect(map.volume).toBe(3);
});
