import type { Edges, Letter } from './stage.ts';
import { type Plane, PLANES, type Section } from './section.ts';

const ENDS: [Letter, Letter][] = [
  ['L', 'R'],
  ['P', 'A'],
  ['I', 'S'],
];

/** The anatomical direction at each edge of a section. */
export function sectionEdges(plane: Plane): Edges {
  const { across, up } = PLANES[plane];
  const [left, right] = across[1] > 0 ? ENDS[across[0]]! : ENDS[across[0]]!.toReversed();
  const [bottom, top] = ENDS[up[0]]!;
  return { left: [left!], right: [right!], bottom: [bottom], top: [top] };
}

/** The directions the slider moves toward, at its two ends. */
export const sliderEnds = (plane: Plane) => ENDS[PLANES[plane].normal]!;

/** The section, as large as the canvas holds. */
function fit(canvas: HTMLCanvasElement, columns: number, rows: number) {
  const scale = Math.min(canvas.width / columns, canvas.height / rows);
  return {
    scale,
    left: (canvas.width - columns * scale) / 2,
    top: (canvas.height - rows * scale) / 2,
  };
}

/** Room for a letter beside the section, in CSS pixels: above or below it, and at its sides. */
const LETTER = { high: 15, wide: 26 };
/** How far in from the top and the left of the canvas the letters stand, beside the section. */
export function lettersAt(canvas: HTMLCanvasElement, { across, up }: Section) {
  const { left, top } = fit(canvas, across[1] - across[0] + 1, up[1] - up[0] + 1);
  const ratio = canvas.width / canvas.clientWidth;
  const [down, along] = [top / ratio, left / ratio];
  // Without that room, they stand on the picture.
  return {
    top: down < LETTER.high ? 8 : down - LETTER.high,
    left: Math.max(0, along - LETTER.wide),
  };
}

/** The picture millimetres under a point of the page, or null beside the section. */
export function pointAt(
  canvas: HTMLCanvasElement,
  { across, up }: Section,
  clientX: number,
  clientY: number,
): [number, number] | null {
  const [columns, rows] = [across[1] - across[0] + 1, up[1] - up[0] + 1];
  const { scale, left, top } = fit(canvas, columns, rows);
  const box = canvas.getBoundingClientRect();
  const column = (((clientX - box.left) / box.width) * canvas.width - left) / scale;
  const row = (((clientY - box.top) / box.height) * canvas.height - top) / scale;
  if (column < 0 || row < 0 || column >= columns || row >= rows) return null;
  return [across[0] + column - 0.5, up[1] - row + 0.5];
}

/** Draws the scan, then each structure's cut and each tract's streamlines over it. */
export function drawSection(
  canvas: HTMLCanvasElement,
  { across, up }: Section,
  pixels: Uint8Array,
  cuts: {
    color: string;
    segments: ArrayLike<number>;
    dots: { x: number; y: number; color: string }[];
  }[],
  tapped: [number, number] | null,
) {
  const context = canvas.getContext('2d')!;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = canvas.clientWidth * ratio;
  canvas.height = canvas.clientHeight * ratio;
  const [columns, rows] = [across[1] - across[0] + 1, up[1] - up[0] + 1];

  const grey = new ImageData(columns, rows);
  pixels.forEach((value, index) => grey.data.set([value, value, value, 255], index * 4));
  const scan = new OffscreenCanvas(columns, rows);
  scan.getContext('2d')!.putImageData(grey, 0, 0);

  // Picture millimetres, y up, a pixel's centre on its whole number.
  const { scale, left, top } = fit(canvas, columns, rows);
  context.setTransform(scale, 0, 0, scale, left, top);
  context.imageSmoothingQuality = 'high';
  context.drawImage(scan, 0, 0);
  const x = (value: number) => value - across[0] + 0.5;
  const y = (value: number) => up[1] - value + 0.5;

  for (const { color, segments, dots } of cuts) {
    const inside = new Path2D();
    const outline = new Path2D();
    for (let i = 0; i < segments.length; i += 4) {
      const from = [x(segments[i]!), y(segments[i + 1]!)] as const;
      const to = [x(segments[i + 2]!), y(segments[i + 3]!)] as const;
      // Triangles from one corner to every segment wind around the inside alone.
      inside.moveTo(0, 0);
      inside.lineTo(...from);
      inside.lineTo(...to);
      inside.closePath();
      outline.moveTo(...from);
      outline.lineTo(...to);
    }
    context.fillStyle = context.strokeStyle = color;
    context.globalAlpha = 0.4;
    context.fill(inside);
    context.globalAlpha = 1;
    // Only inside the cut, so that the line does not widen a thin structure.
    context.save();
    context.clip(inside);
    context.lineWidth = (2 * ratio) / scale;
    context.lineCap = 'round';
    context.stroke(outline);
    context.restore();
    const radius = Math.max(0.5, (1.25 * ratio) / scale);
    for (const dot of dots) {
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(x(dot.x), y(dot.y), radius, 0, 2 * Math.PI);
      context.fill();
    }
  }
  if (tapped) {
    context.beginPath();
    context.arc(x(tapped[0]), y(tapped[1]), (5 * ratio) / scale, 0, 2 * Math.PI);
    context.lineWidth = (4 * ratio) / scale;
    context.strokeStyle = '#060709';
    context.stroke();
    context.lineWidth = (2 * ratio) / scale;
    context.strokeStyle = '#ffffff';
    context.stroke();
  }
}
