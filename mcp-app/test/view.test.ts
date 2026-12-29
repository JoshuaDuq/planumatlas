/** Drives the built view in Chrome, inside the local host. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Catalogue } from '../src/regions.ts';
import { createServer } from '../src/server.ts';
import { cortexAt, definitions, models, volume, whole } from './published.ts';

const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))(
  '@playwright/test',
);
const { regions }: Catalogue = JSON.parse(
  readFileSync(new URL('../dist/regions.json', import.meta.url), 'utf8'),
);
const nameOf = (id: string) =>
  regions.find(
    ({ members }) => members.left.length === 1 && members.left[0] === id.replace('right', 'left'),
  )!.name.en;

const { scan } = JSON.parse(
  readFileSync(new URL('../dist/sections.json', import.meta.url), 'utf8'),
);

const host = spawn('node', [new URL('../host/server.ts', import.meta.url).pathname], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser: any;
before(async () => {
  // It exits where another one still holds the port.
  const [line] = await Promise.race([once(host.stdout, 'data'), once(host, 'exit')]);
  assert.match(String(line), /^http/, 'The host did not start.');
  browser = await chromium.launch(
    process.env.CI
      ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
      : { channel: 'chrome', args: ['--use-angle=metal'] },
  );
});
after(async () => {
  await browser?.close();
  host.kill();
});

/** Where an element of the view is on the page. Chromium versions differ on whether Playwright's own
 * box, and its picture of the element, count the frame's border and padding. */
async function boxIn(page: any, view: any, selector: string) {
  const [left, top] = await page.locator('iframe').evaluate((frame: HTMLIFrameElement) => {
    const { x, y } = frame.getBoundingClientRect();
    const { paddingLeft, paddingTop } = getComputedStyle(frame);
    return [
      x + frame.clientLeft + parseFloat(paddingLeft),
      y + frame.clientTop + parseFloat(paddingTop),
    ];
  });
  const box = await view.locator(selector).evaluate((element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  });
  return { ...box, x: left + box.x, y: top + box.y };
}

async function open(query: string, prepare: (page: any) => Promise<unknown> = async () => {}, ready = '#status[hidden]') {
  const page = await browser.newPage({ viewport: { width: 760, height: 900 } });
  // Keeps where the view last drew its ring, in pixels of the section.
  await page.addInitScript(() => {
    const { arc } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.arc = function (...rest) {
      Object.assign(window, { ring: [rest[0], rest[1]] });
      return arc.apply(this, rest);
    };
  });
  await prepare(page);
  await page.goto(`http://127.0.0.1:3918/host?${query}`);
  const view = page.frameLocator('iframe');
  await view.locator(ready).waitFor({ state: 'attached' });
  const boxOf = (selector: string) => boxIn(page, view, selector);
  const text = (selector: string): Promise<string> => view.locator(selector).textContent();
  return { page, view, boxOf, text };
}

test('a tap on the brain takes the MRI there and names what is published there', async () => {
  const { page, view, boxOf, text } = await open('region=temporal%20lobe');
  const { x, y, width, height } = await boxOf('#stage canvas');
  for (const [across, down] of [
    [0.3, 0.35],
    [0.45, 0.3],
    [0.6, 0.35],
    [0.4, 0.55],
    [0.7, 0.55],
  ] as const) {
    await view.locator('body').evaluate(() => Object.assign(window, { ring: null }));
    await page.mouse.click(x + width * across, y + height * down);
    const ring = await (
      await page.frames()[1].waitForFunction(() => (window as any).ring)
    ).jsonValue();
    // Axial, the person's right at the left.
    const right = scan.from[0] + scan.size[0] - 1 - Math.floor(ring[0]);
    const front = scan.from[1] + scan.size[1] - 1 - Math.floor(ring[1]);
    const up = Number(await view.locator('#section input').inputValue());
    const near = new Set<string>();
    for (const r of [-2, -1, 0, 1, 2]) {
      for (const a of [-2, -1, 0, 1, 2]) {
        const id = cortexAt([right + r, front + a, up]);
        if (id) near.add(`${nameOf(id)} · left hemisphere`);
      }
    }
    const said = await text('#tapped span');
    assert.ok(near.has(said), `${said}, not ${[...near]}`);
  }
});

test('a tap on the MRI names what is published there', async () => {
  const { page, view, boxOf } = await open('region=precentral%20gyrus');
  const at = Number(await view.locator('#section input').inputValue());
  const { x, y, width, height } = await boxOf('#section canvas');
  const { from, size } = scan;
  const scale = Math.min(width / size[0], height / size[1]);
  const named = new Set<string>();
  // Axial, the person's right at the left and the front at the top.
  for (let a = from[1] + 1; a < from[1] + size[1] - 1; a++) {
    for (let r = from[0] + 1; r < from[0] + size[0] - 1; r++) {
      const id = cortexAt([r, a, at]);
      const around = [
        [r + 1, a, at],
        [r - 1, a, at],
        [r, a + 1, at],
        [r, a - 1, at],
      ];
      if (!id || named.has(id) || around.some((point) => cortexAt(point) !== id)) continue;
      named.add(id);
      const column = from[0] + size[0] - 0.5 - r;
      const row = from[1] + size[1] - 0.5 - a;
      await page.mouse.click(
        x + (width - size[0] * scale) / 2 + column * scale,
        y + (height - size[1] * scale) / 2 + row * scale,
      );
      const said = `${nameOf(id)} · ${id.split(':')[1]} hemisphere`;
      await view.locator('#tapped span').filter({ hasText: said }).waitFor();
    }
  }
  assert.ok(named.size > 10);
});

/** Changes the answers of one tool on their way to the view. Gives the arguments of each call. */
async function answering(page: any, tool: string, change: (result: any, call: number) => void) {
  const calls: object[] = [];
  await page.route('**/mcp', async (route: any) => {
    const { method, params } = route.request().postDataJSON() ?? {};
    if (method !== 'tools/call' || params.name !== tool) return route.fallback();
    const call = calls.push(params.arguments);
    const response = await route.fetch();
    const body = (await response.text()).replace(/\{"(?:result|jsonrpc)".*\}/, (json: string) => {
      const message = JSON.parse(json);
      change(message.result, call);
      return JSON.stringify(message);
    });
    await route.fulfill({ response, body });
  });
  return calls;
}

test('the MRI arrives where the client keeps _meta from the view', async () => {
  let calls: object[] = [];
  const { text } = await open('region=amygdala', async (page) => {
    calls = await answering(page, 'show_brain_regions', (result) => {
      assert.ok(result._meta);
      delete result._meta;
    });
  });
  assert.equal(calls.length, 1);
  assert.equal(await text('#section p'), 'Coronal MRI section');
});

/** Answers of other versions, which a conversation keeps: before the format had a number, since, and
 * with a mesh this page no longer has. */
const OTHERS: Record<string, (shown: any) => void> = {
  unnumbered(shown) {
    for (const key of ['format', 'noseUp', 'inBrainstem', 'commonLimits']) delete shown[key];
    for (const region of shown.regions) delete region.limits;
  },
  later: (shown) => shown.format++,
  'without its mesh': (shown) => (shown.regions[0].members = ['learning:left:withdrawn']),
};

test('an answer of another version is asked for again, and the new one is drawn', async () => {
  for (const [version, change] of Object.entries(OTHERS)) {
    let calls: object[] = [];
    const { page, text } = await open('region=amygdala&language=fr', async (page) => {
      calls = await answering(page, 'show_brain_regions', ({ structuredContent }, call) => {
        if (call === 1) change(structuredContent);
      });
    });
    assert.deepEqual(calls, Array(2).fill({ regions: ['amygdala'], language: 'fr' }), version);
    assert.equal(await text('#section p'), 'Coupe IRM coronale', version);
    assert.match(await text('#key'), /Amygdale/, version);
    await page.close();
  }
});

test('an answer of another version that cannot be replaced says so, and offers no retry', async () => {
  const words = {
    en: 'This picture is from an earlier version of Planum. Ask again to see it.',
    fr: 'Cette image vient d’une version antérieure de Planum. Refaites la demande pour l’afficher.',
  };
  for (const [language, said] of Object.entries(words)) {
    for (const [query, most] of [
      // The client lets the view call no tool.
      ['&alone', 1],
      // The page itself is the older one: the second answer is not for it either.
      ['', 2],
    ] as const) {
      let calls: object[] = [];
      const { page, view, text } = await open(
        `region=thalamus&language=${language}${query}`,
        async (page) => {
          calls = await answering(page, 'show_brain_regions', ({ structuredContent }) =>
            OTHERS.unnumbered!(structuredContent),
          );
        },
        '.message #status',
      );
      assert.equal(await text('#status'), said);
      assert.equal(await view.locator('#retry').isHidden(), true);
      assert.equal(await view.locator('#about').isHidden(), true);
      assert.equal(calls.length, most);
      await page.close();
    }
  }
});

/** Makes the server's next answers of another version, then those of `later`. */
const renewing = async (page: any, later: (route: any) => Promise<void>) => {
  const calls = await answering(page, 'show_brain_regions', ({ structuredContent }, call) => {
    if (call === 1) OTHERS.unnumbered!(structuredContent);
  });
  await page.route('**/mcp', async (route: any) => {
    const { method } = route.request().postDataJSON() ?? {};
    await (method === 'tools/call' && calls.length ? later(route) : route.fallback());
  });
};
/** The server's own answer to a request, where it can read no file. */
async function unread(regions: string[]) {
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const server = createServer(() => Promise.reject(new Error('planes/axial/0.json: 404')));
  await Promise.all([server.connect(theirs), client.connect(ours)]);
  return client.callTool({ name: 'show_brain_regions', arguments: { regions } });
}
const answer = (route: any, result: object) =>
  route.fulfill({ json: { jsonrpc: '2.0', id: route.request().postDataJSON().id, result } });

test('a second request that fails can be made again', async () => {
  const result = await unread(['thalamus']);
  const failures: Record<string, (route: any) => Promise<void>> = {
    'no connection': (route) => route.abort(),
    'a file the server cannot read': (route) => answer(route, result),
  };
  for (const [failure, fail] of Object.entries(failures)) {
    let failing = true;
    const { page, view, text } = await open(
      'region=thalamus',
      (page) => renewing(page, (route) => (failing ? fail(route) : route.fallback())),
      '.message #status',
    );
    assert.equal(await text('#status'), 'The 3D view could not be drawn.', failure);
    failing = false;
    await view.locator('#retry').click();
    await view.locator('#section canvas[aria-label*=Thalamus]').waitFor();
    assert.equal(await view.locator('#status').isHidden(), true);
    await page.close();
  }
});

test('a second request that is refused gives the reason, and offers no retry', async () => {
  const result = await unread(['pineal recess']);
  const { view, text } = await open(
    'region=thalamus',
    (page) => renewing(page, (route) => answer(route, result)),
    '.message #status',
  );
  assert.equal(await text('#status'), 'This view has no region named “pineal recess”.');
  assert.equal(await view.locator('#retry').isHidden(), true);
});

test('a section of another version leaves the picture in place, and offers no retry', async () => {
  const { view, text } = await open('region=thalamus', (page) =>
    answering(page, 'read_mri_section', ({ structuredContent }) => structuredContent.format++),
  );
  const slider = view.locator('#section input');
  const start = await slider.inputValue();
  await slide(view, 11);
  await view.locator('#section p').filter({ hasText: 'from an earlier version' }).waitFor();
  assert.equal(await view.locator('#section button').isHidden(), true);
  assert.notEqual(start, '11');
  assert.equal(await slider.inputValue(), start);
  assert.equal(await view.locator('#status').isHidden(), true);
  assert.equal(await view.locator('#stage canvas').isVisible(), true);
  assert.match(await text('#key'), /Thalamus/);
  assert.equal(await view.locator('#about').isVisible(), true);
});

test('the view speaks French, letters included', async () => {
  const { text } = await open('region=thalamus&region=insula&language=fr');
  assert.match(await text('#key'), /Thalamus[^]*Insula/);
  assert.equal(await text('#section p'), 'Coupe IRM axiale');
  assert.equal(await text('#section .edges [data-edge=left]'), 'D');
  assert.equal(await text('#open'), 'Ouvrir dans Planum');
  // Seen from the front and the side: by the side first, then by the front.
  assert.equal(await text('#stage .edges [data-edge=left]'), 'AD');
});

/** Answers the reads of one MRI section as `answer` says. */
const onSection = (page: any, answer: (route: any, at: number) => Promise<void>) =>
  page.route('**/mcp', async (route: any) => {
    const { method, params } = route.request().postDataJSON() ?? {};
    if (method !== 'tools/call' || params.name !== 'read_mri_section') return route.continue();
    await answer(route, params.arguments.at);
  });
const slide = (view: any, at: number) =>
  view.locator('#section input').evaluate((slider: HTMLInputElement, value: number) => {
    slider.value = String(value);
    slider.dispatchEvent(new Event('input'));
  }, at);

test('the brainstem and the cerebellum are named on the MRI too, and the right side as right', async () => {
  const volumes = JSON.parse(readFileSync(new URL('volumes.json', models), 'utf8'));
  const { read } = volume(volumes.segmentation);
  const { page, view, boxOf } = await open('region=hippocampus');
  const { from, size } = scan;
  const { x, y, width, height } = await boxOf('#section canvas');
  const scale = Math.min(width / size[0], height / size[1]);
  // Low enough for the cerebellum, high enough for the hippocampus.
  const at = 2;
  await slide(view, at);
  await view.locator(`#section[data-at="${at}"]`).waitFor();
  const tap = (right: number, front: number) =>
    page.mouse.click(
      x + (width - size[0] * scale) / 2 + (from[0] + size[0] - 0.5 - right) * scale,
      y + (height - size[1] * scale) / 2 + (from[1] + size[1] - 0.5 - front) * scale,
    );
  /** A point whose surroundings all have the label, by FreeSurfer's own segmentation. */
  const within = (label: number) => {
    for (let a = from[1] + 4; a < from[1] + size[1] - 4; a++) {
      for (let r = from[0] + 4; r < from[0] + size[0] - 4; r++) {
        const around = [-2, 0, 2].flatMap((i) => [-2, 0, 2].map((j) => [r + i, a + j, at]));
        if (around.every((point) => read(point) === label)) return [r, a] as const;
      }
    }
    throw new Error(`No ${label} at ${at} mm.`);
  };
  for (const [label, said] of [
    [16, /^(Midbrain|Pons|Substantia nigra|Red nucleus) · /],
    [8, /^(Lobule|Crus).* · left/],
    [47, /^(Lobule|Crus).* · right/],
    [53, /^Hippocampal formation · right/],
  ] as const) {
    await tap(...within(label));
    await view.locator('#tapped span').filter({ hasText: said }).waitFor();
  }
});

test('a section that fails leaves the slider with the picture, and can be asked for again', async () => {
  let failing = true;
  const { view, text } = await open('region=hippocampus', (page) =>
    onSection(page, async (route, at) => {
      if (failing && at !== 14) return route.abort();
      await route.continue();
    }),
  );
  const slider = view.locator('#section input');
  const start = await slider.inputValue();
  // The one that fails is not the last one asked for.
  await view.locator('#section input').evaluate((each: HTMLInputElement) => {
    for (const value of ['11', '14']) {
      each.value = value;
      each.dispatchEvent(new Event('input'));
    }
  });
  await view.locator('#section input[aria-valuetext^="z = 14 mm"]').waitFor();
  await view.locator('#section[data-at="14"]').waitFor();
  assert.equal(await text('#section p'), 'Axial MRI section');

  await slide(view, 12);
  await view.locator('#section button').waitFor();
  assert.equal(await text('#section p'), 'That section did not load. The previous one is shown.');
  assert.equal(await slider.inputValue(), '14');
  failing = false;
  await view.locator('#section button').click();
  await view.locator('#section button').waitFor({ state: 'hidden' });
  assert.equal(await slider.inputValue(), '12');
  assert.equal(await slider.getAttribute('aria-valuetext'), 'z = 12 mm, surface RAS');
  assert.notEqual(start, '14');
});
test('a slow answer does not draw over the next one', async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = () => {};
  const waiting = new Promise<void>((resolve) => (asked = resolve));
  const { page, view, text } = await open('region=hippocampus', (page) =>
    onSection(page, async (route, at) => {
      if (at !== 14) return route.continue();
      asked();
      await held;
      await route.continue();
    }),
  );
  await slide(view, 14);
  await waiting;
  await page.evaluate(() => (window as any).ask({ regions: ['precuneus'] }));
  await view.locator('#section canvas[aria-label*=Precuneus]').waitFor();
  // Every section drawn from here on, by its label.
  await view.locator('#section canvas').evaluate((canvas: Element) => {
    const labels: string[] = [];
    new MutationObserver(() => labels.push(canvas.ariaLabel!)).observe(canvas, {
      attributeFilter: ['aria-label'],
    });
    Object.assign(window, { labels });
  });
  const late = page.waitForResponse((response: any) =>
    response.request().postData()?.includes('"at":14'),
  );
  release();
  await (await late).finished();
  const next = Number(await view.locator('#section input').inputValue()) - 2;
  await slide(view, next);
  await view.locator(`#section[data-at="${next}"]`).waitFor();
  const labels: string[] = await view.locator('body').evaluate(() => (window as any).labels);
  assert.ok(labels.length && labels.every((label) => label.startsWith('Sagittal')), `${labels}`);
  assert.match(await text('#section p'), /^Sagittal MRI section/);
  assert.match(
    await view.locator('#section canvas').getAttribute('aria-label'),
    /^Sagittal MRI section: Precuneus/,
  );
});

test('the arrow keys turn the brain from below as from anywhere, and Enter names a part', async () => {
  const { page, view, text } = await open('region=orbitofrontal%20cortex');
  const edge = (side: string) => text(`#stage .edges [data-edge=${side}]`);
  // From below, the front at the bottom: the person's left is at the left.
  assert.deepEqual([await edge('top'), await edge('left')], ['P', 'L']);
  await view.locator('#stage canvas').focus();
  const press = async (key: string, times: number) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  // A key turns by a twenty-fourth of half a turn.
  await press('ArrowRight', 12);
  assert.match(await edge('top'), /[LR]/);
  await press('ArrowLeft', 12);
  await press('ArrowUp', 12);
  assert.deepEqual([await edge('top'), await edge('left')], ['S', 'L']);
  await press('Enter', 1);
  await view.locator('#tapped span').filter({ hasText: ' · ' }).waitFor();
});

test('a 3D view that cannot start says so, legibly, and can be tried again', async () => {
  const { view, text } = await open(
    'region=thalamus',
    (page) =>
      page.addInitScript(() => {
        const { getContext } = HTMLCanvasElement.prototype;
        (HTMLCanvasElement.prototype as any).getContext = function (kind: string, ...rest: any[]) {
          if (kind.startsWith('webgl') && !(window as any).works) return null;
          return (getContext as any).call(this, kind, ...rest);
        };
      }),
    '#retry:not([hidden])',
  );
  assert.equal(await text('#status'), 'The 3D view could not be drawn.');
  const [ink, page] = await view
    .locator('#status')
    .evaluate((each: Element) => [
      getComputedStyle(each).color,
      getComputedStyle(each).backgroundColor,
    ]);
  assert.equal(page, 'rgba(0, 0, 0, 0)');
  assert.equal(ink, 'rgb(35, 42, 48)');
  await view.locator('body').evaluate(() => Object.assign(window, { works: true }));
  await view.locator('#retry').click();
  await view.locator('#section canvas[aria-label*=Thalamus]').waitFor();
  assert.equal(await view.locator('#status').isHidden(), true);
});

test('a name the atlas lacks clears the picture before it', async () => {
  const { page, view, text } = await open('region=thalamus');
  await page.evaluate(() => (window as any).ask({ regions: ['prefrontal cortex'] }));
  await view.locator('.message').waitFor();
  assert.equal(await text('#status'), 'This view has no region named “prefrontal cortex”.');
  assert.equal(await view.locator('#about').isHidden(), true);
  assert.equal(await view.locator('#stage').isHidden(), true);
  assert.equal(await view.locator('#section').isHidden(), true);
  // The protocol's own words are for the model.
  const five = ['putamen', 'thalamus', 'caudate', 'insula', 'cuneus'];
  await page.evaluate((regions: string[]) => (window as any).ask({ regions }), five);
  await view.locator('#status').filter({ hasText: 'could not be drawn' }).waitFor();
  assert.doesNotMatch(await text('#status'), /MCP|validation/);
});

test('a refusal in full screen is legible and leaves the way out', async () => {
  const { page, view } = await open('region=thalamus');
  await view.locator('#size').click();
  await view.locator('body.full').waitFor();
  await page.evaluate(() => (window as any).ask({ regions: ['prefrontal cortex'] }));
  await view.locator('.message').waitFor();
  const behind = await view
    .locator('#views')
    .evaluate((each: Element) => [
      getComputedStyle(each).backgroundColor,
      getComputedStyle(each.querySelector('#status')!).color,
    ]);
  assert.equal(await view.locator('#section').isHidden(), true);
  assert.deepEqual(behind, ['rgba(0, 0, 0, 0)', 'rgb(35, 42, 48)']);
  await view.locator('#size').click();
  await view.locator('body:not(.full)').waitFor();
});

test('what two structures share, their notes and a link that does not open are written out', async () => {
  const { view, text } = await open('region=striatum&region=lentiform%20nucleus&refuse');
  assert.equal(
    await text('#shared'),
    'Common to Striatum and Lentiform nucleus, in the colour of Lentiform nucleus: Putamen.',
  );
  assert.match(await text('#notes'), /Striatum\. Drawn as: Caudate nucleus/);
  await view.locator('#open').click();
  await view.locator('#unopened').filter({ hasText: 'https://planumatlas.com/' }).waitFor();
});

test('a limit that holds for two tracts is written once, in view', async () => {
  const { view, text } = await open('region=arcuate&region=uncinate');
  assert.equal((await text('#about')).split('not axons').length, 2);
  assert.match(await text('#limits'), /Streamlines are not axons/);
  assert.equal(await view.locator('#limits').isVisible(), true);
  // What they share is folded after what each has of its own.
  assert.equal(await view.locator('#notes p').count(), 3);
  assert.match(await view.locator('#notes p').last().textContent(), /^On the MRI, each dot/);
});

test('beside others, a structure keeps its own limit in view under its name', async () => {
  const { page, view, text } = await open(
    'region=caudate&region=putamen&region=ventral%20pallidum',
  );
  const rows = view.locator('#key li');
  assert.deepEqual(
    await rows.locator('p').evaluateAll((all: Element[]) => all.map((p) => !!p.textContent)),
    [false, false, true],
  );
  assert.match(await rows.nth(2).textContent(), /Ventral pallidum.*much smaller/s);
  assert.equal(await rows.nth(2).locator('p').isVisible(), true);
  assert.doesNotMatch(await text('#notes'), /much smaller/);
  assert.match(await text('#notes'), /head, body and tail/);
  // A limit does not stay for the next answer.
  await page.evaluate(() => (window as any).ask({ regions: ['caudate', 'putamen'] }));
  await view.locator('#section canvas[aria-label*=Putamen]').waitFor();
  await view.locator('#key li').nth(2).waitFor({ state: 'detached' });
  assert.equal(await view.locator('#key p:not(:empty)').count(), 0);
});

/** The pixels of the 3D view, or of the section, as red, green, blue and alpha bytes. */
async function pixelsOf(page: any, view: any, of = '#stage canvas'): Promise<number[][]> {
  const { x, y, width, height } = await boxIn(page, view, of);
  const clip = { x: Math.floor(x), y: Math.floor(y), width: Math.ceil(width), height: Math.ceil(height) };
  const png: Buffer = await page.screenshot({ clip });
  const bytes: number[] = await page.evaluate(async (base64: string) => {
    const image = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob(),
    );
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    canvas.drawImage(image, 0, 0);
    return [...canvas.getImageData(0, 0, image.width, image.height).data];
  }, png.toString('base64'));
  return Array.from({ length: bytes.length / 4 }, (_, pixel) =>
    bytes.slice(pixel * 4, pixel * 4 + 3),
  );
}

test('cortex that hides from the side is in plain view', async () => {
  for (const [name, least] of [
    ['parahippocampal gyrus', 400],
    ['pericalcarine cortex', 400],
    ['frontal pole', 400],
    ['temporal pole', 400],
  ] as const) {
    const { page, view } = await open(`region=${encodeURIComponent(name)}`);
    const blue = (await pixelsOf(page, view)).filter(([r, , b]) => b! > 60 && b! > r! * 1.4).length;
    assert.ok(blue > least, `${name}: ${blue} pixels`);
    await page.close();
  }
});

test('no structure hides behind the others when the view opens', async () => {
  const { page, view } = await open(
    'region=caudate&region=putamen&region=globus%20pallidus&region=subthalamic%20nucleus',
  );
  const pixels = await pixelsOf(page, view);
  const green = pixels.filter(([r, g, b]) => g! > 50 && g! > r! * 1.4 && g! > b! * 1.4);
  const violet = pixels.filter(([r, g, b]) => b! > 100 && b! > g! * 1.3 && b! > r! * 1.2);
  assert.ok(green.length > 100, `${green.length} pixels of the globus pallidus`);
  assert.ok(violet.length > 100, `${violet.length} pixels of the subthalamic nucleus`);
});

test('what lies inside another structure is seen, in its own colour', async () => {
  // Of the key: raspberry beside blue, then blue beside raspberry and green.
  for (const [query, [r, g, b]] of [
    ['region=midbrain&region=red%20nucleus', [213, 81, 129]],
    ['region=brainstem&region=locus%20coeruleus', [213, 81, 129]],
    [
      'region=central%20sulcus&region=precentral%20gyrus&region=postcentral%20gyrus',
      [57, 135, 229],
    ],
  ] as const) {
    const { page, view } = await open(query);
    // Light and shade scale a colour, and leave its proportions.
    const like = ([red, green, blue]: number[]) => {
      const share = Math.hypot(red!, green!, blue!) / Math.hypot(r, g, b);
      return (
        share > 0.5 && Math.hypot(red! / share - r, green! / share - g, blue! / share - b) < 50
      );
    };
    for (const picture of ['#stage canvas', '#section canvas']) {
      const seen = (await pixelsOf(page, view, picture)).filter(like).length;
      assert.ok(seen > 60, `${query}, ${picture}: ${seen} pixels`);
    }
    await page.close();
  }
});

test('a tap finds what lies inside, not the structure around it', async () => {
  const { page, view, boxOf, text } = await open('region=midbrain&region=red%20nucleus');
  const pixels = await pixelsOf(page, view);
  const { x, y, width } = await boxOf('#stage canvas');
  const wide = Math.ceil(width);
  const red = pixels.flatMap(([r, g, b], pixel) =>
    r! > 150 && r! > g! * 1.8 && r! > b! * 1.2 ? [[pixel % wide, Math.floor(pixel / wide)]] : [],
  );
  const [across, down] = red[red.length >> 1]!;
  await page.mouse.click(x + across!, y + down!);
  await view.locator('#tapped i:not([hidden])').waitFor({ state: 'attached' });
  assert.match(await text('#tapped span'), /^Red nucleus/);
});

test('a tapped part is defined, with its papers, until the next tap', async () => {
  const { page, view, boxOf, text } = await open('region=precentral%20gyrus&language=fr');
  assert.equal(await view.locator('#definition').isHidden(), true);
  // Of the whole picture, only the asked gyrus is blue.
  const pixels = await pixelsOf(page, view);
  const { x, y, width } = await boxOf('#stage canvas');
  const wide = Math.ceil(width);
  const blue = pixels.flatMap(([r, , b], pixel) =>
    b! > 150 && b! > r! * 2 ? [[pixel % wide, Math.floor(pixel / wide)]] : [],
  );
  const [across, down] = blue[blue.length >> 1]!;
  await page.mouse.click(x + across!, y + down!);
  await view.locator('#definition').waitFor();
  const gyrus = whole(definitions.find(({ id }: any) => id === 'desikan:24'));
  const { papers } = gyrus;
  assert.equal(await text('#definition span'), gyrus.text.fr);
  assert.deepEqual(
    await view.locator('#definition a').allTextContents(),
    papers.map(({ short }: any) => short),
  );
  // Asked of the client, which opens pages for the view.
  await view.locator('#definition a').last().click();
  await page
    .locator('#log')
    .filter({ hasText: `open link: https://doi.org/${papers.at(-1).doi}` })
    .waitFor();

  // In full screen the text scrolls, and the pictures stay large.
  await page.setViewportSize({ width: 390, height: 760 });
  await view.locator('#size').click();
  await view.locator('body.full').waitFor();
  const { height } = await boxOf('#stage canvas');
  assert.ok(height > 760 * 0.28, `${height}`);
  await view.locator('#size').click();
  await page.setViewportSize({ width: 760, height: 900 });
  await view.locator('body:not(.full)').waitFor();

  // Beside the brain.
  await page.mouse.click(x + 2, y + 2);
  await view.locator('#definition').waitFor({ state: 'hidden' });
});

test('the inner face of a hemisphere is not seen through the other one', async () => {
  const { page, view, boxOf } = await open('region=calcarine%20sulcus');
  const pixels = await pixelsOf(page, view);
  const { width, height } = await boxOf('#stage canvas');
  // Where the corpus callosum was cut the face is flat. The other hemisphere has folds there, whose
  // edges are light.
  const wide = Math.ceil(width);
  const middle = pixels.filter((_, pixel) => {
    const [across, down] = [(pixel % wide) / wide, Math.floor(pixel / wide) / height];
    return Math.abs(across - 0.55) < 0.08 && Math.abs(down - 0.45) < 0.05;
  });
  const light = middle.filter((pixel) => Math.min(...pixel) > 70).length;
  assert.ok(light < 10, `${light} of ${middle.length}`);
});

test('a see-through cortex is grey, its folds pass in front, and the section’s line is teal', async () => {
  const { page, view } = await open('region=thalamus');
  const before = await pixelsOf(page, view);
  const spread = (pixel: number[]) => Math.max(...pixel) - Math.min(...pixel);
  const warm = before.filter(([r, , b]) => r! > b! + 8);
  assert.equal(warm.length, 0, 'The cortex tints what lies inside.');
  // Dark where it faces the reader, light where a fold turns away.
  const cortex = before.filter((pixel) => pixel[0]! > 12 && spread(pixel) < 6).map(([r]) => r!);
  const dark = cortex.filter((value) => value < 50).length / cortex.length;
  const light = cortex.filter((value) => value > 80 && value < 160).length / cortex.length;
  assert.ok(dark > 0.4 && light > 0.03, `${dark} dark, ${light} light`);

  const teal = (pixels: number[][]) =>
    pixels.flatMap(([r, g, b], at) => (g! > 150 && g! - r! > 50 && g! >= b! ? [at] : []));
  const line = teal(before);
  assert.ok(line.length > 50, `${line.length} teal pixels`);
  const at = await view.locator('#section').getAttribute('data-at');
  await view.locator('#section input').press('PageUp');
  await view.locator(`#section:not([data-at="${at}"])`).waitFor();
  const moved = new Set(teal(await pixelsOf(page, view)));
  assert.ok(moved.size > 50);
  assert.ok(line.filter((pixel) => moved.has(pixel)).length < line.length / 2);
});

test('streamlines are named by a tap, on the brain and on the MRI', async () => {
  const name = 'Arcuate fasciculus · left hemisphere';
  const { page, view, boxOf, text } = await open('region=arcuate%20fasciculus');
  const brain = await boxOf('#stage canvas');
  await page.mouse.click(brain.x + brain.width * 0.5, brain.y + brain.height * 0.33);
  await view.locator('#tapped span').filter({ hasText: name }).waitFor();
  assert.match(await text('#key p'), /red left–right, green front–back, blue up–down/);

  // The section has moved to the tap and drawn its ring there, on a streamline.
  const box = await boxOf('#section canvas');
  const frame = page.frames()[1];
  await frame.waitForFunction(() => (window as any).ring);
  const spot = await frame.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#section canvas')!;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    // Of what is as good as pure colour, the pixel with the most of it around.
    const vivid = (i: number) =>
      Math.max(...data.slice(i, i + 3)) - Math.min(...data.slice(i, i + 3)) > 120;
    let [best, most] = [0, 0];
    for (let y = 3; y < canvas.height - 3; y++) {
      for (let x = 3; x < canvas.width - 3; x++) {
        const at = x + y * canvas.width;
        if (!vivid(at * 4)) continue;
        let count = 0;
        for (const dy of [-2, 0, 2])
          for (const dx of [-2, 0, 2]) count += Number(vivid((at + dx + dy * canvas.width) * 4));
        if (count > most) [best, most] = [at, count];
      }
    }
    return {
      x: (best % canvas.width) / canvas.width,
      y: Math.floor(best / canvas.width) / canvas.height,
      most,
    };
  });
  assert.ok(spot.most > 4, 'no streamline is drawn on the section');
  // Off the brain first, so that the name read next is the second tap's.
  await page.mouse.click(brain.x + 4, brain.y + 4);
  await view.locator('#tapped span').filter({ hasNotText: name }).waitFor();
  await page.mouse.click(box.x + spot.x * box.width, box.y + spot.y * box.height);
  await view.locator('#tapped span').filter({ hasText: name }).waitFor();
});

test('a gyrus is hidden by the folds in front of it', async () => {
  for (const name of ['precentral gyrus', 'caudal middle frontal gyrus']) {
    const { page, view, boxOf, text } = await open(`region=${encodeURIComponent(name)}`);
    const pixels = await pixelsOf(page, view);
    const { x, y, width } = await boxOf('#stage canvas');
    const wide = Math.ceil(width);
    const blue = pixels.flatMap(([r, , b], pixel) =>
      b! > 90 && b! > r! * 2 ? [[pixel % wide, Math.floor(pixel / wide)]] : [],
    );
    // A tap names the nearest surface. At the edges, a pixel and its tap can part.
    let own = 0;
    for (let each = 0; each < 20; each++) {
      const [across, down] = blue[Math.floor(((each + 0.5) * blue.length) / 20)]!;
      await view.locator('#tapped span').evaluate((said: Element) => (said.textContent = ''));
      await page.mouse.click(x + across!, y + down!);
      await view.locator('#tapped span:not(:empty)').waitFor();
      own += Number((await text('#tapped span')).toLowerCase().startsWith(name));
    }
    assert.ok(own >= 18, `${name}: ${own} of 20 blue points`);
    await page.close();
  }
});

test('a section seen face on has no line on the brain, and none in its caption', async () => {
  const teal = (pixels: number[][]) =>
    pixels.filter(([r, g, b]) => g! > 150 && g! - r! > 50 && g! >= b!).length;
  const { page, view } = await open('region=precuneus');
  const line = view.locator('#section p i');
  assert.equal(teal(await pixelsOf(page, view)), 0);
  assert.equal(await line.isVisible(), false);
  await view.locator('#stage canvas').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  assert.ok(teal(await pixelsOf(page, view)) > 50);
  assert.equal(await line.isVisible(), true);
});

test('a picture appears after a name that was refused', async () => {
  const { page, view } = await open('region=thalamus');
  await page.evaluate(() => (window as any).ask({ regions: ['prefrontal cortex'] }));
  await view.locator('.message').waitFor();
  await page.evaluate(() => (window as any).ask({ regions: ['putamen'] }));
  await view.locator('#section canvas[aria-label*=Putamen]').waitFor();
  assert.equal(await view.locator('#status').isHidden(), true);
});

test('the reader stays as near as they came when the view changes size', async () => {
  const { page, view, boxOf } = await open('region=thalamus');
  const share = async () => {
    const pixels = await pixelsOf(page, view);
    return pixels.filter(([r, , b]) => b! > 90 && b! > r! * 2).length / pixels.length;
  };
  await view.locator('#size').click();
  await view.locator('body.full').waitFor();
  const whole = await share();
  const { x, y, width, height } = await boxOf('#stage canvas');
  await page.mouse.move(x + width / 2, y + height / 2);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -200);
  await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => done(true))));
  const near = await share();
  assert.ok(near > whole * 1.5, `${near}, ${whole}`);
  await page.setViewportSize({ width: 760, height: 820 });
  await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => done(true))));
  assert.ok((await share()) > whole * 1.5);
});

test('the notes of one structure are folded, and its limits stay in view', async () => {
  const { view, text } = await open('region=substantia%20nigra');
  assert.match(await text('#key p'), /too ventral/);
  assert.equal(await text('#notes summary'), 'About this structure');
  assert.equal(await view.locator('#notes div').isVisible(), false);
  assert.match(await text('#notes div'), /as one structure/);
  const alone = await open('region=ventral%20pallidum');
  assert.equal(await alone.view.locator('#notes').isHidden(), true);
});

test('the brainstem shows around a nucleus that lies in it', async () => {
  const { page, view, boxOf } = await open('region=locus%20coeruleus');
  const nucleus = await pixelsOf(page, view);
  const wide = Math.ceil((await boxOf('#stage canvas')).width);
  const blue = nucleus.flatMap(([r, , b], at) => (b! > 90 && b! > r! * 2 ? [at] : []));
  const middle = blue[blue.length >> 1]!;
  // In front of the nucleus, where the pons is.
  const light = (pixels: number[][]) =>
    pixels
      .flatMap(([r], at) => {
        const across = (at % wide) - (middle % wide);
        const down = Math.floor(at / wide) - Math.floor(middle / wide);
        return across > -30 && across < -10 && Math.abs(down) < 8 ? [r!] : [];
      })
      .toSorted((a, b) => a - b);
  const around = light(nucleus);
  // From the same standpoint, without the brainstem.
  await page.evaluate(() => (window as any).ask({ regions: ['putamen'] }));
  await view.locator('#section canvas[aria-label*=Putamen]').waitFor();
  await view.locator('#status[hidden]').waitFor({ state: 'attached' });
  const without = light(await pixelsOf(page, view));
  const [one, other] = [around[around.length >> 1]!, without[without.length >> 1]!];
  assert.ok(one > other + 15, `${one}, ${other}`);
});

test('the slider says which way it moves, and the MRI is large on a phone', async () => {
  const { page, view, boxOf } = await open('region=thalamus&language=fr');
  assert.deepEqual(await view.locator('#ends span').allTextContents(), ['I', 'S']);
  await page.evaluate(() => (window as any).ask({ regions: ['cuneus'], language: 'fr' }));
  await view.locator('#section canvas[aria-label*=Cunéus]').waitFor();
  assert.deepEqual(await view.locator('#ends span').allTextContents(), ['G', 'D']);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.frames()[1].waitForFunction(() => innerWidth < 520);
  const { width, height } = await boxOf('#section canvas');
  assert.ok(Math.abs(height / (width + 0) - 0.76) < 0.03, `${width} by ${height}`);
});

test('cortex on the far side of the brain is drawn, seen from its inner face', async () => {
  const { page, view } = await open(
    'region=precentral%20gyrus&region=cingulate%20cortex&hemisphere=left',
  );
  const pink = (await pixelsOf(page, view)).filter(
    ([r, g, b]) => r! > 60 && r! > g! * 1.6 && r! > b! * 1.2,
  ).length;
  assert.ok(pink > 3500, `${pink} pixels`);
});

test('an outline on the MRI does not widen a thin structure', async () => {
  const { view } = await open('region=claustrum', (page) =>
    page.addInitScript(() => {
      const { fill } = CanvasRenderingContext2D.prototype;
      (CanvasRenderingContext2D.prototype as any).fill = function (...rest: any[]) {
        if (rest[0] instanceof Path2D)
          Object.assign(window, { label: [rest[0], this.getTransform()] });
        return (fill as any).apply(this, rest);
      };
    }),
  );
  const [inside, outside] = await view
    .locator('#section canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext('2d')!;
      const [path, place] = (window as any).label;
      const { data, width } = context.getImageData(0, 0, canvas.width, canvas.height);
      context.setTransform(place);
      const counts = [0, 0];
      for (let at = 0; at < data.length / 4; at++) {
        if (data[at * 4 + 2]! - data[at * 4]! < 60) continue;
        const within = context.isPointInPath(
          path,
          (at % width) + 0.5,
          Math.floor(at / width) + 0.5,
        );
        counts[within ? 0 : 1]!++;
      }
      return counts;
    });
  assert.ok(inside > 50 && outside < inside * 0.3, `${inside} inside, ${outside} outside`);
});

test('at both ends of the slider the section still crosses the structure', async () => {
  const { view, text } = await open('region=putamen');
  const slider = view.locator('#section input');
  for (const end of ['min', 'max']) {
    const at = Number(await slider.getAttribute(end));
    await slide(view, at);
    await view.locator(`#section[data-at="${at}"]`).waitFor();
    assert.doesNotMatch(await text('#section p'), /Does not cross/, `${at}`);
  }
});

test('a long caption makes the MRI smaller and does not cover it', async () => {
  const names = ['hippocampus', 'substantia nigra', 'red nucleus', 'optic chiasm'];
  const { page, view, boxOf } = await open(
    `${names.map((name) => `region=${encodeURIComponent(name)}`).join('&')}&language=fr`,
  );
  await page.setViewportSize({ width: 390, height: 900 });
  await page.frames()[1].waitForFunction(() => innerWidth < 520);
  const at = Number(await view.locator('#section input').getAttribute('max'));
  await slide(view, at);
  await view.locator(`#section[data-at="${at}"]`).waitFor();
  const [picture, caption] = [await boxOf('#section canvas'), await boxOf('#section p')];
  assert.ok(caption.height > 36, `${caption.height}`);
  assert.ok(picture.y + picture.height <= caption.y + 1);
  assert.ok(caption.y + caption.height <= (await boxOf('#section input')).y + 1);
});

test('the answer to a tap comes first under the pictures', async () => {
  const { page, view, boxOf } = await open('region=substantia%20nigra');
  const above = async () => (await boxOf('#tapped')).y < (await boxOf('#key')).y;
  assert.equal(await above(), false);
  const { x, y, width, height } = await boxOf('#stage canvas');
  await page.mouse.click(x + width / 2, y + height / 2);
  await view.locator('#tapped strong').waitFor();
  assert.equal(await above(), true);
  // It does not stay for the next answer.
  await page.evaluate(() => (window as any).ask({ regions: ['putamen'] }));
  await view.locator('#section canvas[aria-label*=Putamen]').waitFor();
  assert.equal(await above(), false);
});
