/** Start searches at the first match and return to the unfiltered list's position on clear. */
export function maintainSearchScroll(query: () => string, scroller: () => HTMLElement | null) {
  let browseTop: number | null = null;
  $effect.pre(() => {
    const list = scroller();
    if (list && query() && browseTop === null) browseTop = list.scrollTop;
  });
  $effect(() => {
    const list = scroller();
    if (!list) return;
    if (query()) {
      list.scrollTop = 0;
    } else if (browseTop !== null) {
      list.scrollTop = browseTop;
      browseTop = null;
    }
  });
}
