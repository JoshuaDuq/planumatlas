/** Minimum widths for side-by-side Linked MRI and the live 3D stage, in CSS pixels. */
export const DOCK_MIN = 240;
export const STAGE_MIN = 360;

export function hasMriDockRoom(): boolean {
  const railWidth = document.getElementById('workspace-panel')?.getBoundingClientRect().width ?? 0;
  return innerWidth - railWidth >= DOCK_MIN + STAGE_MIN;
}
