// The shell as the app mounts it over the fake engine, for the masthead and status region tests. Not shipped.
import { flushSync, mount, unmount } from 'svelte';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import manifestFile from '../../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import { validateNeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
import { createFakeEngine } from '../../lib/engine/fake.ts';
import type { FakeEngine, FakeEngineOptions } from '../../lib/engine/fake.ts';
import type { Manifest } from '../../lib/types/index.ts';
import { AXE_RUNS, expectAxeCleanOnce } from '../../lib/ui/a11y-test-support.ts';
import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
import { createApp } from '../application.svelte.ts';
import type { App } from '../application.svelte.ts';
import AppShell from '../App.svelte';
import { shellOptions, startApp } from '../boot.ts';

export const manifest = manifestFile as unknown as Manifest;
const domains = validateNeuropsychDomains(
  domainsFile as unknown as NeuropsychDomains,
  new Map(manifest.regions.map((region) => [region.id, region])),
);

export interface Shell {
  engine: FakeEngine;
  app: App;
  target: HTMLElement;
  /** The live region the page's announcer speaks through. */
  announcer: HTMLElement;
  /**
   * Mounts the shell; with `start`, runs the app's start on the link, as main.ts does. The reader
   * has seen the guided tour unless `firstVisit`, and dismissed the NextBrain tip unless
   * `detailTip`, so each shows only where a case asks for it. `manifest` is the brain's, CDMD's
   * unless given. `state` is the history entry's, as the page of another subject left it, and
   * `reopen` stands in for the reload.
   */
  open(options?: {
    manifest?: Manifest;
    hash?: string;
    state?: unknown;
    reopen?: () => void;
    start?: boolean;
    tractAnatomy?: string;
    tractBundles?: FakeEngineOptions['tractBundles'];
    boundaryCertainty?: FakeEngineOptions['boundaryCertainty'];
    firstVisit?: boolean;
    detailTip?: boolean;
  }): Promise<void>;
  close(): void;
}

/** One shell per test: `open` it, `close` it in `afterEach`. */
export function createShell(): Shell {
  const shell = {} as Shell;
  let mounted: Record<string, unknown> | null = null;
  let detach: () => void;

  Object.assign(shell, {
    async open({
      manifest: shown = manifest,
      hash = '',
      state = null,
      reopen,
      start = true,
      tractAnatomy,
      tractBundles,
      boundaryCertainty,
      firstVisit = false,
      detailTip = false,
    }: Parameters<Shell['open']>[0] = {}) {
      await page.viewport(1280, 800);
      localStorage.clear();
      if (!firstVisit) localStorage.setItem('planum.guide', 'seen');
      if (!detailTip) localStorage.setItem('planum.detail-tip', 'dismissed');
      history.replaceState(state, '', `${location.pathname}${hash}`);
      shell.target = document.body.appendChild(document.createElement('div'));
      shell.target.id = 'app';
      shell.announcer = document.body.appendChild(document.createElement('p'));
      detach = attachAnnouncer(shell.announcer);
      // As the real engine's canvas is: focusable, and the stage's first child.
      const canvas = document.createElement('canvas');
      canvas.tabIndex = 0;
      shell.engine = createFakeEngine({
        manifest: shown,
        domains: domains as never,
        canvas,
        ...(tractAnatomy && { tractAnatomy }),
        ...(tractBundles && { tractBundles }),
        ...(boundaryCertainty && { boundaryCertainty }),
      });
      shell.app = createApp(reopen);
      mounted = mount(AppShell, { target: shell.target, ...shellOptions(shell.app) });
      flushSync();
      if (!start) return;
      await startApp(shell.app, async ({ host }) => {
        host.prepend(canvas);
        return shell.engine;
      });
      flushSync();
    },
    close() {
      shell.app.dispose();
      if (mounted) unmount(mounted);
      mounted = null;
      detach();
      shell.announcer.remove();
      shell.target.remove();
      history.replaceState(null, '', location.pathname);
      vi.restoreAllMocks();
    },
  });
  return shell;
}

/**
 * axe in every theme at desktop and phone width, with the masthead's data bar refitted to each size:
 * its summary measures itself a frame after the window changes.
 */
export async function expectAxeCleanFitted(): Promise<void> {
  for (const [theme, width] of AXE_RUNS) {
    await page.viewport(width, width === 1280 ? 800 : 844);
    // The summary refits in the frame after its size changes.
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    await expectAxeCleanOnce(theme, width);
  }
}
