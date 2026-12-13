import { typingIn } from '../core/state/session.ts';

type Page = Pick<
  Document,
  'activeElement' | 'querySelector' | 'addEventListener' | 'removeEventListener'
>;

/**
 * Runs `act` once the reader is in no modal dialog and not typing in a field: at once, or as the
 * dialog closes or focus leaves the field. Returns what stops the wait.
 */
export function whenFree(act: () => void, page: Page = document): () => void {
  const waiting = new AbortController();
  const { signal } = waiting;
  const attempt = () => {
    if (signal.aborted) return;
    if (page.querySelector('dialog[open]') || typingIn(page.activeElement as HTMLElement | null)) {
      return;
    }
    waiting.abort();
    act();
  };
  // Focus settles, and a closed dialog hands it back, after the event.
  const later = () => setTimeout(attempt);
  page.addEventListener('focusin', later, { signal });
  page.addEventListener('focusout', later, { signal });
  // `close` does not bubble: the document hears it in the capture phase.
  page.addEventListener('close', later, { capture: true, signal });
  attempt();
  return () => waiting.abort();
}
