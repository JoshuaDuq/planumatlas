// Scroll helpers the evidence panels share.

/** An opened profile starts at its top, not wherever the list or the last profile was scrolled. */
export function scrollToTop(node: Element): void {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) parent.scrollTop = 0;
  }
}
