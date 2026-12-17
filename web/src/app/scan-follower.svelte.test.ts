// The app as the scan's follower, over the fake engine: a later build of the open scan opens the app
// again on it once the reader is out of any dialog, and the app that opens says what it added.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import manifestFile from '../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import { validateNeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import { serveLocalAnatomy } from '../lib/core/assets/local-anatomy.ts';
import { en as scanCopy } from '../lib/core/i18n/areas/scan.ts';
import { decodeState } from '../lib/core/state/url-state.ts';
import { createFakeEngine } from '../lib/engine/fake.ts';
import type { Manifest } from '../lib/types/index.ts';
import type { ScanFollower } from '../lib/state/user-scan.svelte.ts';
import { attachAnnouncer } from '../lib/ui/announcer.svelte.ts';
import { createApp } from './application.svelte.ts';
import type { App } from './application.svelte.ts';
import { startApp } from './boot.ts';

const scan = vi.hoisted(() => ({
  followers: [] as ScanFollower[],
  adopted: null as 'atlases' | 'lobules' | null,
  placed: false,
}));

// The index of published brains is a file of the site, which the test page does not serve.
vi.mock('../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

// The page's one store, as each app follows it: only what the start reads of it.
vi.mock('../lib/state/user-scan.svelte.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/state/user-scan.svelte.ts')>()),
  pageUserScan: (follower: ScanFollower) => {
    scan.followers.push(follower);
    return {
      kept: null,
      measuring: false,
      takeTractsPlaced() {
        const was = scan.placed;
        scan.placed = false;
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
async function boot(anatomy: 'cdmd' | 'your-scan', link = '') {
  history.replaceState(null, '', `${location.pathname}#anatomy=${anatomy}${link}`);
  const reopened: string[] = [];
  const app = createApp(() => reopened.push(location.hash));
  apps.push(app);
  const opened = { ...manifest, anatomy: { ...manifest.anatomy, id: anatomy } };
  const engine = createFakeEngine({ manifest: opened, domains: domains as never });
  await startApp(app, async () => engine);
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
  scan.placed = false;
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
  shown.follower.showAtlases();
  expect(shown.reopened).toHaveLength(1);
  scan.placed = true;
  const opened = await boot('your-scan');
  expect(opened.app.session.state.notice).toMatchObject({
    text: scanCopy.tractsReady,
    action: 'show-tracts',
  });

  // Placed while another subject shows, the tracts are not said there: its Show tracts is its own.
  const other = await boot('cdmd');
  other.follower.showAtlases();
  expect(other.reopened).toEqual([]);
  scan.placed = true;
  const still = await boot('cdmd');
  expect(still.app.session.state.notice).toBeNull();
  // Said once the reader opens the scan, after any other subject.
  const later = await boot('your-scan');
  expect(later.app.session.state.notice?.text).toBe(scanCopy.tractsReady);
});
