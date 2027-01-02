// The app as the scan's follower, over the fake engine: a later build of the open scan opens the app
// again on it once the reader is out of any dialog, and the app that opens says what it added.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import manifestFile from '../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import { validateNeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import {
  serveLocalAnatomy,
  stageLocalFiles,
  stagedFiles,
} from '../lib/core/assets/local-anatomy.ts';
import { en as scanCopy } from '../lib/core/i18n/areas/scan.ts';
import { decodeState } from '../lib/core/state/url-state.ts';
import { createFakeEngine } from '../lib/engine/fake.ts';
import type { FakeEngine } from '../lib/engine/fake.ts';
import type { Manifest } from '../lib/types/index.ts';
import type { Placed, ScanFollower } from '../lib/state/user-scan.svelte.ts';
import { attachAnnouncer } from '../lib/ui/announcer.svelte.ts';
import { createApp } from './application.svelte.ts';
import type { App } from './application.svelte.ts';
import { startApp } from './boot.ts';

const scan = vi.hoisted(() => ({
  followers: [] as ScanFollower[],
  adopted: null as 'atlases' | 'lobules' | null,
  placed: null as Placed | null,
  indexed: () => {},
  followed: () => {},
}));

// The index of published brains is a file of the site, which the test page does not serve.
vi.mock('../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => {
    scan.indexed();
    return { default: 'cdmd', anatomies: [{ id: 'cdmd' }] };
  },
}));

// The page's one store, as each app follows it: only what the start reads of it.
vi.mock('../lib/state/user-scan.svelte.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/state/user-scan.svelte.ts')>()),
  pageUserScan: () => {
    return {
      kept: null,
      measuring: false,
      follow(next: ScanFollower) {
        scan.followers.push(next);
        scan.followed();
      },
      takePlaced() {
        const was = scan.placed;
        scan.placed = null;
        return was;
      },
      takeAdopted() {
        const was = scan.adopted;
        scan.adopted = null;
        return was;
      },
    };
  },
}));

const manifest = manifestFile as unknown as Manifest;
const domains = validateNeuropsychDomains(
  domainsFile as unknown as NeuropsychDomains,
  new Map(manifest.regions.map((region) => [region.id, region])),
);

let apps: App[];
let dialog: HTMLDialogElement;
let region: HTMLElement;
let detach: () => void;

/** Starts the app on `anatomy` and a link; `reopened` holds the address each time it opens again. */
async function boot(anatomy: 'cdmd' | 'your-scan', link = '', opening = () => {}) {
  history.replaceState(null, '', `${location.pathname}#anatomy=${anatomy}${link}`);
  const reopened: string[] = [];
  const app = createApp(() => reopened.push(location.hash));
  apps.push(app);
  const opened = { ...manifest, anatomy: { ...manifest.anatomy, id: anatomy } };
  const engine = createFakeEngine({ manifest: opened, domains: domains as never });
  await startApp(app, async () => {
    opening();
    return engine;
  });
  return { app, reopened, follower: scan.followers.at(-1)! };
}

// Past the task the wait schedules after a focus or close event.
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// The scan open in this page, as the scan's store serves it.
serveLocalAnatomy(
  { id: 'your-scan', display_name: 'Your scan', individual: true } as never,
  new URL('/local/your-scan/', location.href),
  new Map([['manifest.json', new TextEncoder().encode(JSON.stringify({})).buffer]]),
);

beforeEach(() => {
  // A language or kept scan another test file saved would change what the app says.
  localStorage.clear();
  apps = [];
  scan.followers = [];
  scan.adopted = null;
  scan.placed = null;
  scan.indexed = () => {};
  scan.followed = () => {};
  document.body.append(Object.assign(document.createElement('main'), { id: 'viewport' }));
  dialog = document.body.appendChild(document.createElement('dialog'));
  region = document.body.appendChild(document.createElement('p'));
  detach = attachAnnouncer(region);
});
afterEach(() => {
  for (const app of apps) app.dispose();
  detach();
  region.remove();
  dialog.remove();
  document.getElementById('viewport')?.remove();
  history.replaceState(null, '', location.pathname);
});

test('registered atlases open the scan again at once, with the view as it is', async () => {
  const { app, reopened, follower } = await boot('your-scan', '&view=left');
  follower.registered('atlases');
  expect(reopened).toHaveLength(1);
  const { state } = decodeState(reopened[0]!);
  expect(state).toMatchObject({ anatomy: 'your-scan', view: 'left' });
  expect(state.detail).toBe(app.world!.view.current.detail);
});

test('an app left for another subject no longer writes the address', async () => {
  const { app } = await boot('cdmd');
  const other = await boot('your-scan');
  const links = [other.app, app].map(({ world }) => world!.link);
  vi.useFakeTimers();
  try {
    app.dispose();
    for (const link of links) link.schedule(0);
    vi.runAllTimers();
    expect(decodeState(location.hash).state.anatomy).toBe('your-scan');
  } finally {
    vi.useRealTimers();
  }
});

test('staged lobules open the scan again on their level', async () => {
  const { reopened, follower } = await boot('your-scan');
  follower.registered('lobules');
  expect(decodeState(reopened[0]!).state.detail).toBe('subregions');
});

test('a build staged while a dialog is open waits for it to close; lobules staged first stay shown', async () => {
  const { reopened, follower } = await boot('your-scan');
  dialog.showModal();
  follower.registered('lobules');
  follower.registered('atlases');
  await settle();
  expect(reopened).toEqual([]);
  dialog.close();
  await vi.waitFor(() => expect(reopened).toHaveLength(1));
  expect(decodeState(reopened[0]!).state.detail).toBe('subregions');
  await settle();
  expect(reopened).toHaveLength(1);
});

test('an app that shows another subject, or was disposed while waiting, opens nothing', async () => {
  const other = await boot('cdmd');
  other.follower.registered('atlases');
  expect(other.reopened).toEqual([]);

  const left = await boot('your-scan');
  dialog.showModal();
  left.follower.registered('atlases');
  left.app.dispose();
  dialog.close();
  await settle();
  expect(left.reopened).toEqual([]);
});

test('a start its app was disposed during follows nothing, and leaves what was staged to the next app', async () => {
  history.replaceState(null, '', `${location.pathname}#anatomy=your-scan`);
  scan.adopted = 'atlases';
  scan.placed = 'tracts';
  const start = async (dispose: (app: App, engine: FakeEngine) => void) => {
    const engine = createFakeEngine({
      manifest: { ...manifest, anatomy: { ...manifest.anatomy, id: 'your-scan' } },
      domains: domains as never,
    });
    const app = createApp(() => {});
    apps.push(app);
    dispose(app, engine);
    const createEngine = vi.fn(async () => engine);
    await startApp(app, createEngine);
    return createEngine;
  };

  // Disposed as the index loads: the staged build is not adopted, no engine opened.
  const build = new Map([['manifest.json', new TextEncoder().encode('{}').buffer]]);
  stageLocalFiles(build);
  const indexing = await start((app) => (scan.indexed = () => app.dispose()));
  scan.indexed = () => {};
  expect(indexing).not.toHaveBeenCalled();
  expect(stagedFiles()).toBe(build);

  // Disposed once its world has begun, while the world's catalogs load.
  await start((app, engine) => {
    const { domains: read } = engine.model;
    Object.defineProperty(engine.model, 'domains', { get: () => (app.dispose(), read) });
  });
  expect(scan.followers).toEqual([]);
  expect(scan.adopted).toBe('atlases');
  expect(scan.placed).toBe('tracts');
});

test('a scan app the reader left opens nothing as the next subject opens, and leaves a failure to it', async () => {
  const left = await boot('your-scan', '&view=left');
  left.app.dispose();
  // The registration ends while the subject the reader picked is opening.
  let said: boolean | undefined;
  const other = await boot('cdmd', '', () => {
    left.follower.registered('atlases');
    left.follower.showPlaced('tracts');
    left.follower.open();
    said = left.follower.registrationFailed({ cause: 'unexpected' });
  });
  dialog.showModal();
  dialog.close();
  await settle();
  expect(left.reopened).toEqual([]);
  expect(other.reopened).toEqual([]);
  expect(decodeState(location.hash).state.anatomy).toBe('cdmd');
  expect(said).toBe(false);
  expect(other.app.session.state.status).toBe('ready');
});

test('an app follows the scan once it has opened, not while its link is applied', async () => {
  let status: string | undefined;
  scan.followed = () => (status = apps.at(-1)!.session.state.status);
  await boot('your-scan');
  expect(status).toBe('ready');
});

test('the app that opens on an adopted build says what it added, on the scan alone', async () => {
  scan.adopted = 'atlases';
  const opened = await boot('your-scan');
  expect(opened.app.session.state.notice).toMatchObject({
    kind: 'info',
    text: scanCopy.atlasesReady,
  });

  scan.adopted = 'lobules';
  const lobules = await boot('your-scan');
  expect(lobules.app.session.state.notice?.text).toBe(scanCopy.lobulesReady);

  // Adopted as another subject opens, the build is not said there, nor later.
  scan.adopted = 'atlases';
  const other = await boot('cdmd');
  expect(other.app.session.state.notice).toBeNull();
  expect(scan.adopted).toBeNull();
});

test('tracts placed on the scan open it again and are said there; another subject stays open', async () => {
  const shown = await boot('your-scan');
  shown.follower.showPlaced('tracts');
  expect(shown.reopened).toHaveLength(1);
  scan.placed = 'tracts';
  const opened = await boot('your-scan');
  expect(opened.app.session.state.notice).toMatchObject({
    text: scanCopy.tractsReady,
    action: 'show-tracts',
  });

  // Placed while another subject shows, the tracts are not said there: its Show tracts is its own.
  const other = await boot('cdmd');
  other.follower.showPlaced('tracts');
  expect(other.reopened).toEqual([]);
  scan.placed = 'tracts';
  const still = await boot('cdmd');
  expect(still.app.session.state.notice).toBeNull();
  // Said once the reader opens the scan, after any other subject.
  const later = await boot('your-scan');
  expect(later.app.session.state.notice?.text).toBe(scanCopy.tractsReady);
});

test('a NextBrain folder added to the scan opens it again on that level, and is said there', async () => {
  const shown = await boot('your-scan');
  shown.follower.showPlaced('nextbrain');
  expect(shown.reopened).toHaveLength(1);
  expect(decodeState(location.hash).state?.detail).toBe('nextbrain');
  scan.placed = 'nextbrain';
  const opened = await boot('your-scan');
  expect(opened.app.session.state.notice).toMatchObject({
    text: scanCopy.nextbrainReady,
    action: null,
  });

  const other = await boot('cdmd');
  other.follower.showPlaced('nextbrain');
  expect(other.reopened).toEqual([]);
});
