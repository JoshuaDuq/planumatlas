// Practice as the app mounts it, over the fake engine: a round takes the stage and gives it back.
import '../../styles/index.css';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import published from '../../../../public/models/cdmd/manifest.json' with { type: 'json' };
import { mulberry32 } from '../../../test/mulberry32.ts';
import { createShell } from '../../app/regions/shell-test-support.ts';
import { shareName } from '../../lib/core/practice/questions.ts';
import type { FakeEngine } from '../../lib/engine/fake.ts';
import type { Manifest, Region, Vec3 } from '../../lib/types/index.ts';

const shell = createShell();
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
});
afterEach(() => shell.close());

const world = () => shell.app.world!;
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const heading = () =>
  page.getByRole('region', { name: 'Practice' }).getByRole('heading', { level: 2 });
const nameOf = (id: string) => world().catalog.label(id).name;
const regions = () => [...world().engine.model.regions.values()];
const painted = () => [...(world().practice.round!.paint?.colors.keys() ?? [])];

/** A click on the brain, as the engine reports it. */
function click(region: Region, point: Vec3 | null = null) {
  (shell.engine as FakeEngine).emit('pick', { id: region.id, point } as never);
  flushSync();
}

async function begin(set: RegExp) {
  // The shell's own manifest carries no centroids, which the wrong names are chosen by.
  await shell.open({ manifest: published as unknown as Manifest });
  await button('Practice').click();
  await page.getByRole('button', { name: set }).click();
  await expect.element(page.getByText('1 of 12')).toBeVisible();
}

/** Answers the open question right, by its own name: the one coloured, or a region of it. */
function answer() {
  const coloured = painted()[0];
  if (coloured) {
    const wanted = nameOf(coloured);
    const choice = page
      .getByRole('region', { name: 'Practice' })
      .getByRole('button')
      .elements()
      .find((node) => wanted.startsWith(node.textContent!.trim()))!;
    (choice as HTMLElement).click();
  } else {
    const wanted = heading().element().textContent!.replace('Click on the brain:', '').trim();
    click(
      asked()[0] ??
        regions().find(({ id, atlas }) => atlas === 'learning' && nameOf(id).startsWith(wanted))!,
    );
  }
  flushSync();
}

/** Both sides of the gyrus the open question asks for. */
const asked = () =>
  regions().filter(
    ({ id, atlas }) =>
      atlas === 'desikan' &&
      heading()
        .element()
        .textContent!.trim()
        .endsWith(` ${nameOf(id)}`),
  );

const verdict = (text: string) => page.getByRole('status').filter({ hasText: text });

test('a wrong click colours both structures, once', async () => {
  await begin(/^Cortical gyri/);
  const target = asked();
  const other = regions().find(
    (region) =>
      region.atlas === 'desikan' &&
      region.kind === 'cortex' &&
      nameOf(region.id) !== nameOf(target[0]!.id) &&
      !shareName(region, target[0]!),
  )!;
  expect(painted()).toEqual([]);
  click(other);
  await expect.element(verdict('Not quite.')).toBeVisible();
  const both = [other, ...target].map(({ id }) => id).sort();
  expect(painted().sort()).toEqual(both);
  click(target[0]!);
  expect(painted().sort()).toEqual(both);
});

test('either side of the brain is right', async () => {
  await begin(/^Cortical gyri/);
  const sides = asked();
  expect(sides.map(({ hemisphere }) => hemisphere).sort()).toEqual(['left', 'right']);
  click(sides.at(-1)!);
  await expect.element(verdict('Correct')).toBeVisible();
});

test('a click before the question is on the stage counts for nothing', async () => {
  await shell.open({ manifest: published as unknown as Manifest });
  let arrive = () => {};
  vi.spyOn(world().links, 'applyReaderState').mockImplementationOnce(
    () => new Promise((resolve) => (arrive = () => resolve([]))),
  );
  await button('Practice').click();
  await page.getByRole('button', { name: /^Cortical gyri/ }).click();
  await expect.element(page.getByText('1 of 12')).toBeVisible();
  const [target] = asked();
  click(target!);
  expect(painted()).toEqual([]);
  arrive();
  await expect
    .poll(() => {
      click(target!);
      return painted().includes(target!.id);
    })
    .toBe(true);
});

test('leaving gives the reader their atlas and link back', async () => {
  await begin(/^Cortical gyri/);
  expect(world().view.current.atlas).toBe('desikan');
  expect(location.hash).not.toContain('desikan');
  await button('Leave practice').click();
  await expect.poll(() => world().view.current.atlas).toBe('destrieux');
  await expect.element(button('Practice')).toHaveFocus();
  const region = regions().find(({ atlas, kind }) => atlas === 'destrieux' && kind === 'cortex')!;
  click(region);
  await expect.poll(() => world().view.current.selectedRegion?.id).toBe(region.id);
});

test('tracts kept on other tabs leave the stage for a round and come back after it', async () => {
  await shell.open({ manifest: published as unknown as Manifest });
  const { engine, excursions, view } = world();
  const tracts = vi.spyOn(engine.tracts, 'setOverlay');
  excursions.keepTracts(true);
  const seeThrough = view.current.cortexOpacity;
  expect(seeThrough).toBeLessThan(1);
  await button('Practice').click();
  await page.getByRole('button', { name: /^Cortical gyri/ }).click();
  await expect.element(page.getByText('1 of 12')).toBeVisible();
  expect(tracts).toHaveBeenLastCalledWith(false);
  expect(world().view.current.cortexOpacity).toBe(1);
  await button('Leave practice').click();
  await expect.poll(() => tracts.mock.lastCall).toEqual([true]);
  expect(world().view.current).toMatchObject({ keepTracts: true, cortexOpacity: seeThrough });
  // Letting them go still gives back the opacity from before they were kept.
  excursions.keepTracts(false);
  expect(world().view.current.cortexOpacity).toBe(1);
});

test('a link followed as a round’s scene is given back decides on the tracts itself', async () => {
  await shell.open({ manifest: published as unknown as Manifest });
  world().excursions.keepTracts(true);
  await button('Practice').click();
  await page.getByRole('button', { name: /^Cortical gyri/ }).click();
  await expect.element(page.getByText('1 of 12')).toBeVisible();
  let arrive = () => {};
  vi.spyOn(world().links, 'applyReaderState').mockImplementationOnce(
    () => new Promise((resolve) => (arrive = () => resolve([]))),
  );
  const left = world().practice.leave();
  location.hash = '#anatomy=cdmd&view=left&lang=en';
  await expect.poll(() => world().view.current.view).toBe('left');
  arrive();
  await left;
  expect(world().view.current.keepTracts).toBe(false);
});

test('a lesion placed while the sets are offered puts them away until it is removed', async () => {
  await shell.open({ manifest: published as unknown as Manifest });
  await button('Practice').click();
  const set = page.getByRole('button', { name: /^Cortical gyri/ });
  await expect.element(set).toBeVisible();
  world().lesion.restore({ centre: [-46, 14, 16], radius: 12 }, 'lesion', null);
  await expect.element(set).not.toBeInTheDocument();
  await expect
    .element(
      page.getByText(
        'Practice is not available while a map, a simulated lesion or a stroke case is drawn on the brain.',
      ),
    )
    .toBeVisible();
  world().lesion.remove();
  await expect.element(set).toBeVisible();
});

test('starting over ends the round and keeps the reader’s own view to restore', async () => {
  await begin(/^Deep structures/);
  expect(world().view.current.cortexVisible).toBe(false);
  await button('Planum: start over').click();
  await expect.element(button('Practice')).toBeVisible();
  expect(world().practice.round).toBeNull();
  await button('Restore previous view').click();
  await expect.element(button('Restore previous view')).not.toBeInTheDocument();
  expect(world().view.current.cortexVisible).toBe(true);
});

const whiteMatter = (published.regions as unknown as Region[]).find(
  ({ kind }) => kind === 'tissue-region',
)!;
/** A point on the asked gyrus that the camera sees. */
function beside(): Vec3 | undefined {
  const { model, camera } = world().engine;
  return asked()
    .map(({ id }) => model.anchorOf(id)!)
    .find((anchor) => {
      const seen = model.seenAt(camera.project([anchor]).filter((point) => point !== null))[0];
      return seen && nameOf(seen.id) === nameOf(asked()[0]!.id);
    });
}

test.each([
  ['a tract’s region', (point: Vec3) => click(whiteMatter, point)],
  [
    'unlabelled white matter',
    (point: Vec3) => {
      (shell.engine as FakeEngine).emit('whiteMatterPoint', { point } as never);
      flushSync();
    },
  ],
])('a click on %s counts beside the structure alone', async (_, meet) => {
  await begin(/^Cortical gyri/);
  await expect.poll(() => beside()).toBeTruthy();
  const point = beside()!;
  meet([point[0], point[1], point[2] + 500]);
  expect(document.querySelector('.practice .verdict')!.textContent.trim()).toBe('');
  meet(point);
  await expect.element(verdict('Close. Try right beside it.')).toBeVisible();
  meet(point);
  await expect.element(verdict('Very close.')).toBeVisible();
});

/** The point `mm` past the edge of the asked gyrus, up the screen from a point on it. */
function past(point: Vec3, mm: number): Vec3 {
  const { model, camera } = world().engine;
  const { up } = camera.view.basis;
  const at = (distance: number) =>
    point.map((value, axis) => value + distance * up[axis]!) as never;
  const names = asked().map(({ id }) => nameOf(id));
  const on = (distance: number) => {
    const seen = model.seenAt(camera.project([at(distance)]).filter((spot) => spot !== null))[0];
    return Boolean(seen) && names.includes(nameOf(seen!.id));
  };
  let edge = 0;
  while (on(edge)) edge += 0.25;
  return at(edge + mm);
}

test('white matter counts as close within 3 mm of the edge, and not well past it', async () => {
  await begin(/^Cortical gyri/);
  await expect.poll(() => beside()).toBeTruthy();
  const point = beside()!;
  click(whiteMatter, past(point, 30));
  expect(document.querySelector('.practice .verdict')!.textContent.trim()).toBe('');
  click(whiteMatter, past(point, 2));
  await expect.element(verdict('Close. Try right beside it.')).toBeVisible();
});

test('a structure narrower than the margin is met beside the click', async () => {
  await begin(/^Cortical gyri/);
  await expect.poll(() => beside()).toBeTruthy();
  const point = beside()!;
  const { model, camera } = world().engine;
  const [clicked] = camera.project([point]);
  const { millimetres, pixels } = camera.view.scale!;
  const reach = (3 * pixels) / millimetres;
  // A patch half the margin wide, right of the click.
  const [seen] = model.seenAt([clicked!]);
  vi.spyOn(model, 'seenAt').mockImplementation((points) =>
    points.map(({ x, y }) => {
      const [across, down] = [(x - clicked!.x) / reach, (y - clicked!.y) / reach];
      return across > 0.2 && across < 0.7 && Math.abs(down) < 0.25 ? seen : null;
    }),
  );
  click(whiteMatter, point);
  await expect.element(verdict('Close. Try right beside it.')).toBeVisible();
});

test.each([true, false])('a fingertip reaches past 3 mm: touch %s', async (touch) => {
  await shell.open({ manifest: published as unknown as Manifest });
  vi.spyOn(shell.app.media, 'coarsePointer', 'get').mockReturnValue(touch);
  await button('Practice').click();
  await page.getByRole('button', { name: /^Cortical gyri/ }).click();
  await expect.poll(() => beside()).toBeTruthy();
  const point = beside()!;
  const { model, camera } = world().engine;
  // Zoomed out until 3 mm is 6 px, with the gyrus 10 to 16 px from the click.
  vi.spyOn(camera.view, 'scale', 'get').mockReturnValue({ millimetres: 10, pixels: 20 });
  const [clicked] = camera.project([point]);
  const [seen] = model.seenAt([clicked!]);
  vi.spyOn(model, 'seenAt').mockImplementation((points) =>
    points.map(({ x, y }) => (Math.hypot(x - clicked!.x, y - clicked!.y) > 10 ? seen : null)),
  );
  click(whiteMatter, point);
  if (touch) await expect.element(verdict('Close. Try right beside it.')).toBeVisible();
  else expect(document.querySelector('.practice .verdict')!.textContent.trim()).toBe('');
});

test('a second round asks the gyri the first did not', async () => {
  await begin(/^Cortical gyri/);
  const names = new Set<string>();
  const note = () => names.add(nameOf((painted()[0] ?? asked()[0]!.id)!));
  for (let number = 1; number <= 12; number++) {
    await expect.element(page.getByText(`${number} of 12`)).toBeVisible();
    note();
    answer();
    await button(number === 12 ? 'Finish' : 'Next').click();
  }
  expect(names.size).toBe(12);
  await button('New round').click();
  for (let number = 1; number <= 12; number++) {
    await expect.element(page.getByText(`${number} of 12`)).toBeVisible();
    note();
    answer();
    await button(number === 12 ? 'Finish' : 'Next').click();
  }
  expect(names.size).toBe(24);
});

/** Shows the answer to the first `count` questions. */
async function skip(count: number) {
  for (let number = 1; number <= count; number++) {
    await button('Show answer').click();
    await button('Next').click();
    await expect.element(page.getByText(new RegExp(`^${number + 1} of`))).toBeVisible();
  }
}

/** Presses a name on offer that is not the coloured structure's. */
async function misname() {
  const wanted = nameOf(painted()[0]!);
  const choices = [...document.querySelectorAll<HTMLButtonElement>('.practice .choices button')];
  const wrong = choices.find((node) => !wanted.startsWith(node.textContent!.trim()))!;
  await expect.poll(() => wrong.disabled).toBe(false);
  wrong.click();
  flushSync();
}

test.each([true, false])(
  'a wrong name says when its structure is outside the section: cut %s',
  async (cut) => {
    await begin(/^Deep structures/);
    await skip(3);
    const shows = vi.spyOn(world().engine.sections, 'shows').mockReturnValue(cut);
    await misname();
    expect(painted()).toContain(shows.mock.lastCall![0]);
    await expect.element(verdict('Not quite.')).toBeVisible();
    expect(page.getByText('Little or none in this section').elements()).toHaveLength(cut ? 0 : 1);
  },
);

test('a round over gyri and deep structures ends inside a see-through cortex', async () => {
  await shell.open({ manifest: published as unknown as Manifest });
  const marked = [15, 28, 29].map((index) => `destrieux:left:${index}`);
  for (const id of [...marked, 'learning:left:amygdala']) world().highlights.toggle(id);
  await button('Practice').click();
  await page.getByRole('button', { name: /The regions you highlighted/ }).click();
  await expect.element(page.getByText('1 of 8')).toBeVisible();
  await skip(7);
  await button('Show answer').click();
  await button('Finish').click();
  await expect.element(heading()).toHaveTextContent('Round complete');
  await expect
    .poll(() => world().view.current.cortexOpacity)
    .toBe(published.appearance.see_through_opacity);
  expect(world().view.current.cortexVisible).toBe(true);
});

test.each([844, 664])('a phone %i px high shows the answer without scrolling', async (height) => {
  await begin(/^Cortical gyri/);
  await page.viewport(390, height);
  await skip(1);
  const box = (selector: string) =>
    document.querySelector(`.practice ${selector}`)!.getBoundingClientRect();
  await expect.element(page.getByRole('tablist')).not.toBeInTheDocument();
  if (height === 844) {
    await expect
      .poll(() => box('.choices button:last-child').bottom)
      .toBeLessThanOrEqual(box('.body').bottom);
  }
  await misname();
  await expect.element(verdict('Not quite. Answer:')).toBeVisible();
  await expect.element(button('Next')).toHaveFocus();
  expect(box('.verdict').top).toBeGreaterThanOrEqual(box('.body').top);
  // A line of the definition at least.
  expect(box('.definition').top + 22).toBeLessThanOrEqual(box('.body').bottom);
  await button('Leave practice').click();
  await expect.element(page.getByRole('tablist')).toBeVisible();
});

test('what changes the scene is put away for a round', async () => {
  await begin(/^Deep structures/);
  await expect.element(page.getByRole('button', { name: /^Subject / })).not.toBeInTheDocument();
  await expect.element(button('Reset display')).not.toBeInTheDocument();
  await expect
    .element(page.getByRole('button', { name: 'Section', exact: true }))
    .not.toBeInTheDocument();
  expect(document.querySelector('#viewport')!.textContent).not.toContain('inspect');
  const { cortexVisible } = world().view.current;
  (document.activeElement as HTMLElement).blur();
  await userEvent.keyboard('c');
  expect(world().view.current.cortexVisible).toBe(cortexVisible);
  await button('Leave practice').click();
  await expect.element(page.getByRole('button', { name: /^Subject / })).toBeVisible();
});

test('a review asks what was missed until each is answered', async () => {
  await begin(/^Deep structures/);
  for (let number = 1; number <= 12; number++) {
    await expect.element(page.getByText(`${number} of 12`)).toBeVisible();
    // The first three are missed, the rest answered.
    if (number <= 3) {
      await button('Show answer').click();
    } else answer();
    await button(number === 12 ? 'Finish' : 'Next').click();
  }
  await expect.element(heading()).toHaveTextContent('Round complete');
  // The page's lists: the way out, what to review, what was found.
  const [, review] = page.getByRole('list').elements();
  expect(review!.children).toHaveLength(3);
  await button('Practise these again').click();
  await expect.element(page.getByText('3 left')).toBeVisible();
  // One missed again comes back at the end.
  await button('Show answer').click();
  await button('Next').click();
  for (const left of [3, 2, 1]) {
    await expect.element(page.getByText(`${left} left`)).toBeVisible();
    answer();
    await button(left === 1 ? 'Finish' : 'Next').click();
  }
  await expect.element(heading()).toHaveTextContent('Round complete');
  await expect.element(button('New round')).toBeVisible();
});
