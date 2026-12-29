/**
 * The page's one polite live region. It is in the initial HTML, before the app mounts;
 * `attachAnnouncer` takes it over.
 *
 * Two timings stay distinct:
 * - `announce` writes at once, and sentences sent in one task are read together;
 * - `createDebouncedAnnouncer` waits for typing to pause, 500 ms, and says only what is new, so a screen
 *   reader does not hear a count per keystroke.
 */
const DEBOUNCE_MS = 500;

/**
 * A live region speaks when its content changes. Writing the sentence it already holds
 * changes nothing, so a repeat is cleared first and written after this gap.
 */
export const REPEAT_GAP_MS = 100;

let region: HTMLElement | null = null;
let repeatTimer: ReturnType<typeof setTimeout> | undefined;
let taskTimer: ReturnType<typeof setTimeout> | undefined;
/** What the current task has said, and what the region held before it. */
let task: { said: string[]; before: string | null } | null = null;

function endTask() {
  clearTimeout(taskTimer);
  task = null;
}

/** Uses `element` as the live region. Returns the function that releases it. */
export function attachAnnouncer(element: HTMLElement): () => void {
  region = element;
  return () => {
    clearTimeout(repeatTimer);
    endTask();
    if (region === element) region = null;
  };
}

/**
 * Says `text` now, after what this task has already said: a screen reader reads the region once the
 * task ends, so a sentence written over another would silence it. The same words again in a later
 * task are cleared, then set, so they are spoken again.
 */
export function announce(text: string): void {
  if (!region) throw new Error('announce() called before attachAnnouncer()');
  clearTimeout(repeatTimer);
  if (!task) {
    task = { said: [], before: region.textContent };
    taskTimer = setTimeout(endTask);
  }
  const { said, before } = task;
  if (text && !said.includes(text)) said.push(text);
  const sentence = said
    .map((part, index) => (index < said.length - 1 ? part.replace(/[^.!?…]$/, '$&.') : part))
    .join(' ');
  if (sentence && sentence === before) {
    const target = region;
    target.textContent = '';
    repeatTimer = setTimeout(() => {
      target.textContent = sentence;
    }, REPEAT_GAP_MS);
  } else region.textContent = sentence;
}

/**
 * Says the latest text once calls pause for `delay` ms, and only when it differs from the
 * last sentence said. `reset` forgets that sentence (a cleared search may say its count again).
 */
export function createDebouncedAnnouncer(delay = DEBOUNCE_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let said: string | null = null;
  return {
    say(text: string) {
      clearTimeout(timer);
      if (text === said) return;
      timer = setTimeout(() => {
        said = text;
        announce(text);
      }, delay);
    },
    reset() {
      clearTimeout(timer);
      said = null;
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}
