const restored = new WeakMap<EventTarget, number>();
let stage = 0;
let changes = $state(0);

function count(event: Event): void {
  if (event.type === 'contextrestored')
    restored.set(event.target!, (restored.get(event.target!) ?? 0) + 1);
  else stage += 1;
  changes += 1;
}
// Neither event bubbles. Listening for good, so that a canvas in a closed dialog is counted too.
for (const type of ['contextrestored', 'webglcontextrestored'])
  document.addEventListener(type, count, true);

/**
 * Changes each time the browser gives this canvas back blank, after a reset of its graphics process.
 * An effect that reads it draws the canvas again. The stage's own return counts for every canvas:
 * some browsers have no event for a 2D one.
 */
export function canvasRestores(canvas: HTMLCanvasElement): string {
  void changes;
  return `${stage}/${restored.get(canvas) ?? 0}`;
}
