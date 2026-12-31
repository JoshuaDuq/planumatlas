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
