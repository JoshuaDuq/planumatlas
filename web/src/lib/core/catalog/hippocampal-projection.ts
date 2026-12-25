/**
 * Cortical areas an atlas projects onto the medial wall over the hippocampus, where the pial surface
 * is not theirs. FreeSurfer measures no thickness there, except under the left dentate gyrus, drawn on
 * the parahippocampal gyrus; the viewer gives no size, network, territory or function either
 * (docs/features/cortical-atlases.md, Limitations).
 */
export const HIPPOCAMPAL_PROJECTIONS: ReadonlySet<string> = new Set([
  'hcp-mmp:left:120',
  'hcp-mmp:right:120',
  'julich:left:23',
  'julich:left:24',
  'julich:left:26',
  'julich:left:27',
  'julich:right:23',
  'julich:right:24',
  'julich:right:26',
  'julich:right:27',
  'julich:right:64',
]);
