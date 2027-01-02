// A link with embed=1, as a course page frames it: the stage and its one line, nothing of the anatomy
// fetched until the reader asks, and Open in Planum carrying the view out of the frame.
import '../styles/index.css';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent, type Locator } from 'vitest/browser';
import { ASSET_BASE } from '../../build/site.ts';
import manifestFile from '../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import { AssetError } from '../lib/core/assets/published-assets.ts';
import { validateNeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import type { MapSummary } from '../lib/core/user-map/display.ts';
import type { CreateEngine, Engine } from '../lib/engine/api.ts';
import { createFakeEngine } from '../lib/engine/fake.ts';
import type { Manifest } from '../lib/types/index.ts';
import { expectAxeClean } from '../lib/ui/a11y-test-support.ts';
import { attachAnnouncer } from '../lib/ui/announcer.svelte.ts';
import App from './App.svelte';
import { APP, createApp } from './application.svelte.ts';
import type { App as AppStore } from './application.svelte.ts';
import { startApp } from './boot.ts';

// The index of published brains, as the site serves it.
vi.mock('../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({
    default: 'cdmd',
    anatomies: [{ id: 'cdmd', display_name: 'MGH CDMD “sub_013”' }],
  }),
}));

const VIEW = 'atlas=hcp-mmp&view=left&lang=en';

const manifest = manifestFile as unknown as Manifest;
const domains = validateNeuropsychDomains(
  domainsFile as unknown as NeuropsychDomains,
  new Map(manifest.regions.map((region) => [region.id, region])),
);

let target: HTMLElement;
let shell: Record<string, unknown> | null;
let store: AppStore;
let announcer: HTMLElement;
let detach: () => void;

/** The page as main.ts mounts it, opened on `hash`. */
function open(hash: string) {
  history.replaceState(null, '', `${location.pathname}#${hash}`);
  store = createApp();
  shell = mount(App, { target, context: new Map([[APP, store]]) });
  flushSync();
}

const openLink = (name = /^Open in Planum/) =>
  page.getByRole('link', { name }).element() as HTMLAnchorElement;

beforeEach(async () => {
  // A language another file saved would outrank the link's own `lang`.
  localStorage.clear();
  await page.viewport(1280, 800);
  announcer = document.body.appendChild(document.createElement('p'));
  detach = attachAnnouncer(announcer);
  target = document.body.appendChild(document.createElement('div'));
  target.id = 'app';
  shell = null;
});
afterEach(() => {
  if (shell) unmount(shell);
  store.dispose();
  detach();
  announcer.remove();
  target.remove();
  history.replaceState(null, '', location.pathname);
  vi.restoreAllMocks();
});

describe('an embedded link', () => {
  test('BOOT-35 fetches no model before the reader asks for the brain, then opens the link’s', async () => {
    history.replaceState(null, '', `${location.pathname}#${VIEW}&embed=1`);
    store = createApp();
    // Not mounted: the start alone. A host for the engine it may open.
    const host = document.body.appendChild(
      Object.assign(document.createElement('main'), { id: 'viewport' }),
    );
    const fetching = vi.spyOn(globalThis, 'fetch');
    const createEngine = vi.fn<CreateEngine>(async () => {
      throw new Error('No engine in this test.');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const started = startApp(store, createEngine);
      // The index names the subject for the frame's line, and the start waits there.
      await vi.waitFor(() => expect(store.embed?.subject?.id).toBe('cdmd'));
      expect(createEngine).not.toHaveBeenCalled();
      expect(fetching.mock.calls.filter(([url]) => String(url).includes('models/'))).toEqual([]);
      expect(store.session.state.status).toBe('loading');

      store.embed!.invite();
      await started;
      expect(createEngine).toHaveBeenCalledOnce();
      expect(createEngine.mock.calls[0]![0]).toMatchObject({
        manifestUrl: `${ASSET_BASE}models/cdmd/manifest.json`,
        atlas: 'hcp-mmp',
      });
    } finally {
      host.remove();
    }
  });

  test('BOOT-35 a page of its own starts at once', async () => {
    history.replaceState(null, '', `${location.pathname}#${VIEW}`);
    store = createApp();
    expect(store.embed).toBeNull();
    const host = document.body.appendChild(
      Object.assign(document.createElement('main'), { id: 'viewport' }),
    );
    const createEngine = vi.fn<CreateEngine>(async () => {
      throw new Error('No engine in this test.');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await startApp(store, createEngine);
      expect(createEngine).toHaveBeenCalledOnce();
    } finally {
      host.remove();
    }
  });

  test('SHELL-19 mounts the stage and one line: no masthead, panel or status bar, at any width', async () => {
    open(`${VIEW}&embed=1`);
    expect(target.hasAttribute('data-embed')).toBe(true);
    expect(target.querySelector('header, aside, #colophon')).toBeNull();
    const main = target.querySelector('main')!;
    const line = target.querySelector('footer')!;
    expect(page.getByRole('contentinfo').element()).toBe(line);
    store.embed!.subject = { id: 'cdmd', display_name: 'MGH CDMD “sub_013”' };
    flushSync();
    expect(line.textContent!.trim().replace(/\s+/g, ' ')).toMatch(
      /^MGH CDMD sub_013 ?Not clinical anatomy ?Open in Planum/,
    );
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ] as const) {
      await page.viewport(width, height);
      const frame = target.getBoundingClientRect();
      const stage = main.getBoundingClientRect();
      expect(stage.width, `${width}`).toBe(frame.width);
      expect(stage.top, `${width}`).toBe(frame.top);
      expect(line.getBoundingClientRect().top, `${width}`).toBeGreaterThanOrEqual(
        stage.bottom - 0.5,
      );
    }
    // The panels' ports answer, so a pick or a link in a frame changes nothing rather than throwing.
    expect(() => store.ports.showDetail()).not.toThrow();
    expect(store.ports.readingPlace()).toBeNull();
  });

  test('in a narrow French frame the statement stays clear of the controls beside it', async () => {
    await page.viewport(320, 480);
    open('lang=fr&embed=1');
    store.embed!.subject = { id: 'cdmd', display_name: 'MGH CDMD “sub_013”' };
    flushSync();
    const boxes = [...target.querySelectorAll('.embed-statement, .embed-line button, .embed-open')]
      .map((node) => node.getBoundingClientRect())
      .filter(({ width }) => width > 0);
    expect(boxes.length).toBeGreaterThanOrEqual(2);
    for (const [index, box] of boxes.slice(1).entries()) {
      expect(box.left).toBeGreaterThanOrEqual(boxes[index]!.right);
    }
    expect(boxes.at(-1)!.right).toBeLessThanOrEqual(320);
  });

  test('SHELL-19 a still and one control until the reader asks; then the download, focus on the stage', async () => {
    open(`${VIEW}&embed=1`);
    const poster = target.querySelector<HTMLImageElement>('.embed-poster img')!;
    expect(new URL(poster.src).pathname).toBe(`${ASSET_BASE}preview.png`);
    expect(poster.alt).not.toBe('');
    expect(target.querySelector('#stage-message')).toBeNull();
    await userEvent.tab();
    const load = page.getByRole('button', { name: /^Load the 3D brain \(about 13\sMB\)$/ });
    expect(document.activeElement).toBe(load.element());
    await expectAxeClean();
    await userEvent.click(load);
    expect(store.embed!.invited).toBe(true);
    expect(document.activeElement).toBe(target.querySelector('main'));
    // The stage says the download, and the page's announcer says it began.
    await expect.element(page.elementLocator(target).getByText('Loading anatomy…')).toBeVisible();
    expect(announcer.textContent).toBe('Loading anatomy…');
    expect(target.querySelector('.embed-poster')).toBeNull();
  });

  test.each([
    ['anatomy=mni152&', 'preview.png', 14],
    ['anatomy=mni152&neurovault=3142&', 'preview-map-mni152.webp', 17],
    ['neurovault=3142&', 'preview-map-cdmd.webp', 16],
  ])(
    'NVLT-31 %s opens on the still and the download of its own view',
    async (view, still, size) => {
      open(`${view}lang=en&embed=1`);
      const poster = target.querySelector<HTMLImageElement>('.embed-poster img')!;
      expect(new URL(poster.src).pathname).toBe(`${ASSET_BASE}${still}`);
      await poster.decode();
      expect([poster.naturalWidth, poster.naturalHeight]).toEqual([1200, 630]);
      // Said to be without the map only where the link names one.
      expect(poster.alt.includes('without the map')).toBe(view.includes('neurovault'));
      await expect
        .element(page.getByRole('button', { name: new RegExp(`\\(about ${size}\\sMB\\)$`) }))
        .toBeVisible();
    },
  );

  test('SHELL-19 in French', async () => {
    open('atlas=hcp-mmp&lang=fr&embed=1');
    await expect
      .element(page.getByRole('button', { name: /^Charger le cerveau en 3D \(environ 13\sMo\)$/ }))
      .toBeVisible();
    await expect.element(page.getByText('Pas une anatomie clinique')).toBeVisible();
    // Named with the French words that say it opens a new tab.
    expect(openLink(/^Ouvrir dans Planum \(s’ouvre dans un nouvel onglet\)$/).target).toBe(
      '_blank',
    );
  });

  test('SHELL-20 the arriving view stays in the address and in Open in Planum while its link is applied', async () => {
    const view = 'atlas=destrieux&region=destrieux:left:30&cut=coronal&lang=en';
    open(`${view}&embed=1`);
    const engine = createFakeEngine({ manifest, domains: domains as never });
    // Read where the start has put the stage over the engine and not yet begun applying the link.
    let during: { hash: string; href: string } | null = null;
    const setFramingSource = engine.camera.setFramingSource;
    engine.camera.setFramingSource = (source) => {
      during = { hash: location.hash, href: openLink().href };
      setFramingSource(source);
    };
    const started = startApp(store, async () => engine);
    store.embed!.invite();
    await started;
    expect(store.session.state.status).toBe('ready');
    expect(during).toEqual({
      hash: `#${view}&embed=1`,
      href: `${location.origin}${location.pathname}#${view}`,
    });
    // The link applied, the scene it names is on the stage.
    expect(store.world!.view.current.selectedRegion?.id).toBe('destrieux:left:30');
    expect(engine.sections.state.mode).toBe('coronal');
  });

  describe('SHELL-23 a visitor cuts the brain', () => {
    async function start(view: string) {
      open(`${view}&embed=1`);
      const engine = createFakeEngine({ manifest, domains: domains as never });
      const started = startApp(store, async () => engine);
      store.embed!.invite();
      await started;
      return engine;
    }
    async function press(button: Locator) {
      (button.element() as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
    }
    const linked = () => {
      openLink().dispatchEvent(new PointerEvent('pointerenter'));
      return new URLSearchParams(new URL(openLink().href).hash.slice(1));
    };

    test('from the keyboard, by the one tool of the frame; Open in Planum carries it; Close brings the brain back', async () => {
      const engine = await start('atlas=destrieux&lang=en');
      const tools = [...target.querySelectorAll('.stage-tool')];
      expect(tools.map((tool) => tool.textContent!.trim())).toEqual(['Section']);
      const tool = page.getByRole('button', { name: 'Section', exact: true });
      await press(tool);
      const planes = page.getByRole('toolbar', { name: 'Cutting plane' });
      await expect.element(planes).toBeVisible();
      const names = [...planes.element().querySelectorAll('button')].map((plane) =>
        (plane.getAttribute('aria-label') ?? plane.textContent)!.trim(),
      );
      expect(names).toEqual(['Whole brain', 'Sagittal', 'Coronal', 'Axial']);
      await expectAxeClean();
      await press(planes.getByRole('button', { name: 'Coronal' }));
      await expect.poll(() => engine.sections.state.mode).toBe('coronal');
      const row = page.getByRole('group', { name: 'Coronal section' });
      await expect.element(row).toBeVisible();
      expect(document.activeElement).toBe(tool.element());
      await expectAxeClean();
      expect(linked().get('cut')).toBe('coronal');
      for (const width of [320, 390, 800]) {
        await page.viewport(width, 480);
        const dock = target.querySelector('.stage-dock')!.getBoundingClientRect();
        const line = target.querySelector('.embed-line')!.getBoundingClientRect();
        expect(dock.right, `${width}`).toBeLessThanOrEqual(width);
        expect(dock.bottom, `${width}`).toBeLessThanOrEqual(line.top);
        expect(tool.element().checkVisibility(), `${width}`).toBe(true);
      }
      expect(linked().has('embed')).toBe(false);

      await press(row.getByRole('button', { name: /^Close section/ }));
      await expect.poll(() => engine.sections.state.mode).toBe('off');
      expect(document.activeElement).toBe(tool.element());
      expect(linked().has('cut')).toBe(false);
    });

    test('an oblique plane is offered only while the link has opened one', async () => {
      await start('atlas=destrieux&cut=oblique&lang=fr');
      await press(page.getByRole('button', { name: 'Coupe', exact: true }));
      const planes = page.getByRole('toolbar', { name: 'Plan de coupe' });
      await expect
        .element(planes.getByRole('button', { name: 'Oblique' }))
        .toHaveAttribute('aria-pressed', 'true');
    });
  });

  test('SHELL-19 a link’s tracts are drawn, named in the line and kept in Open in Planum', async () => {
    const view = 'tab=diffusion&tracts=cst-left&lang=en';
    open(`${view}&embed=1`);
    const engine = createFakeEngine({
      manifest,
      domains: domains as never,
      tractBundles: ['af-left', 'cst-left', 'cst-right'].map((id) => ({
        id,
        name: { en: id, fr: id },
        initial: id !== 'cst-left',
      })),
    });
    const started = startApp(store, async () => engine);
    store.embed!.invite();
    await started;
    const drawn = () =>
      engine.tracts
        .snapshot()
        .filter(({ visible }) => visible)
        .map(({ catalogId }) => catalogId);
    await expect.poll(drawn).toEqual(['cst-left']);
    // The tab's opening bundles, which the link does not name, were never loaded.
    expect(engine.tracts.snapshot().map(({ catalogId }) => catalogId)).toEqual(['cst-left']);
    await expect
      .poll(() => target.querySelector('.embed-subject')!.textContent)
      .toBe('Tracts: Corticospinal tract, left · MGH CDMD sub_013');
    openLink().focus();
    expect(new URLSearchParams(new URL(openLink().href).hash.slice(1)).get('tracts')).toBe(
      'cst-left',
    );
  });

  describe('a NeuroVault map', () => {
    const summary: MapSummary = {
      shape: [2, 2, 2],
      voxelMm: [2, 2, 2],
      range: [0, 8],
      binary: false,
      intent: 5,
      description: '',
      volumes: 1,
      secondsPerVolume: null,
      cortexCovered: 1,
    };
    /** The frame opened on `maps` of image 3155, whose record names `template`, drawn once the engine is settled. */
    async function drawn(view: string, template = 'GenericMNI', maps = ['3155']) {
      const site = globalThis.fetch;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (!url.includes('neurovault.org')) return site(input, init);
        if (!url.includes('/api/')) return new Response(new Uint8Array(4));
        return Response.json({
          name: 'Left hand',
          file: 'http://neurovault.org/media/images/457/lh.nii.gz',
          file_size: 4,
          map_type: 'Z map',
          target_template_image: template,
          not_mni: false,
        });
      });
      open(`${view}&neurovault=${maps.join()}&embed=1`);
      const engine = createFakeEngine({ manifest, domains: domains as never });
      const started = startApp(store, async () => engine);
      store.embed!.invite();
      await started;
      const region = 'destrieux:left:30';
      for (const slot of engine.userMap.maps.slice(0, maps.length)) {
        await expect.poll(() => slot.loading).toBe(true);
        slot.reach = new Map([[region, 1.2]]);
        slot.settle(summary);
      }
      await expect.poll(() => store.world!.userMap.drawnMaps.length).toBe(maps.length);
      flushSync();
    }
    const source = () => target.querySelector('.embed-sources');

    test('NVLT-30 the line links the image’s record, and says when its template is a guess', async () => {
      await drawn('atlas=destrieux&lang=en');
      const link = page.getByRole('link', { name: /^NeuroVault 3155 \(opens in a new tab\)$/ });
      expect((link.element() as HTMLAnchorElement).href).toBe(
        'https://neurovault.org/images/3155/',
      );
      expect(source()!.textContent).toMatch(/\(template not stated\)\s*$/);
      // A notice replaces the subject, and never the source.
      store.session.notify({ kind: 'info', text: 'Something to say.' });
      flushSync();
      expect(target.querySelector('.embed-notice')!.textContent).toBe('Something to say.');
      expect(source()).not.toBeNull();
      await expectAxeClean();
      store.world!.userMap.maps[0]!.setShown(false);
      flushSync();
      expect(source()).toBeNull();
    });

    test('NVLT-30 a stated template goes without saying, and the French line fits a phone', async () => {
      await drawn('atlas=destrieux&lang=fr', 'MNI152NLin2009cAsym');
      expect(source()!.textContent).not.toMatch(/gabarit/);
      store.world!.userMap.maps[0]!.setSpace('unstated');
      const [slot] = (store.world!.engine as ReturnType<typeof createFakeEngine>).userMap.maps;
      await expect.poll(() => slot!.loading).toBe(true);
      slot!.settle(summary);
      await expect.poll(() => source()?.textContent).toMatch(/\(gabarit non précisé\)\s*$/);
      for (const width of [320, 390, 600]) {
        await page.viewport(width, 480);
        const line = target.querySelector('footer')!;
        expect(line.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
        expect(source()!.checkVisibility(), `${width}`).toBe(true);
        // On a row of its own, over the statement.
        expect(source()!.getBoundingClientRect().bottom, `${width}`).toBeLessThanOrEqual(
          target.querySelector('.embed-statement')!.getBoundingClientRect().top + 0.5,
        );
      }
    });

    test('NVLT-30 an image shown twice is linked once, marked if the template of either map is a guess', async () => {
      await drawn('atlas=destrieux&lang=en', 'MNI152NLin2009cAsym', ['3155:2', '3155:4']);
      expect(target.querySelectorAll('.embed-sources a')).toHaveLength(1);
      expect(source()!.textContent).not.toMatch(/template/);
      const { userMap } = store.world!;
      const slots = (store.world!.engine as ReturnType<typeof createFakeEngine>).userMap.maps;
      const stated = userMap.maps[0]!.space!;
      const read = async (index: number, space: string) => {
        userMap.maps[index]!.setSpace(space);
        await expect.poll(() => slots[index]!.loading).toBe(true);
        slots[index]!.settle(summary);
        await expect.poll(() => userMap.drawnMaps.length).toBe(2);
        flushSync();
      };
      const marked = () => {
        expect(target.querySelectorAll('.embed-sources a')).toHaveLength(1);
        expect(source()!.textContent).toMatch(/\(template not stated\)\s*$/);
      };
      await read(0, 'unstated');
      marked();
      await read(1, 'unstated');
      await read(0, stated);
      marked();
    });

    test('NVLT-29 its title, range and what the cortex shows of it are announced', async () => {
      await drawn('atlas=destrieux&lang=en');
      await expect
        .poll(() => announcer.textContent)
        .toBe(
          'Left hand. z 2 to 6. NeuroVault’s display range, not a significance threshold. ' +
            'No value on the cerebral cortex shown reaches this range. The largest there is 1.2 in magnitude.',
        );
    });
  });

  describe('SHELL-19 a notice stands in the line, in place of what is shown', () => {
    const RETRY = 'A file could not be downloaded. Check the connection and try again.';
    const CST = { id: 'cst-left', name: { en: 'cst-left', fr: 'cst-left' }, initial: false };
    const lost = () => Promise.reject(new AssetError('asset-fetch', 'offline'));
    const said = () => target.querySelector('.embed-notice')?.textContent;

    /** The frame opened on `view`, over an engine `prepare` has broken. */
    async function start(view: string, prepare: (engine: Engine) => void = () => {}) {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      open(`${view}&embed=1`);
      const engine = createFakeEngine({
        manifest,
        domains: domains as never,
        tractBundles: [CST],
      });
      prepare(engine);
      const started = startApp(store, async () => engine);
      store.embed!.invite();
      await started;
      flushSync();
      return engine;
    }

    test('a region this anatomy no longer has; a region the reader then picks is still named', async () => {
      const engine = await start('region=learning:gone&lang=en');
      expect(target.querySelector('footer')!.textContent!.trim().replace(/\s+/g, ' ')).toMatch(
        /^Part of this link could not be used: selected region\. ?Not clinical anatomy ?Open in Planum/,
      );
      engine.model.select('destrieux:left:29');
      await expect
        .poll(() => target.querySelector('.embed-subject')!.textContent)
        .toBe('Precentral gyrus, left');
      expect(said()).toBe('Part of this link could not be used: selected region.');
    });

    test('a section that did not download, which Open in Planum then asks for again', async () => {
      const view = 'cut=coronal&pos=-20&lang=en';
      await start(view, (engine) => {
        engine.sections.setMode = lost;
      });
      expect(said()).toBe(`Not loaded: section. ${RETRY}`);
      // The address now names the scene on the stage, which has no section.
      store.world!.links.write();
      expect(location.hash).not.toContain('cut=');
      openLink().focus();
      expect(new URL(openLink().href).hash).toBe(`#${view}`);
    });

    test('a tract that did not download', async () => {
      await start('tab=diffusion&tracts=cst-left&lang=fr', (engine) => {
        engine.tracts.loadBundles = lost;
      });
      await expect
        .poll(said)
        .toBe(
          'Échec du chargement\u202f: faisceaux. Un fichier n’a pas pu être téléchargé. Vérifiez la connexion et réessayez.',
        );
      expect(announcer.textContent).toContain(said());
    });

    test('a section and a tract that did not download, until another link is given', async () => {
      await start('cut=coronal&tab=diffusion&tracts=cst-left&lang=en', (engine) => {
        engine.sections.setMode = lost;
        engine.tracts.loadBundles = lost;
      });
      await expect.poll(said).toContain(`Not loaded: tracts. ${RETRY}`);
      expect(said()).toContain(`Not loaded: section. ${RETRY}`);
      // Without a language: setting one retires every error.
      location.hash = '#cut=axial&embed=1';
      await expect.poll(said).toBe(`Not loaded: section. ${RETRY}`);
      openLink().focus();
      expect(new URL(openLink().href).hash).toBe('#cut=axial');
      openLink().blur();
      location.hash = '#view=left&embed=1';
      await expect.poll(said).toBeUndefined();
      expect(target.querySelector('.embed-subject')!.textContent).toBe('MGH CDMD sub_013');
      openLink().focus();
      expect(new URL(openLink().href).hash).toContain('view=left');
    });

    test.each([
      [390, 844],
      [600, 400],
      [1280, 800],
    ])('is read whole beside the statement and Open in Planum at %i px', async (width, height) => {
      await page.viewport(width, height);
      // It is off screen on the page; here it would push the frame down.
      announcer.hidden = true;
      await start('cut=coronal&lang=fr', (engine) => {
        engine.sections.setMode = lost;
      });
      const boxes = ['.embed-notice', '.embed-statement', '.embed-open'].map((name) => {
        const element = target.querySelector(name)!;
        expect(element.checkVisibility(), name).toBe(true);
        expect(element.scrollWidth, name).toBeLessThanOrEqual(element.clientWidth);
        return element.getBoundingClientRect();
      });
      for (const [index, box] of boxes.entries()) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
        expect(box.bottom).toBeLessThanOrEqual(height);
        for (const other of boxes.slice(index + 1)) {
          expect(other.left >= box.right || other.top >= box.bottom).toBe(true);
        }
      }
      // Lines of a readable length, and the stage keeps most of the frame.
      expect(boxes[0]!.width).toBeGreaterThan(300);
      expect(target.querySelector('main')!.getBoundingClientRect().height).toBeGreaterThan(
        height * 0.75,
      );
    });
  });

  test('SHELL-20 Open in Planum opens the view on screen without embed, in a tab of its own', async () => {
    open(`${VIEW}&embed=1`);
    const link = openLink();
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noreferrer');
    const pageUrl = new URL(location.href);
    const url = new URL(link.href);
    expect(url.origin + url.pathname).toBe(pageUrl.origin + pageUrl.pathname);
    expect(url.hash).toBe(`#${VIEW}`);
    // The view moves on as the reader turns or cuts it; the link follows before it can be followed.
    history.replaceState(null, '', `${location.pathname}#atlas=julich&cut=coronal&lang=en&embed=1`);
    link.focus();
    expect(new URL(link.href).hash).toBe('#atlas=julich&cut=coronal&lang=en');
    history.replaceState(null, '', `${location.pathname}#atlas=schaefer&lang=en&embed=1`);
    link.dispatchEvent(new PointerEvent('pointerenter'));
    expect(new URL(link.href).hash).toBe('#atlas=schaefer&lang=en');
  });
});
