// The stage's markings measured where they are drawn, for the snapshot.
import type { Rect } from '../../lib/engine/api.ts';
import type { Edge, StageLayout } from '../../lib/state/stage-layout.svelte.ts';
import { swatchColor, type KeyPlate } from '../stage/stage-keys.ts';
import { calloutEnd, leaderEnd } from '../stage/stage-labels.ts';
import type { Side } from '../stage/stage-labels.ts';

/** Stage geometry in CSS pixels, matching the stage styles: gutter, marking line height, caption gaps. */
export const SNAPSHOT_LAYOUT = Object.freeze({ gutter: 16, line: 16, letterGap: 12, scaleGap: 8 });

/** What the stage keys report of themselves (`StageKeys.model`): the plates as drawn, with each one's fold. */
export interface StageKeysModel {
  model(): (KeyPlate & { open: boolean })[];
}

export interface Letter {
  edge: Edge;
  text: string;
  x: number;
  y: number;
}

export interface KeyWords {
  text: string;
  /** The left end and vertical middle of the words. */
  x: number;
  y: number;
  color: string;
  font: string;
}

export interface KeySwatch extends Rect {
  color: string;
  radius: number;
  /** A colour scale's CSS colours, left to right, drawn instead of `color`. */
  ramp?: readonly string[];
  /** The borders' line: `color` cased in this colour, a pixel each side. */
  casing?: string;
  /** A shared region has a half-filled square with an inset outline. */
  sharedEdge?: string;
}

/** A colour key's plate, its swatches and its words. */
export interface KeyMark {
  box: Rect;
  /** Only row markings are clipped by the scrollable list; the first `unclipped` texts are not. */
  list?: { box: Rect; unclipped: number };
  fill: string;
  edge: string;
  swatches: KeySwatch[];
  texts: KeyWords[];
}

/** A route landmark's label on the stage: its box, its dot, its leader's far end, its lines of words. */
export interface LabelMark {
  box: Rect;
  dot: { x: number; y: number; color: string };
  leader: { x: number; y: number } | null;
  leaderColor: string;
  /** Each line's left end and vertical middle. */
  lines: KeyWords[];
}

/** A visual area's name on the visual field map's stage, drawn centred in its box. */
export interface NameMark {
  box: Rect;
  text: string;
  color: string;
  font: string;
}

export interface Markings {
  letters: Letter[];
  labels: LabelMark[];
  names: NameMark[];
  keys: KeyMark[];
  scale: { pixels: number; label: string } | null;
}

/** A text node's words grouped into the lines the browser broke them into, each with its own box. */
function textLines(text: Text, local: (range: Range) => Rect) {
  const range = document.createRange();
  const lines: { start: number; end: number; box: Rect }[] = [];
  function append(start: number, end: number) {
    range.setStart(text, start);
    range.setEnd(text, end);
    const box = local(range);
    const line = lines.at(-1);
    if (line && Math.abs(box.y - line.box.y) < box.height / 2) line.end = end;
    else lines.push({ start, end, box });
  }
  for (const word of text.data.matchAll(/\S+/g)) {
    range.setStart(text, word.index);
    range.setEnd(text, word.index + word[0].length);
    if (range.getClientRects().length <= 1) append(word.index, word.index + word[0].length);
    else {
      let start = word.index;
      for (const character of word[0]) {
        append(start, start + character.length);
        start += character.length;
      }
    }
  }
  return lines.map(({ start, end, box }) => ({
    text: text.data.slice(start, end),
    x: box.x,
    y: box.y + box.height / 2,
  }));
}

/**
 * The markings as the reader sees them, in CSS pixels of the visible stage `crop`: the letters where
 * they are drawn, the route landmarks' labels, the visual areas' names, the scale bar's rule and words, and each colour key's plate. What a key says comes
 * from `keys.model()`; only where it is drawn is measured.
 */
export function snapshotMarkings(
  host: HTMLElement,
  crop: Rect,
  {
    stage,
    keys,
  }: {
    stage: Pick<StageLayout, 'keyInset' | 'dockTall'>;
    keys: StageKeysModel;
  },
): Markings {
  const origin = host.getBoundingClientRect();
  const local = (node: Element | Range): Rect => {
    const r = node.getBoundingClientRect();
    return {
      x: r.left - origin.left - crop.x,
      y: r.top - origin.top - crop.y,
      width: r.width,
      height: r.height,
    };
  };
  const find = <T extends Element = HTMLElement>(root: ParentNode, selector: string): T => {
    const node = root.querySelector<T>(selector);
    if (!node) throw new Error(`The snapshot cannot find ${selector} on the stage.`);
    return node;
  };
  const { gutter: margin, line } = SNAPSHOT_LAYOUT;
  // Each styled run retains its own colour and the line breaks laid out by the browser.
  const words = (node: HTMLElement): KeyWords[] => {
    const style = getComputedStyle(node);
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return [...node.childNodes].flatMap((child) =>
      child instanceof Text
        ? textLines(child, local).map((run) => ({ ...run, color: style.color, font }))
        : [],
    );
  };

  const orientation = find(host, '#orientation');
  const letters = orientation.hidden
    ? []
    : [...orientation.querySelectorAll<HTMLElement>('[data-edge]')].map((node) => {
        const edge = node.dataset.edge as Edge;
        const box = local(node);
        const spot = {
          edge,
          text: node.textContent,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        };
        // Without the dock the top letter needs no room under a phone's scale bar; a key's band it keeps.
        if (edge === 'top' && !stage.keyInset.top) spot.y = 12 + line / 2;
        // Hidden over a tall dock; on the image it keeps a line clear of the bottom edge.
        if (edge === 'bottom' && stage.dockTall) {
          Object.assign(spot, { x: crop.width / 2, y: crop.height - margin - line * 2 });
        }
        return spot;
      });

  const shown = (node: Element) => node.checkVisibility({ visibilityProperty: true });
  // A name fading out of sight is inert: it is no longer on the stage.
  const labels = [...host.querySelectorAll<HTMLElement>('.stage-label')]
    .filter((label) => !label.inert && shown(label))
    .map((label): LabelMark => {
      const dotNode = find(label, '.stage-label-dot');
      const dotBox = local(dotNode);
      const dot = {
        x: dotBox.x + dotBox.width / 2,
        y: dotBox.y + dotBox.height / 2,
        color: getComputedStyle(dotNode).backgroundColor,
      };
      const leader = find(label, '.stage-label-leader');
      const box = local(label);
      return {
        box,
        dot,
        // A name in a column beside the anatomy meets its leader at its middle, as the stage draws it.
        leader: shown(leader)
          ? label.dataset.side
            ? calloutEnd(box, label.dataset.side as Side)
            : leaderEnd(dot, box)
          : null,
        leaderColor: getComputedStyle(leader).backgroundColor,
        lines: [...label.querySelectorAll<HTMLElement>('.stage-label-text')]
          .filter(shown)
          .flatMap(words),
      };
    });

  const names = [...host.querySelectorAll<HTMLElement>('.area-name')]
    .filter(shown)
    .map((node): NameMark => {
      const style = getComputedStyle(node);
      return {
        box: local(node),
        text: node.textContent,
        color: style.color,
        font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
      };
    });

  const plates = find(host, '#stage-keys');
  // A narrow side strip may show only the button that reveals the key.
  const keyMarks = (shown(plates) ? keys.model() : []).map((plate): KeyMark => {
    const node = find(plates, `.stage-key[data-name="${plate.name}"]`);
    const look = getComputedStyle(node);
    const box = local(node);
    const texts = words(find(node, `#${plate.name}-key-title`));
    const swatches: KeySwatch[] = [];
    let list: KeyMark['list'];
    // A folded key draws what it shows, its title; unfolded on screen, so is it in the image.
    if (plate.open) {
      // Says what an overlay's range is, so it goes with the image. Other keys' notes do not.
      if (plate.note && plate.map.startsWith('user-map')) {
        texts.push(...words(find(node, '.stage-key-note')));
      }
      list = { box: local(find(node, '.stage-key-list')), unclipped: texts.length };
      const clip = list.box;
      const items = node.querySelectorAll<HTMLElement>('.stage-key-list > li');
      if (items.length !== plate.rows.length) {
        throw new Error(
          `The ${plate.name} key shows ${items.length} rows of ${plate.rows.length}.`,
        );
      }
      plate.rows.forEach((row, index) => {
        const item = items[index]!;
        const bounds = local(item);
        if (bounds.y >= clip.y + clip.height || bounds.y + bounds.height <= clip.y) return;
        if (row.color !== null) {
          const swatch = find(item, '.network-swatch');
          const style = getComputedStyle(swatch);
          swatches.push({
            ...local(swatch),
            color: row.shared && !row.absent ? swatchColor(row.color) : style.backgroundColor,
            ...(row.shared &&
              !row.absent && { sharedEdge: style.getPropertyValue('--shared-edge').trim() }),
            radius: parseFloat(style.borderTopLeftRadius) || 0,
            ...(row.ramp && { ramp: row.ramp }),
            ...(row.line && { casing: style.getPropertyValue('--line-casing').trim() }),
          });
        }
        const ticks = [...item.querySelectorAll<HTMLElement>('.stage-key-tick')];
        texts.push(...(ticks.length ? ticks : [find(item, '.stage-key-label')]).flatMap(words));
        const shared = item.querySelector<HTMLElement>('.stage-key-shared');
        if (shared) texts.push(...words(shared));
      });
    }
    return {
      box,
      fill: look.backgroundColor,
      edge: look.borderTopColor,
      list,
      swatches,
      texts,
    };
  });

  const bar = find(host, '#scale-bar');
  return {
    letters,
    labels,
    names,
    keys: keyMarks,
    scale: bar.hidden
      ? null
      : {
          pixels: find(bar, '.scale-bar-rule').offsetWidth,
          label: find(bar, '.measure').textContent,
        },
  };
}
