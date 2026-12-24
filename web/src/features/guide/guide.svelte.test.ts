// The guided tour in Chromium, over a stand-in for the page: the basics and the list of topics, the
// view each stop opens, the region the basics follow, what closing leaves open, the cards that wait
// for a drag, a pick or a cut, where cards, focus and keys go, and axe. Opening it from the settings menu is the
// masthead's (Masthead.svelte.test.ts).
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { expectAxeClean } from '../../lib/ui/a11y-test-support.ts';
import '../../app/layout.css';
import { firstLaunch } from './first-launch.ts';
import { startGuide } from './tour.ts';
import type { Vec3 } from '../../lib/types/index.ts';
import * as guide from '../../lib/core/i18n/areas/guide.ts';

const TARGETS = `
  <header id="masthead">
    <div class="data-bar">
      <button class="data-toggle" aria-expanded="false" data-offers="atlas colour subject detail">Destrieux · Regions</button>
      <div class="masthead-data" hidden>
        <div class="data-field" data-field="atlas">Atlas</div>
        <div class="data-field" data-field="colour">Colour</div>
        <div class="data-field" data-field="subject">Subject</div>
        <div class="data-field" data-field="detail">Internal anatomy</div>
      </div>
    </div>
    <div class="masthead-end">
      <span class="popover-host" style="display: contents"><button>Save image</button></span>
      <span class="popover-host" style="display: contents"><button class="settings-button">⋯</button></span>
    </div>
  </header>
  <aside id="workspace-panel" style="width: 360px; height: 120px">Region detail</aside>
  <section id="sheet" style="height: 40px">Sheet</section>
  <div class="workspace-tabs" role="tablist">
    <button id="workspace-tab-functions" role="tab">Functions</button>
    <button id="workspace-tab-deficits" role="tab">Deficits</button>
    <button id="workspace-tab-circuits" role="tab">Circuits</button>
    <button id="workspace-tab-diffusion" role="tab">Tracts</button>
  </div>
  <main id="viewport" style="height: 300px">
    <canvas width="300" height="200" role="application" aria-label="Brain model"></canvas>
  </main>
  <div class="orientation-gizmo"><button>S</button></div>
  <div class="stage-dock"><div class="stage-toolbar">
    <span class="popover-host" style="display: contents"><button class="stage-tool" data-tool="section">Section</button></span>
    <span class="popover-host" style="display: contents"><button class="stage-tool" data-tool="display">Display</button></span>
    <span class="popover-host" style="display: contents"><button class="stage-tool" data-tool="place" data-offers="lesion coordinate overlay">Add</button></span>
  </div></div>`;

/** The reader's own view: a region open in a lateral view, on the Destrieux atlas. */
const READER = '#anatomy=cdmd&atlas=destrieux&detail=learning&region=destrieux:left:29&view=left';
const HOME = '#anatomy=cdmd&atlas=destrieux&detail=learning';

let closed = 0;
let dataEvents: AbortController;
let closedBy: { pointer: boolean; kept: boolean }[] = [];
let hashes: string[] = [];
const recordHash = () => hashes.push(location.hash);
beforeEach(async () => {
  await page.viewport(1280, 800);
  history.replaceState(history.state, '', READER);
  hashes = [];
  addEventListener('hashchange', recordHash);
  document.body.insertAdjacentHTML('beforeend', `<div id="fixture">${TARGETS}</div>`);
  // The app styles its own controls; the stand-ins only need to pass target-size and contrast.
  for (const button of document.querySelectorAll<HTMLElement>('#fixture button')) {
    Object.assign(button.style, { minWidth: '24px', minHeight: '24px', background: 'none' });
  }
  // The data popover as the masthead's: its toggle opens it, a press outside closes it.
  const toggle = document.querySelector<HTMLButtonElement>('#fixture .data-toggle')!;
  const showData = (open: boolean) => {
    toggle.setAttribute('aria-expanded', String(open));
    const popover = document.querySelector<HTMLElement>('#fixture .masthead-data')!;
    popover.hidden = !open;
    popover.toggleAttribute('data-open', open);
  };
  toggle.addEventListener('click', () => showData(toggle.ariaExpanded !== 'true'));
  dataEvents = new AbortController();
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!toggle.parentElement!.contains(event.target as Node)) showData(false);
    },
    { signal: dataEvents.signal },
  );
  closed = 0;
  closedBy = [];
  mriOpens = [];
  languages = [];
  reserved = [];
  sheetCalls = [];
});
afterEach(() => {
  document.querySelector<HTMLButtonElement>('.driver-popover-close-btn')?.click();
  removeEventListener('hashchange', recordHash);
  dataEvents.abort();
  document.getElementById('fixture')?.remove();
  history.replaceState(history.state, '', location.pathname + location.search);
  localStorage.removeItem('planum.guide');
});

/** A stand-in for the docked Linked MRI, opened and closed as the app's would be. */
let mriOpens: string[] = [];
const dockMri = (on: string) => {
  mriOpens.push(on);
  if (document.querySelector('.mpr-dock')) return;
  document
    .getElementById('fixture')!
    .insertAdjacentHTML(
      'beforeend',
      '<section class="mpr-dock" aria-label="Linked MRI sections" style="height: 200px"></section>',
    );
};
const mri = {
  open: dockMri,
  openDeficit: (deficit: string) => dockMri(`deficit:${deficit}`),
  close() {
    document.querySelector('.mpr-dock')?.remove();
  },
};
let languages: string[] = [];
let reserved: { right: number; bottom: number }[] = [];
let sheetCalls: string[] = [];
/** A direct choice from the brain, tree or search. Null while no tour listens. */
let pick: ((region: string) => void) | null = null;
/** The stand-in anatomy: a frontal region, an occipital one, and one with no listed function. */
const REGIONS: Record<
  string,
  { name: string; leading: string | null; anchor: Vec3; deep?: boolean }
> = {
  'destrieux:left:29': { name: 'Precentral gyrus', leading: 'motor', anchor: [-44, 13, 28] },
  'destrieux:left:5': { name: 'Cuneus', leading: 'vision', anchor: [-6, -80, 20] },
  'destrieux:left:7': { name: 'Subcallosal gyrus', leading: null, anchor: [-5, 15, -10] },
  'learning:left:putamen': { name: 'Putamen', leading: null, anchor: [-25, 5, 0], deep: true },
};
const start = (lang: 'en' | 'fr' = 'en', short = false) =>
  startGuide(lang, {
    short,
    animate: false,
    onClose: (how) => {
      closed++;
      closedBy.push(how);
    },
    onLanguage: (next) => languages.push(next),
    focusExercise: () => {},
    mri,
    onPick(listener) {
      pick = listener;
      return () => (pick = null);
    },
    sheet: { raise: () => sheetCalls.push('raise'), lower: () => sheetCalls.push('lower') },
    reserve: (band) => reserved.push(band),
    anchorOf: (region) => REGIONS[region]?.anchor ?? null,
    link: () => location.hash,
    // The card's band leaves half the room, so the brain fits from twice as far.
    fit: () => (reserved.at(-1)?.right ? 200 : 100),
    describe(region) {
      const found = REGIONS[region];
      if (!found) return null;
      const { name, leading, deep = false } = found;
      return {
        name,
        cortical: !deep,
        leading: leading ? { id: leading, name: `${leading} function` } : null,
      };
    },
  });
const card = () => document.querySelector<HTMLElement>('.driver-popover')!;
const title = () => card().querySelector('.driver-popover-title')!.textContent;
const next = () => card().querySelector<HTMLButtonElement>('.driver-popover-next-btn')!;
const key = (
  target: Element,
  type: 'keydown' | 'keyup',
  name: string,
  init?: KeyboardEventInit,
) => {
  const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

const progress = () => card().querySelector('.driver-popover-progress-text')!.textContent;
const tryLine = () => card().querySelector('.guide-try');
/** A first visit's tour, or the list's basics, after `n` presses of Next. */
const basicsAt = (n: number, lang: 'en' | 'fr' = 'en') => {
  start(lang, true);
  for (let i = 0; i < n; i++) next().click();
};
const topics = () => [...card().querySelectorAll<HTMLButtonElement>('.guide-topics button')];
const topicNames = () =>
  topics().map((topic) => topic.querySelector('.guide-topic-name')!.textContent);
const topicRow = (name: string) =>
  topics().find((topic) => topic.querySelector('.guide-topic-name')!.textContent === name)!;
/** The list as the settings menu opens it, then one of its topics after `n` presses of Next. */
const topicAt = (name: string, n = 0) => {
  start();
  topicRow(name).click();
  for (let i = 0; i < n; i++) next().click();
};
/** The titles of the stops from this one to the topic's last, which it leaves on show. */
const titlesToLast = () => {
  const titles = [title()];
  while (!['All topics', 'Start exploring', 'Done'].includes(next().textContent!)) {
    next().click();
    titles.push(title());
  }
  return titles;
};
const back = () => card().querySelector<HTMLButtonElement>('.driver-popover-prev-btn')!;
const close = () => card().querySelector<HTMLButtonElement>('.driver-popover-close-btn')!.click();
const highlighted = () => document.querySelector('.driver-active-element');
/** A press on the brain that moves `by` pixels before it lets go: a click at 0, a drag beyond. */
const press = (target: Element, by: number) => {
  const at = (type: string, x: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, clientX: 100 + x, clientY: 100, pointerId: 1 }),
    );
  at('pointerdown', 0);
  at('pointermove', by);
  at('pointerup', by);
};
const canvas = () => document.querySelector('#viewport canvas')!;

const BASICS = [
  'Welcome to Planum',
  'Choose a region',
  'Precentral gyrus',
  'Change what is drawn',
  'Cut through it',
  'motor function',
];

test('GUIDE-03 · a first visit runs the basics, then lists the topics over the view it leaves', async () => {
  start('en', true);
  await expect.poll(() => document.activeElement).toBe(next());
  expect([progress(), back().checkVisibility()]).toEqual(['1 of 6', false]);
  expect(titlesToLast()).toEqual([...BASICS, 'Where next?']);
  // The list is no step: it has no count, and does not offer the basics just finished.
  expect([progress(), next().textContent]).toEqual(['', 'Start exploring']);
  expect(topicNames()).toEqual([
    'What is drawn',
    'Looking inside',
    'Findings and pathways',
    'Adding to the brain',
  ]);
  expect(card().querySelector('.guide-kept')!.textContent).toContain('How to use Planum');
  back().click();
  expect([title(), progress()]).toEqual(['motor function', '6 of 6']);
  next().click();
  next().click();
  expect(closed).toBe(1);

  start('fr', true);
  expect([title(), progress(), card().lang]).toEqual(['Bienvenue dans Planum', '1 sur 6', 'fr']);
});

test('GUIDE-03 · the settings menu opens the list; each topic runs its stops and comes back to it', async () => {
  start();
  expect([title(), next().textContent]).toEqual(['How to use Planum', 'Done']);
  expect(topicNames()).toEqual([
    'The basics',
    'What is drawn',
    'Looking inside',
    'Findings and pathways',
    'Adding to the brain',
  ]);
  expect(topicRow('What is drawn').querySelector('.guide-topic-covers')!.textContent).toBe(
    'Atlas, colours, subject, internal anatomy',
  );
  const stops: Record<string, string[]> = {
    'What is drawn': [
      'Choose an atlas',
      'Change the colours',
      'One person or an average',
      'Change the internal anatomy',
    ],
    'Looking inside': [
      'Look from any side',
      'The scan behind it',
      'The inner surface',
      'Pull it apart',
    ],
    'Findings and pathways': ['Map a deficit', 'Follow a pathway', 'White matter'],
  };
  for (const [topic, titles] of Object.entries(stops)) {
    topicRow(topic).click();
    expect(progress(), topic).toBe(`1 of ${titles.length}`);
    expect(titlesToLast(), topic).toEqual(titles);
    next().click();
    expect(title()).toBe('Where next?');
  }
  topicRow('The basics').click();
  expect(titlesToLast()).toEqual([...BASICS, 'Where next?']);
  // Going from topic to topic is no close: the reader's view comes back when the tour ends.
  expect(closed).toBe(0);
  next().click();
  expect([closed, location.hash]).toEqual([1, READER]);
});

test('a topic is ticked in the list once its last stop is done, not when it is left', () => {
  const seen = () => Boolean(topicRow('Adding to the brain').querySelector('.guide-topic-seen'));
  topicAt('Adding to the brain', 1);
  key(next(), 'keydown', 'Escape');
  start();
  expect(seen()).toBe(false);
  topicRow('Adding to the brain').click();
  expect(titlesToLast()).toEqual(['Place a lesion', 'Find a coordinate', 'Bring your own map']);
  next().click();
  expect(seen()).toBe(true);
});

test('each stop opens its feature, leaves the page undimmed, and closing puts the reader’s view back', () => {
  const entries = history.length;
  const showing = () =>
    document.documentElement.hasAttribute('data-guide-showing') &&
    !document.body.classList.contains('driver-active');
  const views = (topic: string) => {
    topicAt(topic);
    const shown = [location.hash];
    expect(showing(), title()).toBe(true);
    while (next().textContent !== 'All topics' && title() !== 'Where next?') {
      next().click();
      shown.push(location.hash);
      expect(showing(), title()).toBe(true);
    }
    close();
    expect(location.hash, topic).toBe(READER);
    return shown;
  };
  const precentral = `${HOME}&region=destrieux:left:29`;
  expect(views('The basics')).toEqual([
    HOME,
    HOME,
    // A reader who chose no region is shown the left precentral gyrus.
    `${precentral}&focus=1&keepcortex=1`,
    `${precentral}&colors=network`,
    `${precentral}&cut=coronal&pos=13`,
    // The stop's atlas replaces the reader's, as opening a function in the app does.
    '#anatomy=cdmd&atlas=hcp-mmp&detail=learning&cuts=hcp-mmp&tab=functions&function=motor',
    READER,
  ]);
  // The top bar's lists: another atlas, another colour, the subject over the home view (choosing
  // one would reload the page), and another level of internal anatomy inside one hemisphere.
  expect(views('What is drawn')).toEqual([
    '#anatomy=cdmd&atlas=hcp-mmp&detail=learning&cuts=hcp-mmp',
    `${HOME}&colors=lobe`,
    HOME,
    '#anatomy=cdmd&atlas=destrieux&detail=aseg&hemi=left&view=right',
  ]);
  expect(views('Looking inside')).toEqual([
    `${HOME}&view=superior`,
    `${precentral}&cut=coronal`,
    `${HOME}&hemi=left&view=right`,
    `${HOME}&explode=1&view=anterior`,
  ]);
  expect(views('Findings and pathways')).toEqual([
    `${HOME}&tab=deficits&deficit=aphasia`,
    `${HOME}&tab=circuits&circuit=vision`,
    `${HOME}&tab=diffusion`,
  ]);
  expect(views('Adding to the brain')).toEqual([
    `${HOME}&lesion=-44,13,28,10`,
    `${HOME}&coord=-38,44,26&space=unstated`,
    // Overlay: a reader's map is never in a link.
    HOME,
  ]);
  // A view already on show is not restored again, so the camera is left where it is.
  expect(hashes.some((hash, i) => hash === hashes[i - 1])).toBe(false);
  expect(document.documentElement.hasAttribute('data-guide-showing')).toBe(false);
  // The stops replace the entry: Back still leaves the page the reader came from.
  expect(history.length).toBe(entries);
});

test('GUIDE-06 · the welcome waits for a drag, a wheel or a camera key on the brain, says Done, then moves on', async () => {
  history.replaceState(history.state, '', HOME);
  start('en', true);
  expect([title(), tryLine()!.textContent]).toEqual(['Welcome to Planum', 'Try it']);
  // A click, a press that barely moves, and a drag on something else are not a turn.
  press(canvas(), 0);
  press(canvas(), 6);
  press(document.querySelector('.orientation-gizmo button')!, 60);
  expect(card().hasAttribute('data-done')).toBe(false);
  // The reader's camera, as the app writes it once the drag rests.
  const turned = `${HOME}&cam=1,2,3,4,5,6`;
  history.replaceState(history.state, '', turned);
  const events = hashes.length;
  press(canvas(), 40);
  expect([card().hasAttribute('data-done'), tryLine()!.textContent]).toEqual([true, 'Done']);
  expect(title()).toBe('Welcome to Planum');
  await expect.poll(title, { timeout: 3000 }).toBe('Choose a region');
  // The next card keeps the reader's camera: no view is restored over it.
  expect([location.hash, hashes.length]).toEqual([turned, events]);
  close();
  // A wheel over the brain and an arrow key on it turn it too.
  for (const event of [
    new WheelEvent('wheel', { bubbles: true, deltaY: 40 }),
    new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowLeft' }),
  ]) {
    start('en', true);
    canvas().dispatchEvent(event);
    expect(card().hasAttribute('data-done'), event.type).toBe(true);
    close();
  }
});

test('GUIDE-07 · Choose a region waits for a pick, and the basics follow that region', async () => {
  history.replaceState(history.state, '', HOME);
  basicsAt(1);
  expect([title(), tryLine()!.textContent]).toEqual(['Choose a region', 'Try it']);
  const chosen = `${HOME}&region=destrieux:left:5`;
  const camera = '&cam=1,2,3,4,5,6';
  history.replaceState(history.state, '', chosen + camera);
  pick!('destrieux:left:5');
  expect(tryLine()!.textContent).toBe('Done');
  await expect.poll(title, { timeout: 3000 }).toBe('Cuneus');
  expect(highlighted()).toBe(document.getElementById('workspace-panel'));
  expect(location.hash).toBe(`${chosen}${camera}&focus=1&keepcortex=1`);
  next().click();
  expect([title(), highlighted()]).toEqual([
    'Change what is drawn',
    document.querySelector('.data-toggle'),
  ]);
  expect(location.hash).toBe(`${chosen}${camera}&colors=network`);
  // The lists stay closed, off the brain they change, and their button goes on saying so.
  expect(document.querySelector<HTMLElement>('.masthead-data')!.hidden).toBe(true);
  await expect.poll(() => document.querySelector('.data-toggle')!.ariaExpanded).toBe('false');
  next().click();
  // The cut goes through the region's anchor, seen from behind as it lies at the back of the brain.
  expect(location.hash).toBe(`${chosen}&cut=coronal&pos=-80&rev=1`);
  next().click();
  expect(title()).toBe('vision function');
  expect(location.hash).toContain('function=vision');
  expect(location.hash).toContain(camera);
  // Back over the cut, the region and the camera are still the reader's.
  back().click();
  back().click();
  expect(location.hash).toBe(`${chosen}${camera}&colors=network`);
});

test('GUIDE-07 · another pick at a later stop on the surface is the one followed', () => {
  history.replaceState(history.state, '', HOME);
  basicsAt(1);
  history.replaceState(history.state, '', `${HOME}&region=destrieux:left:5`);
  pick!('destrieux:left:5');
  next().click();
  history.replaceState(history.state, '', `${HOME}&region=destrieux:left:29&focus=1`);
  pick!('destrieux:left:29');
  next().click();
  expect(location.hash).toBe(`${HOME}&region=destrieux:left:29&colors=network`);
  close();
  expect(pick).toBeNull();
});

test('a region with no listed function shows language in the words written for it', () => {
  history.replaceState(history.state, '', HOME);
  basicsAt(1);
  history.replaceState(history.state, '', `${HOME}&region=destrieux:left:7`);
  pick!('destrieux:left:7');
  for (let i = 0; i < 4; i++) next().click();
  expect(title()).toBe('Map a function');
  expect(location.hash).toContain('function=language');
  expect(card().querySelector('.driver-popover-description')!.textContent).toContain('language');
});

test('GUIDE-07 · the detail keeps the view that made a search result visible', () => {
  basicsAt(1);
  // A deep structure found by name opens focused; one shown on a cut keeps the cut, which Focus would lose.
  for (const view of ['focus=1&cam=1,2,3,4,5,6', 'cut=coronal&pos=4']) {
    const opened = `${HOME}&region=learning:right:hippocampus&${view}`;
    history.replaceState(history.state, '', opened);
    const events = hashes.length;
    pick!('learning:right:hippocampus');
    next().click();
    expect([location.hash, hashes.length]).toEqual([opened, events]);
    // A region the anatomy cannot name keeps the card's own title.
    expect(title()).toBe('The region in detail');
    back().click();
  }
});

test('GUIDE-07 · Focus leaves the cortex see-through around a deep structure, or as the search left it', () => {
  // A cortical region that no view shows is focused through a see-through cortex.
  for (const [region, found, shown] of [
    ['learning:left:putamen', '', '&focus=1'],
    ['destrieux:left:7', '&focus=1', '&focus=1'],
  ] as const) {
    basicsAt(1);
    const opened = `${HOME}&region=${region}`;
    history.replaceState(history.state, '', opened + found);
    pick!(region);
    next().click();
    expect(location.hash).toBe(opened + shown);
    close();
  }
});

test('GUIDE-06 · Cut through it says Done once the slider moves, and stays for more', async () => {
  document
    .getElementById('fixture')!
    .insertAdjacentHTML(
      'beforeend',
      '<div class="section-bar"><input type="range" aria-label="Position"></div>',
    );
  const slider = document.querySelector<HTMLInputElement>('.section-bar input')!;
  // The app's slider steps itself on its keys and wheel, which raise no input event.
  for (const event of [
    new Event('input', { bubbles: true }),
    new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }),
    new WheelEvent('wheel', { bubbles: true, deltaY: 40 }),
  ]) {
    basicsAt(4);
    key(slider, 'keydown', 'Tab');
    expect(card().hasAttribute('data-done')).toBe(false);
    slider.dispatchEvent(event);
    expect([card().hasAttribute('data-done'), tryLine()!.textContent]).toEqual([true, 'Done']);
  }
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(title()).toBe('Cut through it');
  // From the card, the keyboard reaches the slider.
  basicsAt(4);
  await expect.poll(() => document.activeElement, { timeout: 2000 }).toBe(next());
  card().querySelector<HTMLButtonElement>('.guide-focus')!.click();
  expect(document.activeElement).toBe(slider);
});

test('closing leaves the chosen region open for a reader who came on the plain view, and no other', () => {
  const region = `${HOME}&region=destrieux:left:5`;
  const chosen = `${region}&cam=1,2,3,4,5,6`;
  // The card's band goes back to the brain: the camera, on its own heading, comes in to fill the room.
  const left = `${region}&cam=2.5,3.5,4.5,4,5,6`;
  const choose = () => {
    basicsAt(1);
    history.replaceState(history.state, '', chosen);
    pick!('destrieux:left:5');
  };
  history.replaceState(history.state, '', HOME);
  choose();
  for (let i = 0; i < 5; i++) next().click();
  // The list is already over the view the reader is left with, turned as they turn it there.
  expect([title(), location.hash]).toEqual(['Where next?', chosen]);
  history.replaceState(history.state, '', `${region}&cam=8,5,6,4,5,6`);
  next().click();
  expect([location.hash, closedBy.at(-1)!.kept]).toEqual([`${region}&cam=6,5,6,4,5,6`, true]);
  // Closed early, the same.
  history.replaceState(history.state, '', HOME);
  choose();
  close();
  expect([location.hash, closedBy.at(-1)!.kept]).toEqual([left, true]);
  // A reader with a view of their own gets it back.
  history.replaceState(history.state, '', READER);
  choose();
  close();
  expect([location.hash, closedBy.at(-1)!.kept]).toEqual([READER, false]);
  // One who chose no region goes back to the plain view.
  history.replaceState(history.state, '', HOME);
  basicsAt(3);
  close();
  expect([location.hash, closedBy.at(-1)!.kept]).toEqual([HOME, false]);
});

test('a phone’s sheet rises for the region’s detail and comes down for the next stop or the close', async () => {
  await page.viewport(390, 800);
  basicsAt(2);
  expect(highlighted()).toBe(document.getElementById('sheet'));
  expect(sheetCalls).toEqual(['raise']);
  next().click();
  expect(sheetCalls).toEqual(['raise', 'lower']);
  close();
  expect(sheetCalls).toEqual(['raise', 'lower']);
  // A second pick of a region raises the sheet, so a close after a pick lowers it (at peek, a no-op).
  basicsAt(1);
  pick!('destrieux:left:5');
  close();
  expect(sheetCalls).toEqual(['raise', 'lower', 'lower']);
  // A desktop's panel is beside the stage: nothing is raised.
  await page.viewport(1280, 800);
  sheetCalls = [];
  basicsAt(3);
  expect(sheetCalls).toEqual([]);
});

test("GUIDE-04 · the reader's colour gives way to the stops' own, and comes back when the tour ends", () => {
  history.replaceState(history.state, '', `${HOME}&colors=supply`);
  start('en', true);
  const shown = [location.hash];
  for (let i = 1; i < 6; i++) {
    next().click();
    shown.push(location.hash);
  }
  expect(shown.map((hash) => /colors=(\w+)/.exec(hash)?.[1])).toEqual([
    undefined,
    undefined,
    undefined,
    'network',
    undefined,
    undefined,
  ]);
  close();
  expect(location.hash).toBe(`${HOME}&colors=supply`);
});

test('the exploded view stop pulls the brain apart, and going back or closing puts it back', () => {
  const exploded = () => location.hash.includes('explode=1');
  topicAt('Looking inside', 3);
  expect([title(), exploded()]).toEqual(['Pull it apart', true]);
  expect(highlighted()).toBe(document.querySelector('.stage-tool[data-tool="display"]'));
  back().click();
  expect([title(), exploded()]).toEqual(['The inner surface', false]);
  next().click();
  key(next(), 'keydown', 'Escape');
  expect([closed, location.hash]).toEqual([1, READER]);
});

test('every stop leaves the page live, and a press outside the card keeps the tour', async () => {
  const pressed: string[] = [];
  const tab = document.getElementById('workspace-tab-functions')!;
  tab.addEventListener('click', () => pressed.push(title()));
  start('en', true);
  // driver.js draws its overlay on the stop's first frame; a real pointer goes through it.
  await expect.poll(() => document.querySelector('.driver-overlay path')).not.toBeNull();
  await userEvent.click(tab);
  next().click();
  await userEvent.click(tab);
  expect(pressed).toEqual(['Welcome to Planum', 'Choose a region']);
  expect([title(), closed]).toEqual(['Choose a region', 0]);
});

test('the close says whether a pointer or the keyboard ended the tour', async () => {
  start();
  await userEvent.click(card().querySelector('.driver-popover-close-btn')!);
  start();
  next().focus();
  key(next(), 'keydown', 'Escape');
  expect(closedBy.map(({ pointer }) => pointer)).toEqual([true, false]);
});

test('starting the tour again ends the one under way first, so the reader’s view still comes back', () => {
  topicAt('Looking inside');
  expect(location.hash).toBe(`${HOME}&view=superior`);
  start();
  expect([closed, title(), location.hash]).toEqual([1, 'How to use Planum', READER]);
});

test('the Linked MRI stop opens the panel it points at, and leaving closes only what it opened', () => {
  topicAt('Looking inside', 1);
  expect(title()).toBe('The scan behind it');
  expect(highlighted()).toBe(document.querySelector('.mpr-dock'));
  next().click();
  expect(document.querySelector('.mpr-dock')).toBeNull();
  back().click();
  // On the left precentral gyrus, which the stop selects as its link does.
  expect([title(), mriOpens]).toEqual([
    'The scan behind it',
    ['destrieux:left:29', 'destrieux:left:29'],
  ]);
  close();
  expect(document.querySelector('.mpr-dock')).toBeNull();

  // A panel the reader already had open stays open.
  mri.open('destrieux:left:29');
  topicAt('Looking inside', 2);
  expect(title()).toBe('The inner surface');
  expect(document.querySelector('.mpr-dock')).not.toBeNull();
});

test('the Linked MRI stop opens on the region the basics followed', () => {
  history.replaceState(history.state, '', HOME);
  basicsAt(1);
  history.replaceState(history.state, '', `${HOME}&region=destrieux:left:5`);
  pick!('destrieux:left:5');
  for (let i = 0; i < 5; i++) next().click();
  topicRow('Looking inside').click();
  next().click();
  expect(mriOpens).toEqual(['destrieux:left:5']);
  expect(location.hash).toBe(`${HOME}&region=destrieux:left:5&cut=coronal`);
});

test('the top bar’s stops open the data popover on their lists, keep it open from one to the next, and leaving closes only what they opened', async () => {
  const toggle = document.querySelector<HTMLButtonElement>('.data-toggle')!;
  const field = (name: string) => document.querySelector(`[data-field="${name}"]`);
  const onward = async (arrow: string) => {
    await expect.poll(() => document.activeElement).toBe(next());
    await userEvent.keyboard(arrow);
  };
  topicAt('What is drawn');
  const stops = [
    ['Choose an atlas', 'atlas'],
    ['Change the colours', 'colour'],
    ['One person or an average', 'subject'],
    ['Change the internal anatomy', 'detail'],
  ] as const;
  for (const [stop, name] of stops) {
    expect([title(), toggle.ariaExpanded]).toEqual([stop, 'true']);
    expect(highlighted()).toBe(field(name));
    await onward('{ArrowRight}');
  }
  // Next by keyboard presses nothing outside the popover: the tour closes it past its last list.
  expect([title(), toggle.ariaExpanded]).toEqual(['Where next?', 'false']);
  topicRow('What is drawn').click();
  // A press elsewhere on the page closes it, as the masthead's does: the next of its stops reopens it.
  await userEvent.click(canvas());
  expect(toggle.ariaExpanded).toBe('false');
  next().focus();
  await onward('{ArrowRight}');
  expect([title(), toggle.ariaExpanded]).toEqual(['Change the colours', 'true']);
  // Closing the tour closes it.
  await onward('{Escape}');
  expect([closed, toggle.ariaExpanded]).toEqual([1, 'false']);
  // One the reader had open stays open after the stops.
  toggle.click();
  topicAt('What is drawn', 4);
  expect([title(), toggle.ariaExpanded]).toEqual(['Where next?', 'true']);
});

test('a list or a tool this page does not offer has no stop, and its topic does not name it', () => {
  document.querySelector<HTMLElement>('.data-toggle')!.dataset.offers = 'atlas colour';
  document.querySelector<HTMLElement>('.stage-tool[data-tool="place"]')!.dataset.offers =
    'lesion coordinate';
  document.querySelector<HTMLElement>('.orientation-gizmo')!.style.display = 'none';
  const covers = (name: string) => topicRow(name).querySelector('.guide-topic-covers')!.textContent;
  start();
  expect(covers('What is drawn')).toBe('Atlas, colours');
  expect(covers('Adding to the brain')).toBe('A lesion, a coordinate');
  expect(covers('Looking inside')).toBe('MRI, inner surface, exploded view');
  topicRow('What is drawn').click();
  expect(progress()).toBe('1 of 2');
  expect(titlesToLast()).toEqual(['Choose an atlas', 'Change the colours']);
});

test('the top bar’s cards sit in the stage’s far corner over the dock’s line, clear of the lists', async () => {
  topicAt('What is drawn', 3);
  expect(title()).toBe('Change the internal anatomy');
  const stage = canvas().getBoundingClientRect();
  const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().right), { timeout: 2000 })
    .toBe(Math.round(stage.right - 8));
  expect(Math.round(card().getBoundingClientRect().bottom)).toBe(Math.round(dock.top - 8));
  // The anatomy the choice changed is framed above the card.
  await expect
    .poll(() => reserved.at(-1))
    .toEqual({ right: 0, bottom: Math.round(card().offsetHeight) + 16 });
  // In a window too narrow for that the list lies where the card would sit: it sits left of the list.
  const list = document.querySelector<HTMLElement>('[data-field="detail"]')!;
  Object.assign(list.style, {
    position: 'fixed',
    top: '0',
    right: '0',
    width: '360px',
    height: '100vh',
  });
  dispatchEvent(new Event('resize'));
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().right), { timeout: 2000 })
    .toBe(Math.round(list.getBoundingClientRect().left - 8));
});

test('Change what is drawn moves its card off the lists once the reader opens them, and back', async () => {
  basicsAt(3);
  expect(title()).toBe('Change what is drawn');
  const stage = canvas().getBoundingClientRect();
  const dockTop = () => document.querySelector('.stage-dock')!.getBoundingClientRect().top;
  const toggle = document.querySelector<HTMLButtonElement>('.data-toggle')!;
  const centre = () => {
    const { top, height } = card().getBoundingClientRect();
    return Math.round(top + height / 2);
  };
  await expect.poll(centre, { timeout: 2000 }).toBe(Math.round(stage.top + stage.height / 2));
  await userEvent.click(toggle);
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().bottom - dockTop()), { timeout: 2000 })
    .toBe(-8);
  expect(title()).toBe('Change what is drawn');
  await userEvent.click(toggle);
  await expect.poll(centre, { timeout: 2000 }).toBe(Math.round(stage.top + stage.height / 2));
  // Left open, they close with the stop whose card had them opened.
  await userEvent.click(toggle);
  await expect.poll(centre, { timeout: 2000 }).not.toBe(Math.round(stage.top + stage.height / 2));
  next().click();
  expect([title(), toggle.ariaExpanded]).toEqual(['Cut through it', 'false']);
});

test('Map a deficit opens the Linked MRI on its paint, closed once the tour moves on', () => {
  topicAt('Findings and pathways');
  expect([title(), mriOpens]).toEqual(['Map a deficit', ['deficit:aphasia']]);
  expect(document.querySelector('.mpr-dock')).not.toBeNull();
  next().click();
  expect(title()).toBe('Follow a pathway');
  expect(document.querySelector('.mpr-dock')).toBeNull();
});

test('a card in the stage rises over a section bar that reaches its column', async () => {
  basicsAt(4);
  await expect.poll(() => getComputedStyle(card()).visibility).toBe('visible');
  const at = card().getBoundingClientRect();
  document
    .getElementById('fixture')!
    .insertAdjacentHTML(
      'beforeend',
      `<div class="section-bar" style="position: fixed; left: 0; top: ${at.bottom - 20}px; width: 100vw; height: 90px"></div>`,
    );
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().bottom), { timeout: 2000 })
    .toBe(Math.round(at.bottom - 20 - 8));
});

test('a card in the stage moves under a colour key that reaches it', async () => {
  basicsAt(3);
  await expect.poll(() => getComputedStyle(card()).visibility).toBe('visible');
  const at = card().getBoundingClientRect();
  document
    .getElementById('fixture')!
    .insertAdjacentHTML(
      'beforeend',
      `<div class="stage-keys" style="position: fixed; right: 0; top: 0; width: 200px; height: ${at.top + 20}px"></div>`,
    );
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().top), { timeout: 2000 })
    .toBe(Math.round(at.top + 20 + 8));
});

test('a phone leaves the Linked MRI out, as its scan opens over the page', async () => {
  await page.viewport(390, 800);
  topicAt('Looking inside');
  expect(progress()).toBe('1 of 3');
  titlesToLast();
  close();
  topicAt('Findings and pathways');
  expect(title()).toBe('Map a deficit');
  expect(mriOpens).toEqual([]);
});

test('a window too narrow to dock the Linked MRI leaves its stop out, and a resize keeps the tour’s place', async () => {
  // 900 px less the 360 px rail is narrower than the dock and the stage's minimum widths.
  await page.viewport(900, 800);
  topicAt('Looking inside');
  expect(progress()).toBe('1 of 3');
  await page.viewport(1280, 800);
  await expect.poll(progress).toBe('1 of 4');
  next().click();
  expect(title()).toBe('The scan behind it');
  expect(document.querySelector('.mpr-dock')).not.toBeNull();
  // The dock no longer fits: the tour goes on at the next stop and closes the panel it opened.
  await page.viewport(900, 800);
  await expect.poll(title).toBe('The inner surface');
  expect(progress()).toBe('2 of 3');
  expect(document.querySelector('.mpr-dock')).toBeNull();
});

test('the basics keep one seat in the stage’s dark space, in a band the anatomy is framed clear of', async () => {
  // The stage lies right of the tabs, as the panel does beside it: a card driver.js puts beside a tab
  // starts over the panel.
  Object.assign(document.querySelector<HTMLElement>('#viewport canvas')!.style, {
    marginLeft: '400px',
    width: '600px',
  });
  start('en', true);
  const stage = canvas().getBoundingClientRect();
  for (const stop of BASICS) {
    expect(title()).toBe(stop);
    await expect
      .poll(() => Math.round(card().getBoundingClientRect().right), { timeout: 2000 })
      .toBe(Math.round(stage.right - 8));
    const box = card().getBoundingClientRect();
    expect(Math.round(box.top + box.height / 2)).toBe(Math.round(stage.top + stage.height / 2));
    expect(reserved.at(-1)).toEqual({ right: Math.round(box.width) + 16, bottom: 0 });
    next().click();
  }
  close();
  expect(reserved.at(-1)).toEqual({ right: 0, bottom: 0 });
  // A stop on a stage tool keeps the seat, off the brain the tool changed, and off the tool's menu.
  topicAt('Looking inside', 3);
  expect(title()).toBe('Pull it apart');
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().right), { timeout: 2000 })
    .toBe(Math.round(stage.right - 8));
  expect(reserved.at(-1)).toEqual({ right: Math.round(card().offsetWidth) + 16, bottom: 0 });
});

test('a new card is hidden until it takes its seat, so it never shows where driver.js put it', async () => {
  basicsAt(1);
  // Rendered beside the stage by driver.js, not yet moved into it.
  expect(getComputedStyle(card()).visibility).toBe('hidden');
  const stage = canvas().getBoundingClientRect();
  await expect.poll(() => getComputedStyle(card()).visibility).toBe('visible');
  // Shown already at its seat, with no slide from where it was rendered.
  expect(Math.round(card().getBoundingClientRect().right)).toBe(Math.round(stage.right - 8));
  expect(document.activeElement).toBe(next());
});

test('beside the docked MRI the card sits over the dock, inside the stage, and the anatomy above it', async () => {
  Object.assign(document.querySelector<HTMLElement>('#viewport canvas')!.style, {
    marginLeft: '400px',
    width: '600px',
  });
  const stage = canvas().getBoundingClientRect();
  for (const [topic, n, stop] of [
    ['Findings and pathways', 0, 'Map a deficit'],
    ['Looking inside', 1, 'The scan behind it'],
  ] as const) {
    topicAt(topic, n);
    expect(title()).toBe(stop);
    const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
    await expect
      .poll(() => Math.round(card().getBoundingClientRect().bottom), { timeout: 2000 })
      .toBe(Math.round(dock.top - 8));
    expect(Math.round(card().getBoundingClientRect().left)).toBe(Math.round(stage.left + 8));
    await expect
      .poll(() => reserved.at(-1))
      .toEqual({ right: 0, bottom: Math.round(card().offsetHeight) + 16 });
    close();
  }
});

/** A phone's page: the stage down to a sheet at the foot of the screen, the dock over it. */
const phonePage = async (width: number, height: number, sheetHeight: number) => {
  await page.viewport(width, height);
  const sheet = document.getElementById('sheet')!;
  sheet.dataset.panel = 'hidden';
  Object.assign(sheet.style, {
    position: 'fixed',
    bottom: '0',
    height: `${sheetHeight}px`,
    paddingBottom: '12px',
  });
  Object.assign(document.querySelector<HTMLElement>('#viewport canvas')!.style, {
    position: 'fixed',
    top: '52px',
    height: `${height - 52}px`,
  });
  Object.assign(document.querySelector<HTMLElement>('.stage-dock')!.style, {
    position: 'fixed',
    top: `${height - sheetHeight - 60}px`,
    bottom: 'auto',
  });
  return sheet;
};

test('a phone’s cards sit at the foot of the screen, over the sheet; the region choice leaves its search in reach', async () => {
  const sheet = await phonePage(320, 568, 168);
  start('fr', true);
  const foot = innerHeight - 12 - 8;
  const bottom = () => Math.round(card().getBoundingClientRect().bottom);
  const seats = [
    ['Bienvenue dans Planum', foot],
    ['Choisir une région', Math.round(sheet.getBoundingClientRect().top - 8)],
    ['Precentral gyrus', foot],
    ['Changer ce qui est dessiné', foot],
    ['Couper le cerveau', foot],
  ] as const;
  for (const [stop, seat] of seats) {
    expect(title()).toBe(stop);
    await expect.poll(bottom, { timeout: 2000 }).toBe(seat);
    // What the card takes of the stage over the dock is given back to the anatomy's framing.
    const dock = document.querySelector('.stage-dock')!.getBoundingClientRect();
    const top = Math.round(card().getBoundingClientRect().top);
    expect(reserved.at(-1)).toEqual({ right: 0, bottom: Math.max(0, dock.top - top + 8) });
    next().click();
  }
  close();
  expect(reserved.at(-1)).toEqual({ right: 0, bottom: 0 });
});

test('a landscape phone keeps the opening card off the model and the region cards off the rail', async () => {
  await page.viewport(667, 375);
  const rail = document.getElementById('sheet')!;
  Object.assign(rail.style, {
    position: 'fixed',
    top: '52px',
    left: '0',
    height: '323px',
    width: '290px',
  });
  start('fr', true);
  expect(title()).toBe('Bienvenue dans Planum');
  await expect.poll(() => card().getBoundingClientRect().right).toBeLessThanOrEqual(290);
  expect(reserved.at(-1)).toEqual({ right: 0, bottom: 0 });
  expect(card().scrollWidth).toBeLessThanOrEqual(card().clientWidth);
  next().click();
  for (const stop of ['Choisir une région', 'Precentral gyrus']) {
    expect(title()).toBe(stop);
    await expect.poll(() => card().getBoundingClientRect().left).toBeGreaterThanOrEqual(290);
    expect(card().getBoundingClientRect().right).toBeLessThanOrEqual(innerWidth - 7);
    rail.style.width = '390px';
    await expect.poll(() => card().getBoundingClientRect().left).toBeGreaterThanOrEqual(390);
    rail.style.width = '290px';
    next().click();
  }
});

test('Choose a region leaves search clear at half and moves above the full results', async () => {
  await page.viewport(390, 844);
  const sheet = document.getElementById('sheet')!;
  sheet.dataset.panel = 'shown';
  sheet.dataset.detent = 'half';
  Object.assign(sheet.style, { position: 'fixed', bottom: '0', height: '400px' });
  const field = document.createElement('div');
  field.className = 'search-box';
  Object.assign(field.style, { height: '44px', marginTop: '80px' });
  sheet.replaceChildren(document.querySelector('.workspace-tabs')!, field);
  basicsAt(1);
  await expect
    .poll(() => card().getBoundingClientRect().top)
    .toBeGreaterThan(field.getBoundingClientRect().bottom);
  sheet.dataset.detent = 'full';
  sheet.style.height = '664px';
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(Math.round(sheet.getBoundingClientRect().top));
});

test('a phone’s panel tab cards sit under the tabs, or over them where the screen ends', async () => {
  await page.viewport(390, 800);
  Object.assign(document.querySelector<HTMLElement>('#viewport')!.style, { height: '600px' });
  topicAt('Findings and pathways');
  const tab = (id: string) =>
    document.querySelector(`#workspace-tab-${id}`)!.getBoundingClientRect();
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().top), { timeout: 2000 })
    .toBe(Math.round(tab('deficits').bottom + 8));
  Object.assign(document.querySelector<HTMLElement>('[role="tablist"]')!.style, {
    position: 'fixed',
    bottom: '0',
  });
  next().click();
  expect(title()).toBe('Follow a pathway');
  await expect
    .poll(() => Math.round(card().getBoundingClientRect().bottom), { timeout: 2000 })
    .toBe(Math.round(tab('circuits').top - 8));
});

test('the first card offers the other language; choosing it starts the tour again in it', async () => {
  history.replaceState(history.state, '', `${READER}&lang=en`);
  start('en', true);
  const choice = () => card().querySelector<HTMLButtonElement>('.guide-language');
  expect([choice()!.textContent, choice()!.lang]).toEqual(['Français', 'fr']);
  await userEvent.click(choice()!);
  expect(languages).toEqual(['fr']);
  expect([title(), card().lang, closed]).toEqual(['Bienvenue dans Planum', 'fr', 0]);
  expect(choice()!.textContent).toBe('English');
  // The stops show the home view in the new language, and closing keeps it.
  expect(location.hash).toBe(`${HOME}&lang=fr`);
  next().click();
  expect(choice()).toBeNull();
  close();
  expect([location.hash, closed]).toEqual([`${READER}&lang=fr`, 1]);
});

test('the first launch offers the tour once, and only to a page opened plainly', () => {
  expect(firstLaunch(HOME)).toBe(true);
  expect(firstLaunch('')).toBe(true);
  expect(firstLaunch(READER)).toBe(false);
  // Blocked site data cannot remember the tour was seen, which would open it on every visit.
  expect(firstLaunch(HOME, null)).toBe(false);
  start();
  expect(firstLaunch(HOME)).toBe(false);
});

test('a target re-rendered after the tour starts is still the one highlighted', () => {
  topicAt('Looking inside');
  const tool = document.querySelector('.stage-tool[data-tool="display"]')!;
  const again = tool.cloneNode(true);
  tool.replaceWith(again);
  next().click();
  next().click();
  expect([title(), highlighted()]).toEqual(['The inner surface', again]);
});

test('the card answers the arrows and Escape, claimed from the page keymap; elsewhere they stay the page’s', () => {
  start('en', true);
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey', 'isComposing']) {
    expect(key(next(), 'keydown', 'ArrowRight', { [modifier]: true }).defaultPrevented).toBe(false);
  }
  expect(title()).toBe('Welcome to Planum');
  for (const name of ['ArrowUp', 'ArrowDown']) {
    expect(key(next(), 'keydown', name).defaultPrevented, name).toBe(true);
  }
  // Enter and Space press the focused button; claiming them would stop the tour's own buttons.
  expect(key(next(), 'keydown', 'Enter').defaultPrevented).toBe(false);
  expect(key(next(), 'keydown', ' ').defaultPrevented).toBe(false);
  expect(key(next(), 'keydown', 'ArrowLeft').defaultPrevented).toBe(true);
  expect(title()).toBe('Welcome to Planum');
  expect(key(next(), 'keydown', 'ArrowRight').defaultPrevented).toBe(true);
  expect(title()).toBe('Choose a region');
  // Escape in an open menu, or on the brain, is the page's: the tour stays.
  const elsewhere = document.querySelector('.orientation-gizmo button')!;
  expect(key(elsewhere, 'keydown', 'Escape').defaultPrevented).toBe(false);
  key(elsewhere, 'keyup', 'Escape');
  expect(title()).toBe('Choose a region');
  expect(key(next(), 'keydown', 'ArrowLeft').defaultPrevented).toBe(true);
  expect(title()).toBe('Welcome to Planum');
  // On the list the button closes the tour, which is no step to the right.
  titlesToLast();
  key(next(), 'keydown', 'ArrowRight');
  expect([title(), closed]).toEqual(['Where next?', 0]);
  expect(key(next(), 'keydown', 'Escape').defaultPrevented).toBe(true);
  expect(closed).toBe(1);
  expect(document.querySelector('.driver-popover')).toBeNull();
  expect(location.hash).toBe(READER);
});

test('axe: light and dark, desktop and 390 px', async () => {
  // The first card, one with its exercise done, and the list with a topic ticked.
  start('en', true);
  await expectAxeClean();
  press(canvas(), 40);
  await expectAxeClean();
  close();
  topicAt('Adding to the brain', 3);
  expect(topicRow('Adding to the brain').querySelector('.guide-topic-seen')).not.toBeNull();
  await expectAxeClean();
});

test('GUIDE-03 · on the MNI template the welcome and White matter describe the template; CDMD keeps its own', () => {
  const description = () => card().querySelector('.driver-popover-description')!.textContent;
  const cdmd = Object.fromEntries(guide.en.stops.map(({ id, body }) => [id, body]));
  const both = () => {
    topicAt('The basics');
    const welcome = description();
    close();
    topicAt('Findings and pathways', 2);
    const tracts = description();
    close();
    return { welcome, tracts };
  };
  expect(both()).toEqual({ welcome: cdmd.welcome, tracts: cdmd.tracts });
  history.replaceState(history.state, '', READER.replace('anatomy=cdmd', 'anatomy=mni152'));
  expect(both()).toEqual(guide.en.template);
});

test('a card taller than a short window stays inside it, scrolls its words, and Next takes focus without scrolling them', async () => {
  await page.viewport(1280, 200);
  start('en', true);
  await expect.poll(() => getComputedStyle(card()).visibility).toBe('visible');
  const box = card().getBoundingClientRect();
  expect(box.top).toBeGreaterThanOrEqual(8);
  expect(box.bottom).toBeLessThanOrEqual(innerHeight - 8);
  expect(card().hasAttribute('data-scrollable')).toBe(true);
  expect(document.activeElement).toBe(next());
  expect(card().scrollTop).toBe(0);
  // A key pressed while the last one's scroll still glides may be dropped by the browser.
  const scrolled = async (name: string) => {
    const settled = new Promise((resolve) =>
      card().addEventListener('scrollend', resolve, { once: true }),
    );
    await userEvent.keyboard(name);
    await settled;
    return card().scrollTop;
  };
  expect(await scrolled('{ArrowDown}')).toBeGreaterThan(0);
  expect(await scrolled('{ArrowUp}')).toBe(0);
  expect(document.activeElement).toBe(next());
});
