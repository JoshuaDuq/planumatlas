// index.html's description as the page of a browser without WebGL, laid out by the page's own styles.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import index from '../../index.html?raw';
import { t } from '../lib/core/i18n/index.ts';
import { expectAxeClean } from '../lib/ui/a11y-test-support.ts';
import { showDescription } from './description.ts';

const root = document.documentElement;
let description: HTMLElement;

beforeEach(() => {
  const { body } = new DOMParser().parseFromString(index, 'text/html');
  description = document.importNode(body.querySelector<HTMLElement>('#static-description')!, true);
  const app = document.importNode(body.querySelector('#app')!, true);
  document.body.append(description, app);
  root.dataset.theme = 'light';
});
afterEach(() => {
  description.remove();
  document.getElementById('app')?.remove();
  delete root.dataset.theme;
  root.lang = 'en';
});

test.each(['en', 'fr'] as const)('is shown with what the viewer lacks (%s)', async (lang) => {
  root.lang = lang;
  await expect.element(description).not.toBeVisible();
  const links = description.querySelectorAll('a').length;
  showDescription(description, 'webgl2');

  await expect.element(description).toBeVisible();
  expect(description.querySelectorAll('a')).toHaveLength(links);
  const message = page.getByText(t(lang, 'errors').webgl2);
  await expect.element(message).toBeVisible();
  await expect.element(message).toHaveAttribute('lang', lang);
  // A search result quotes the description, never this message. Google reads the mark on these alone.
  expect(message.element().matches(':is(span, div, section)[data-nosnippet]')).toBe(true);
  // The mount point holds the window's height, which would push the text off a phone's screen.
  expect(document.getElementById('app')).toBeNull();
  await expectAxeClean();
});
