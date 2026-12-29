// Shared by the U3 component browser tests: axe-core in every theme and at phone width, and
// forced-colour emulation. Imports the real stylesheets so contrast is measured on real tokens.
import type {} from '@vitest/browser-playwright';
import axe from 'axe-core';
import { expect } from 'vitest';
import { cdp, page } from 'vitest/browser';
import type { Theme } from '../types/index.ts';
import '../../styles/index.css';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** axe (wcag2a/aa, 21a/aa, 22aa) on what is rendered now, in one theme and at one width. */
export async function expectAxeCleanOnce(theme: Theme, width: 1280 | 390): Promise<void> {
  const root = document.documentElement;
  // Colour transitions would let axe read a half-way colour on a slow runner.
  const still = document.head.appendChild(document.createElement('style'));
  still.textContent = '*, *::before, *::after { transition: none !important; }';
  try {
    root.dataset.theme = theme;
    await page.viewport(width, width === 1280 ? 800 : 844);
    // Resize observers answer the new size a frame later (a clipped list becomes a Tab stop).
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    // So would a reveal still fading in: what ends is read as it ends.
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
    }
    // A component fixture has no landmarks; page-level rules are the integration chunks' job.
    const results = await axe.run(document.body, {
      runOnly: TAGS,
      rules: { region: { enabled: false } },
    });
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`),
      `${theme} ${width}px`,
    ).toEqual([]);
  } finally {
    still.remove();
    delete root.dataset.theme;
    await page.viewport(1280, 800);
  }
}

/** Light and dark run at both widths; grey and black change colours only, so they run at one. */
export const AXE_RUNS = [
  ['light', 1280],
  ['light', 390],
  ['dark', 1280],
  ['dark', 390],
  ['grey', 1280],
  ['black', 1280],
] as const;

/** axe on what is rendered now, in every theme, at desktop width and 390 px. */
export async function expectAxeClean(): Promise<void> {
  for (const [theme, width] of AXE_RUNS) await expectAxeCleanOnce(theme, width);
}

/** Runs `check` with the browser emulating a media feature, then restores it. */
export async function withMedia(
  features: { name: string; value: string }[],
  check: () => void | Promise<void>,
): Promise<void> {
  const session = cdp();
  await session.send('Emulation.setEmulatedMedia', { features });
  try {
    await check();
  } finally {
    await session.send('Emulation.setEmulatedMedia', {
      features: features.map((f) => ({ ...f, value: '' })),
    });
  }
}

/** Forced colours leave haloed marks their ink: on the dark halo, the system's would fill them in. */
export async function expectInkKept(marks: Iterable<Element>): Promise<void> {
  const inks = [...marks].map((mark) => [mark, getComputedStyle(mark).color] as const);
  await withMedia([{ name: 'forced-colors', value: 'active' }], () => {
    for (const [mark, ink] of inks)
      expect(getComputedStyle(mark).color, mark.textContent!).toBe(ink);
  });
}
