import { t } from '../lib/core/i18n/index.ts';
import type { Language } from '../lib/types/index.ts';
import type { MissingWebgl } from './webgl-check.ts';

/**
 * Leaves index.html's description as the page, with what the viewer lacks under its first paragraph.
 * Search engines render pages without WebGL, so this is also the home page they index.
 */
export function showDescription(description: HTMLElement, missing: MissingWebgl): void {
  document.getElementById('app')!.remove();
  const lang = document.documentElement.lang as Language;
  // Kept out of search snippets by an attribute Google reads on a div, span or section, not on a p.
  const message = document.createElement('div');
  message.dataset.nosnippet = '';
  message.id = 'missing-webgl';
  message.lang = lang;
  message.textContent = t(lang, 'errors')[missing];
  description.querySelector('p')!.after(message);
  description.dataset.shown = '';
}
