// The visible stage as a PNG that documents itself: the rendered frame, the orientation letters, the route landmarks' labels, scale bar and
// colour keys, and a caption
// naming subject, labels, colouring and view or section.
import { tick } from 'svelte';
import { decimal, millimetres } from '../../lib/core/format.ts';
import { isCorticalSurface, visibilityOf } from '../../lib/core/catalog/visibility.ts';
import type { VisibilitySettings } from '../../lib/core/catalog/visibility.ts';
import { isLesion } from '../../lib/core/catalog/structure-groups.ts';
import * as copy from '../../lib/core/i18n/areas/snapshot.ts';
import { codeOf } from '../../lib/core/i18n/errors.ts';
import {
  atlasSwitchLabel,
  circuitMapName,
  cutCopy,
  t,
  templateCopy,
} from '../../lib/core/i18n/index.ts';
import type { CircuitMap } from '../../lib/core/learning/session.ts';
import { subjectName } from '../../lib/core/panels/header.ts';
import { onStage } from '../../lib/core/panels/on-stage.ts';
import type { OnStage, StageFacts } from '../../lib/core/panels/on-stage.ts';
import type { SceneCommands } from '../../lib/core/state/scene-commands.ts';
import type { CortexSurface } from '../../lib/core/user-map/display.ts';
import type { Engine, EngineCamera, Rect, SnapshotOptions } from '../../lib/engine/api.ts';
import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
import type {
  CutMode,
  DisplaySettings,
  Language,
  Notice,
  Region,
  SurfaceColor,
  ViewName,
} from '../../lib/types/index.ts';
import { downloadBlob } from '../../lib/ui/download.ts';
import { highlightCaption } from '../stage/stage-keys.ts';
import { leaderEnd, placeLabels } from '../stage/stage-labels.ts';
import { SNAPSHOT_LAYOUT, snapshotMarkings } from './markings.ts';
import type { KeyMark, LabelMark, Markings, StageKeysModel } from './markings.ts';

const ELLIPSIS = '…';

/** The stage's own type size (--text-stage): markings, the scale bar and the caption's first line. */
const STAGE_TYPE = 13;

/** Between the facts of one caption line, as in the masthead. */
export const SEPARATOR = ' · ';

export interface Run {
  text: string;
  strong?: boolean;
}
/** One caption line: facts, each a list of runs. */
export type CaptionLine = Run[][];

export interface SnapshotSection {
  plane: Exclude<CutMode, 'off'>;
  /** The reader's millimetres along the plane's normal. */
  offset: number;
  /** Those millimetres are the MNI template's rather than surface RAS. */
  mni?: boolean;
  /** A position explicitly entered for the applied plane, in millimetres. */
  exactOffset?: number;
  tilt: number;
  azimuth: number;
}

/** What of the anatomy the frame draws. */
export interface DrawnFacts {
  /** The surface atlas, or null while none of its cortex is drawn: a cut colours none of it then either. */
  atlas: string | null;
  /** The level of internal anatomy, or null while none of it is drawn. */
  detail: string | null;
  /** No surface palette when the tracts leave every region grey. */
  surfaceColor: SurfaceColor | undefined;
  exploded: boolean;
  /** How many regions the reader has hidden that the view would otherwise draw. */
  removed: number;
  /** The PAM50 cord, a template beside the subject's brain. */
  cord: boolean;
}

/** The colourings of the cortex alone; on a cut, Yeo's networks take in the striatum. */
const CORTICAL_COLOURS: ReadonlySet<SurfaceColor | undefined> = new Set([
  'network',
  'network-17',
  'cab-np',
  'lobe',
  'thickness',
  'sulc',
]);

/** What the settings leave on screen, by the rule that draws it. */
export function drawnFacts(
  regions: Iterable<Region>,
  settings: VisibilitySettings & Pick<DisplaySettings, 'exploded'>,
  surfaceColor: SurfaceColor | undefined,
): DrawnFacts {
  let cortex = false;
  let internal = false;
  let cord = false;
  let removed = 0;
  for (const region of regions) {
    const { visible, reason } = visibilityOf(region, settings);
    if (reason === 'removed' && !settings.isolatedRegion) removed += 1;
    if (!visible) continue;
    if (region.atlas === settings.atlas) cortex ||= isCorticalSurface(region);
    else if (region.atlas === 'pam50') cord = true;
    else if (region.atlas === settings.detail || region.kind === 'structure') {
      internal ||= region.supplemental !== true && !isLesion(region);
    }
  }
  const plain =
    !cortex &&
    CORTICAL_COLOURS.has(surfaceColor) &&
    !(surfaceColor === 'network' && settings.cutActive);
  return {
    atlas: cortex ? settings.atlas : null,
    detail: internal ? settings.detail : null,
    surfaceColor: plain ? 'tissue' : surfaceColor,
    exploded: settings.exploded,
    removed,
    cord,
  };
}

export interface CaptionFacts extends Partial<DrawnFacts> {
  subject?: string;
  /** The size the brain is drawn at, where it is not its own (the MNI template). */
  drawnScale?: number | undefined;
  /** A painted map takes its name from the visible key. */
  paintTitle?: string;
  circuitMap?: CircuitMap;
  /** The surface the cortex is drawn on, named where it is not the pial. */
  cortexSurface?: CortexSurface;
  reference?: string | null;
  view?: ViewName | null;
  section?: SnapshotSection | null;
  /** The selected region's name, with its side as a word when it has one. */
  selection?: string | null;
  /** The circuit, tracts, coordinate or lesion the stage shows, which its panel names. */
  shown?: OnStage[];
  /** The reader's own maps on the stage, the one on top first: each title, then its file, template and scale, worded. */
  overlays?: { title: string; details: string[] }[];
  /** The reader's highlights on the stage: the key's title, that they are the reader's marks, the regions. */
  highlights?: { title: string; details: string[] } | null;
}

/**
 * The exported image's caption: what was imaged, how it is labelled and coloured, and the view
 * or section it shows. Each line is a list of facts, each fact a list of runs. Facts are joined
 * by SEPARATOR and a narrow image breaks a line between them.
 */
export function snapshotCaption(
  lang: Language,
  {
    subject,
    drawnScale,
    atlas,
    surfaceColor,
    paintTitle,
    circuitMap,
    cortexSurface = 'pial',
    detail,
    exploded,
    removed,
    cord,
    reference,
    view,
    section,
    selection,
    shown = [],
    overlays = [],
    highlights,
  }: CaptionFacts,
): CaptionLine[] {
  const fact = (text: string | null | undefined, style: Omit<Run, 'text'> = {}) => [
    { text: text || '', ...style },
  ];
  // A paint replaces the surface palette. The T1 scan remains visible beneath it.
  const background = paintTitle && surfaceColor !== 'mri' ? undefined : surfaceColor;
  const lines: CaptionLine[] = reference
    ? [[fact(reference, { strong: true })]]
    : [
        [
          fact(subject, { strong: true }),
          ...(drawnScale ? [fact(templateCopy(lang).drawn(decimal(drawnScale, 1, lang)))] : []),
        ],
        [
          atlas && atlasSwitchLabel(atlas, lang),
          circuitMap
            ? circuitMapName(circuitMap, lang)
            : background && t(lang, 'display').surfaceColors[background],
          highlights ? null : paintTitle,
          cortexSurface === 'pial'
            ? null
            : t(lang, 'display').cortexOn(t(lang, 'overlay').surfaces[cortexSurface]),
          detail && atlasSwitchLabel(detail, lang),
        ].map((text) => fact(text)),
      ];
  if (section) {
    const cuts = cutCopy(lang, section.mni === true);
    const line = [
      fact(cuts.sectionNames[section.plane]),
      fact(
        cuts.at(
          millimetres(
            section.exactOffset ?? section.offset,
            lang,
            section.exactOffset !== undefined,
          ),
        ),
      ),
    ];
    if (section.plane === 'oblique') {
      line.push(
        fact(`${cuts.tiltShort} ${decimal(section.tilt, 0, lang)}°`),
        fact(`${cuts.azimuthShort} ${decimal(section.azimuth, 0, lang, { signed: true })}°`),
      );
    }
    lines.push(line);
  } else if (view) {
    lines.push([fact(t(lang, 'viewport').namedView(t(lang, 'views')[view]))]);
  }
  if (!reference) {
    const changes = [
      exploded && t(lang, 'display').explode,
      removed && t(lang, 'dissection').hiddenCount(removed),
      cord && (lang === 'fr' ? copy.fr : copy.en).cord,
    ]
      .filter((text) => typeof text === 'string')
      .map((text) => fact(text));
    if (section || view) lines.at(-1)!.push(...changes);
    else lines.push(changes);
  }
  for (const { title, details } of shown) {
    lines.push([fact(title, { strong: true }), ...details.map((detail) => fact(detail))]);
  }
  if (selection) lines.push([fact(t(lang, 'viewport').snapshotSelected(selection))]);
  if (!reference) {
    for (const overlay of overlays) {
      lines.push([
        fact(overlay.title, { strong: true }),
        ...overlay.details.map((detail) => fact(detail)),
      ]);
    }
  }
  if (highlights && !reference) {
    lines.push([
      fact(highlights.title, { strong: true }),
      ...highlights.details.map((detail) => fact(detail)),
    ]);
  }
  return lines
    .map((line) => line.filter((runs) => runs.some((run) => run.text)))
    .filter((line) => line.length);
}

/** Facts packed greedily into lines no wider than `room`; returns each line's fact indices. */
export function packFacts(widths: readonly number[], separator: number, room: number): number[][] {
  const lines: number[][] = [];
  let used = 0;
  widths.forEach((width, index) => {
    const line = lines.at(-1);
    if (line && used + separator + width <= room) {
      line.push(index);
      used += separator + width;
    } else {
      lines.push([index]);
      used = width;
    }
  });
  return lines;
}

/** The longest start of `text` that, with an ellipsis, measures within `width`. */
export function ellipsize(text: string, width: number, measure: (text: string) => number): string {
  if (measure(text) <= width) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(text.slice(0, mid).trimEnd() + ELLIPSIS) <= width) low = mid;
    else high = mid - 1;
  }
  return low ? text.slice(0, low).trimEnd() + ELLIPSIS : ELLIPSIS;
}

interface Palette {
  ink: string;
  halo: string;
  haloCore: string;
}

/** Everything `annotateSnapshot` draws, in CSS pixels of the cropped stage. */
export interface SnapshotPlan extends Markings {
  width: number;
  height: number;
  caption: CaptionLine[];
  font: string;
  palette: Palette;
}

type Context = CanvasRenderingContext2D;

const fontOf = ({
  weight = 400,
  size,
  family,
}: {
  weight?: number;
  size: number;
  family: string;
}) => `${weight} ${size}px ${family}`;

/** Ink with the markings' dark rim and halo (the orientation letters' text stroke and shadows). */
function haloText(
  ctx: Context,
  text: string,
  x: number,
  y: number,
  { ink, halo, haloCore }: Palette,
  ratio: number,
) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = haloCore;
  for (const [blur, color] of [
    [8, halo],
    [4, haloCore],
    [2, haloCore],
    [1, haloCore],
  ] as const) {
    // Shadows ignore the transform, so the blur is given in export pixels.
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * ratio;
    ctx.strokeText(text, x, y);
  }
  ctx.shadowColor = 'transparent';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function runFont(run: Run, family: string, size: number) {
  return fontOf({ weight: run.strong ? 600 : 400, size, family });
}

function runsWidth(ctx: Context, runs: readonly Run[], family: string, size: number) {
  return runs.reduce((total, run) => {
    ctx.font = runFont(run, family, size);
    return total + ctx.measureText(run.text).width;
  }, 0);
}

/** Shorten a line's runs from the end until they fit. */
function fitRuns(ctx: Context, runs: readonly Run[], family: string, size: number, width: number) {
  const kept: Run[] = [];
  let used = 0;
  for (const run of runs) {
    ctx.font = runFont(run, family, size);
    const room = width - used;
    const measure = (text: string) => ctx.measureText(text).width;
    if (measure(run.text) <= room) {
      kept.push(run);
      used += measure(run.text);
      continue;
    }
    kept.push({ ...run, text: ellipsize(run.text, room, measure) });
    break;
  }
  return kept;
}

function drawRuns(
  ctx: Context,
  runs: readonly Run[],
  x: number,
  y: number,
  family: string,
  size: number,
  palette: Palette,
  ratio: number,
) {
  let cursor = x;
  for (const run of runs) {
    ctx.font = runFont(run, family, size);
    haloText(ctx, run.text, cursor, y, palette, ratio);
    cursor += ctx.measureText(run.text).width;
  }
}

function drawScaleBar(
  ctx: Context,
  { pixels, label }: { pixels: number; label: string },
  x: number,
  y: number,
  family: string,
  palette: Palette,
  ratio: number,
) {
  const { scaleGap } = SNAPSHOT_LAYOUT;
  // The rule is a 6px bracket open at the top, its foot a pixel below the line's centre.
  const foot = Math.round(y + 3) - 0.5;
  const left = Math.round(x) + 0.5;
  const right = left + Math.round(pixels) - 1;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, foot - 6);
  ctx.lineTo(left, foot);
  ctx.lineTo(right, foot);
  ctx.lineTo(right, foot - 6);
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'square';
  ctx.strokeStyle = palette.haloCore;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.font = fontOf({ size: STAGE_TYPE, family });
  haloText(ctx, label, x + pixels + scaleGap, y, palette, ratio);
}

/** A stage label, redrawn where it stands: its leader and dot, each with the stage's rim, then its words. */
function drawLabel(
  ctx: Context,
  { dot, leader, leaderColor, lines }: LabelMark,
  palette: Palette,
  ratio: number,
) {
  ctx.save();
  if (leader) {
    ctx.beginPath();
    ctx.moveTo(dot.x, dot.y);
    ctx.lineTo(leader.x, leader.y);
    ctx.lineCap = 'round';
    ctx.strokeStyle = palette.haloCore;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = leaderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, 4, 0, 2 * Math.PI);
  ctx.fillStyle = palette.haloCore;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, 2.5, 0, 2 * Math.PI);
  ctx.fillStyle = dot.color;
  ctx.fill();
  ctx.restore();
  for (const line of lines) {
    ctx.font = line.font;
    haloText(ctx, line.text, line.x, line.y, { ...palette, ink: line.color }, ratio);
  }
}

/** A colour key, redrawn from its on-screen plate: the plate, its swatches and its words. */
function drawKey(ctx: Context, { box, fill, edge, swatches, texts, list }: KeyMark) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1, 4);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  const drawWords = (text: KeyMark['texts'][number]) => {
    ctx.font = text.font;
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, text.x, text.y);
  };
  const unclipped = list?.unclipped ?? 0;
  texts.slice(0, unclipped).forEach(drawWords);
  if (list) {
    ctx.beginPath();
    ctx.rect(list.box.x, list.box.y, list.box.width, list.box.height);
    ctx.clip();
  }
  for (const swatch of swatches) {
    if (swatch.ramp) {
      const ramp = ctx.createLinearGradient(swatch.x, 0, swatch.x + swatch.width, 0);
      swatch.ramp.forEach((color, at) => ramp.addColorStop(at / (swatch.ramp!.length - 1), color));
      ctx.fillStyle = ramp;
    } else if (swatch.sharedEdge) {
      const { x, y, width, height } = swatch;
      const half = ctx.createLinearGradient(x, y, x + width, y + height);
      half.addColorStop(0.5, swatch.color);
      half.addColorStop(0.5, 'transparent');
      ctx.fillStyle = half;
    } else ctx.fillStyle = swatch.color;
    if (swatch.casing) {
      const { fillStyle } = ctx;
      ctx.fillStyle = swatch.casing;
      ctx.fillRect(swatch.x - 1, swatch.y - 1, swatch.width + 2, swatch.height + 2);
      ctx.fillStyle = fillStyle;
    }
    ctx.beginPath();
    ctx.roundRect(swatch.x, swatch.y, swatch.width, swatch.height, swatch.radius);
    ctx.fill();
    if (swatch.sharedEdge) {
      ctx.beginPath();
      ctx.roundRect(
        swatch.x + 0.5,
        swatch.y + 0.5,
        swatch.width - 1,
        swatch.height - 1,
        Math.max(0, swatch.radius - 0.5),
      );
      ctx.strokeStyle = swatch.sharedEdge;
      ctx.stroke();
    }
  }
  texts.slice(unclipped).forEach(drawWords);
  ctx.restore();
}

const meet = (a: Rect, b: Rect) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);

/** A label under the image's own chrome (not where the screen's stands) is placed again round its dot. */
export function settleLabels(
  labels: readonly LabelMark[],
  chrome: readonly Rect[],
  bounds: Rect,
): LabelMark[] {
  const clear = (box: Rect) => !chrome.some((other) => meet(box, other));
  const taken = labels.filter((label) => clear(label.box)).map((label) => label.box);
  return labels.map((label) => {
    if (clear(label.box)) return label;
    const { width, height } = label.box;
    const [placement] = placeLabels([{ point: label.dot, sizes: [{ width, height }] }], bounds, [
      ...chrome,
      ...taken,
    ]);
    const { box, leader } = placement!;
    taken.push(box);
    const [dx, dy] = [box.x - label.box.x, box.y - label.box.y];
    return {
      ...label,
      box,
      leader: leader ? leaderEnd(label.dot, box) : null,
      lines: label.lines.map((line) => ({ ...line, x: line.x + dx, y: line.y + dy })),
    };
  });
}

/**
 * Write the stage's markings onto a captured frame, in place. Everything in `plan` is in CSS
 * pixels of the cropped stage; `ratio` is the frame's pixels per CSS pixel. Only marks are
 * drawn: the rendered anatomy under them is not resampled or filtered.
 */
export function annotateSnapshot(
  canvas: HTMLCanvasElement,
  plan: SnapshotPlan & { ratio: number },
): HTMLCanvasElement {
  const { ratio, width, height, letters, labels, names, caption, scale, keys, font, palette } =
    plan;
  const { gutter, line, letterGap } = SNAPSHOT_LAYOUT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The snapshot canvas has no 2D context.');
  ctx.save();
  ctx.scale(ratio, ratio);
  ctx.textBaseline = 'middle';

  // The image's own chrome, laid out first: the labels keep clear of it, as on screen.
  const chrome: Rect[] = keys.map((key) => key.box);
  const lineBox = (x: number, y: number, w: number) => ({
    x,
    y: y - line / 2,
    width: w,
    height: line,
  });

  ctx.font = fontOf({ weight: 600, size: STAGE_TYPE, family: font });
  for (const letter of letters) {
    const w = ctx.measureText(letter.text).width;
    chrome.push(lineBox(letter.x - w / 2, letter.y, w));
  }

  // The caption keeps to the left of the top letter, so the two never touch.
  const top = letters.find((letter) => letter.edge === 'top');
  const room =
    (top ? top.x - ctx.measureText(top.text).width / 2 - letterGap : width - gutter) - gutter;
  const layoutCaption = (available: number, firstY: number) => {
    const rows: { runs: Run[]; size: number; y: number; box: Rect }[] = [];
    let y = firstY;
    let widestFact = 0;
    caption.forEach((facts, index) => {
      const size = index === 0 ? STAGE_TYPE : 12;
      const separator = runsWidth(ctx, [{ text: SEPARATOR }], font, size);
      const widths = facts.map((runs) => runsWidth(ctx, runs, font, size));
      widestFact = Math.max(widestFact, ...widths);
      for (const row of packFacts(widths, separator, available)) {
        const runs = row.flatMap((fact, at) =>
          at ? [{ text: SEPARATOR }, ...facts[fact]!] : facts[fact]!,
        );
        const tooWide = runsWidth(ctx, runs, font, size) > available;
        const fitted = tooWide ? fitRuns(ctx, runs, font, size, available) : runs;
        rows.push({
          runs: fitted,
          size,
          y,
          box: lineBox(gutter, y, runsWidth(ctx, fitted, font, size)),
        });
        y += line;
      }
    });
    return { rows, widestFact };
  };

  let layout = layoutCaption(room, gutter + line / 2);
  // A key can push the top letter so far left that only an ellipsis fits beside it.
  // Use the space below the keys when the complete caption clears the other marks.
  if (
    keys.length &&
    top &&
    layout.widestFact > room &&
    layout.widestFact <= room + width / 2 - top.x
  ) {
    const below = Math.max(...keys.map((key) => key.box.y + key.box.height)) + line;
    const alternative = layoutCaption(width - 2 * gutter, below);
    const bottom = height - gutter - line;
    if (
      alternative.rows.every(
        ({ box }) => box.y + box.height <= bottom && chrome.every((mark) => !meet(box, mark)),
      )
    )
      layout = alternative;
  }
  const { rows } = layout;
  chrome.push(...rows.map((row) => row.box));

  // The scale bar on the bottom line, at the right.
  ctx.font = fontOf({ size: STAGE_TYPE, family: font });
  const scaleWidth = scale
    ? scale.pixels + SNAPSHOT_LAYOUT.scaleGap + ctx.measureText(scale.label).width
    : 0;
  const scaleSpot = { x: width - gutter - scaleWidth, y: height - gutter - line / 2 };
  if (scale) chrome.push(lineBox(scaleSpot.x, scaleSpot.y, scaleWidth));

  ctx.textAlign = 'left';
  for (const label of settleLabels(labels, chrome, { x: 0, y: 0, width, height })) {
    drawLabel(ctx, label, palette, ratio);
  }

  // A visual area's name stands on its area: one the image's own chrome would cover is left out, as
  // the stage leaves it out under its own.
  ctx.textAlign = 'center';
  for (const { box, text, color, font: face } of names) {
    if (chrome.some((other) => meet(box, other))) continue;
    ctx.font = face;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    haloText(ctx, text, x, y, { ...palette, ink: color }, ratio);
  }

  ctx.textAlign = 'center';
  ctx.font = fontOf({ weight: 600, size: STAGE_TYPE, family: font });
  for (const letter of letters) haloText(ctx, letter.text, letter.x, letter.y, palette, ratio);
  ctx.textAlign = 'left';

  for (const row of rows) drawRuns(ctx, row.runs, gutter, row.y, font, row.size, palette, ratio);

  for (const key of keys) drawKey(ctx, key);

  if (scale) drawScaleBar(ctx, scale, scaleSpot.x, scaleSpot.y, font, palette, ratio);
  ctx.restore();
  return canvas;
}

/** Every face and weight the annotations use, loaded for exactly the words they will draw. */
export function snapshotFonts(plan: SnapshotPlan) {
  const words = [
    ...plan.letters.map((letter) => letter.text),
    plan.scale?.label ?? '',
    SEPARATOR,
    ...plan.caption.flat(2).map((run) => run.text),
    ...plan.keys.flatMap((key) => key.texts.map((text) => text.text)),
    ...plan.labels.flatMap((label) => label.lines.map((line) => line.text)),
    ...plan.names.map((name) => name.text),
  ].join(' ');
  const faces = [
    fontOf({ weight: 400, size: 12, family: plan.font }),
    fontOf({ weight: 400, size: STAGE_TYPE, family: plan.font }),
    fontOf({ weight: 600, size: STAGE_TYPE, family: plan.font }),
    ...new Set([
      ...plan.keys.flatMap((key) => key.texts.map((text) => text.font)),
      ...plan.labels.flatMap((label) => label.lines.map((line) => line.font)),
      ...plan.names.map((name) => name.font),
    ]),
  ];
  return Promise.all(faces.map((face) => document.fonts.load(face, words)));
}

/** The stage the snapshot is taken of. */
export interface SnapshotStage {
  /** The stage host, `<main id="viewport">`. */
  host: HTMLElement;
  stage: Pick<StageLayout, 'visibleRect' | 'keyInset' | 'dockTall'>;
  /** The stage keys (`bind:this` on `StageKeys`). */
  keys: StageKeysModel;
  engine: Pick<Engine, 'captureSnapshot'> & { camera: Pick<EngineCamera, 'viewHeld'> };
}

/** What the caption says, as the session holds it. */
export interface SnapshotSubject extends DrawnFacts {
  lang: Language;
  /** The manifest's anatomy entry, which names the subject. */
  anatomy: Parameters<typeof subjectName>[0];
  /** The size the brain is drawn at, where it is not its own. */
  drawnScale?: number | undefined;
  circuitMap?: CircuitMap;
  cortexSurface: CortexSurface;
  /** The masthead offers an internal anatomy choice (more than one detail level). */
  offersDetail: boolean;
  view: ViewName | null;
  /** The tract reference's label while it is shown alone (`isIndependentTractReference`), else null. */
  reference: string | null;
  /** The open section, or null. */
  section: SnapshotSection | null;
  /** The selected region, named with its side, or null. */
  selection: string | null;
  /** The circuit, tracts, coordinate or lesion on the stage. */
  shown?: StageFacts;
  /** The reader’s own maps on the stage, the one on top first. */
  overlays?: CaptionFacts['overlays'];
}

/** The markings plan and caption for the visible stage, measured now. */
export function snapshotPlan(
  { host, stage, keys, engine }: SnapshotStage,
  subject: SnapshotSubject,
): { crop: Rect; plan: SnapshotPlan } {
  const rect = stage.visibleRect;
  if (!rect) throw new Error('The stage has not been laid out yet.');
  const { lang, reference } = subject;
  const plates = keys.model();
  const caption = snapshotCaption(lang, {
    subject: subjectName(subject.anatomy, lang),
    drawnScale: subject.drawnScale,
    atlas: subject.atlas,
    surfaceColor: subject.surfaceColor,
    paintTitle: plates.find((plate) => plate.name === 'paint')?.title,
    circuitMap: subject.circuitMap,
    cortexSurface: subject.cortexSurface,
    detail: subject.offersDetail ? subject.detail : null,
    exploded: subject.exploded,
    removed: subject.removed,
    cord: subject.cord,
    reference,
    view: engine.camera.viewHeld ? subject.view : null,
    section: reference ? null : subject.section,
    selection: subject.selection,
    ...(subject.shown && { shown: onStage(lang, subject.shown) }),
    overlays: subject.overlays,
    // Read from the key the image draws, so the caption names the regions it does.
    highlights: highlightCaption(plates, lang),
  });
  const tokens = getComputedStyle(host);
  const token = (name: string) => tokens.getPropertyValue(name).trim();
  const crop = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  return {
    crop,
    plan: {
      ...snapshotMarkings(host, crop, { stage, keys }),
      width: crop.width,
      height: crop.height,
      caption,
      font: token('--font-ui'),
      palette: {
        ink: token('--overlay-ink'),
        halo: token('--overlay-halo'),
        haloCore: token('--overlay-halo-core'),
      },
    },
  };
}

/** Capture the anatomy and its markings together, then load the fonts to annotate that frame. */
export async function snapshotImage(
  scene: SnapshotStage,
  subject: SnapshotSubject,
  options: SnapshotOptions = {},
): Promise<HTMLCanvasElement> {
  const { crop, plan } = snapshotPlan(scene, subject);
  const { canvas, ratio } = scene.engine.captureSnapshot(crop, options);
  await snapshotFonts(plan);
  return annotateSnapshot(canvas, { ...plan, ratio });
}

/** The annotated frame as a PNG. */
export async function snapshotPng(
  scene: SnapshotStage,
  subject: SnapshotSubject,
  options: SnapshotOptions,
): Promise<Blob> {
  return pngOf(await snapshotImage(scene, subject, options));
}

function pngOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The snapshot could not be encoded.'))),
      'image/png',
    ),
  );
}

/** What a save reports through: its failure notice, or the notice naming the file it saved. */
export interface SnapshotPorts extends Pick<SceneCommands, 'fail'> {
  notify: (notice: Notice | null) => void;
}

async function save(
  scene: SnapshotStage,
  subject: SnapshotSubject,
  ports: SnapshotPorts,
  options: SnapshotOptions,
) {
  // Named for what it shows, so a set of saves tells itself apart: atlas, the view while the camera
  // holds it (as the caption names it), then the cut's plane.
  const view = scene.engine.camera.viewHeld ? subject.view : null;
  const parts = ['planum', subject.atlas ?? 'brain', view, subject.section?.plane];
  const file = `${[...new Set(parts.filter(Boolean))].join('-')}.png`;
  downloadBlob(await snapshotPng(scene, subject, options), file);
  // A download leaves no trace on the page, so the notice shows the file's name (and the announcer says it).
  // Cleared first: the same file saved again is news again, which an unchanged notice would not say.
  ports.notify(null);
  await tick();
  ports.notify({ kind: 'info', text: t(subject.lang, 'viewport').snapshotSaved(file) });
}

let saving: Promise<void> | null = null;

/**
 * Download the visible stage as `planum-<atlas>-<view>[-<plane>].png` and say so. A failure is the scene commands'
 * `snapshot` notice, or `snapshotSize`, which says why, for a size the device cannot draw. While one is being
 * made, asking again joins it rather than saving twice.
 */
export function saveSnapshot(
  scene: SnapshotStage,
  subject: SnapshotSubject,
  ports: SnapshotPorts,
  options: SnapshotOptions = {},
): Promise<void> {
  saving ??= save(scene, subject, ports, options)
    .catch((error: unknown) =>
      ports.fail(codeOf(error) === 'snapshot-too-large' ? 'snapshotSize' : 'snapshot', error),
    )
    .finally(() => {
      saving = null;
    });
  return saving;
}
