import { createSubscriber } from 'svelte/reactivity';

const observePreference = createSubscriber((update) => {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributeFilter: ['data-single-keys'] });
  return () => observer.disconnect();
});

/** Expose a single-key shortcut to assistive technology while its key hint is enabled. */
export function singleKeyShortcut(key: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  observePreference();
  return document.documentElement.dataset.singleKeys === 'off' ? undefined : key;
}
