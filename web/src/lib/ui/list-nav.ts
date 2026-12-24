export interface ListNavOptions {
  /** The search field above the list. */
  field: HTMLInputElement;
  /** Selects the list's rows: the buttons Up and Down walk through. */
  rows: string;
  /**
   * For a list too long to Tab through: one row is a Tab stop (the last focused, else the current, else
   * the first), and Home and End reach the ends.
   */
  oneStop?: boolean;
}

/**
 * Arrow-key navigation between a search field and the list of buttons below it. Not a composite widget:
 * each row stays a Tab stop (unless `oneStop`) and focus itself moves.
 * - Down or Enter in the field moves to the first row;
 * - Up and Down move between rows, and stop at the last one;
 * - Up from the first row returns to the field.
 * Keys with Alt, Ctrl, Meta or Shift held, and keys pressed during IME composition, are left
 * alone (deviations/u6-list-nav-modifier-keys.md).
 */
export function listNav(list: HTMLElement, options: ListNavOptions) {
  let { field, rows } = options;
  const { oneStop = false } = options;
  const buttons = () => [...list.querySelectorAll<HTMLElement>(rows)];
  const plain = (event: KeyboardEvent) =>
    !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;

  const onFieldKeyDown = (event: KeyboardEvent) => {
    if (!plain(event) || (event.key !== 'ArrowDown' && event.key !== 'Enter')) return;
    const first = buttons()[0];
    if (!first) return;
    event.preventDefault();
    first.focus();
  };

  const onListKeyDown = (event: KeyboardEvent) => {
    const ends = oneStop && (event.key === 'Home' || event.key === 'End');
    if (!plain(event) || (!ends && event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    const all = buttons();
    const index = all.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    // Marked handled: the page would otherwise scroll or walk the anatomy tree on ↑ ↓.
    event.preventDefault();
    if (ends) all.at(event.key === 'Home' ? 0 : -1)!.focus();
    else if (event.key === 'ArrowUp' && index === 0) field.focus();
    else all[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  };

  const isCurrent = (row: Element) => row.getAttribute('aria-current') === 'true';
  let stop: HTMLElement | null = null;
  const moveStop = (to: HTMLElement) => {
    if (stop) stop.tabIndex = -1;
    stop = to;
    stop.tabIndex = 0;
  };
  const placeStop = () => {
    const all = buttons();
    for (const row of all) if (row !== stop) row.tabIndex = -1;
    const next = stop && all.includes(stop) ? stop : (all.find(isCurrent) ?? all[0]);
    if (next) moveStop(next);
  };
  const onFocusIn = ({ target }: FocusEvent) => {
    if ((target as HTMLElement).matches(rows)) moveStop(target as HTMLElement);
  };
  const changes = new MutationObserver((records) => {
    // A row opened from elsewhere takes the stop; one the reader is on keeps it.
    const opened = records.find(
      ({ type, target }) => type === 'attributes' && isCurrent(target as Element),
    );
    if (opened && !list.contains(document.activeElement)) moveStop(opened.target as HTMLElement);
    placeStop();
  });
  if (oneStop) {
    placeStop();
    list.addEventListener('focusin', onFocusIn);
    changes.observe(list, { childList: true, subtree: true, attributeFilter: ['aria-current'] });
  }

  field.addEventListener('keydown', onFieldKeyDown);
  list.addEventListener('keydown', onListKeyDown);
  return {
    update(next: ListNavOptions) {
      field.removeEventListener('keydown', onFieldKeyDown);
      ({ field, rows } = next);
      field.addEventListener('keydown', onFieldKeyDown);
    },
    destroy() {
      field.removeEventListener('keydown', onFieldKeyDown);
      list.removeEventListener('keydown', onListKeyDown);
      list.removeEventListener('focusin', onFocusIn);
      changes.disconnect();
    },
  };
}
