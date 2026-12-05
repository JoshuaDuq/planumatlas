import { announce } from './announcer.svelte.ts';

/** How long "Copied" stands, and the longer time a failure is left to be read. */
export const COPIED_MS = 2000;
export const FAILED_MS = 6000;

export type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Copies text and holds what became of it for the control that asked: shown in place for a
 * moment and said by the page's announcer. A refused write is shown and logged, never dropped.
 */
export function createCopier(words: () => { copied: string; failed: string }) {
  let state = $state<CopyState>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let request = 0;

  function settle(next: Exclude<CopyState, 'idle'>, report: (text: string) => void) {
    // A write that ends after its control has gone has no one to tell.
    if (disposed) return;
    state = next;
    report(words()[next]);
    clearTimeout(timer);
    timer = setTimeout(() => (state = 'idle'), next === 'copied' ? COPIED_MS : FAILED_MS);
  }

  return {
    get state() {
      return state;
    },
    /**
     * Text, or a PNG still being made. The write is asked for before anything is awaited, inside the
     * press, with the image to follow: Safari refuses a clipboard write begun once the press is over.
     */
    async copy(content: string | Promise<Blob>, report = announce) {
      const current = ++request;
      clearTimeout(timer);
      state = 'idle';
      // Inside the async function, a missing clipboard (an insecure page) rejects like a refusal.
      const write = async () =>
        typeof content === 'string'
          ? navigator.clipboard.writeText(content)
          : navigator.clipboard.write([new ClipboardItem({ 'image/png': content })]);
      let result: 'copied' | 'failed' = 'copied';
      try {
        await write();
      } catch (error) {
        console.error(error);
        result = 'failed';
      }
      if (current !== request || disposed) return;
      settle(result, report);
      return result;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}

const SLOT = '\u0000';

/** The words of a sentence before and after its value, so the value alone can be the button. */
export function aroundValue(sentence: (value: string) => string): [string, string] {
  const [before, after] = sentence(SLOT).split(SLOT);
  if (after === undefined) throw new Error('The sentence does not hold its value.');
  return [before!, after];
}
