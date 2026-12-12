/**
 * TractSeg's bundles that Planum's catalog names (data/diffusion-cdmd.yaml), by TractSeg's name:
 * the catalog id, and the stem of the bundle's file.
 */
const sides = (tractseg: string, id: string) =>
  (['left', 'right'] as const).map((side) => [`${tractseg}_${side}`, `${id}-${side}`] as const);
export const TRACTSEG_BUNDLES: ReadonlyMap<string, string> = new Map([
  ...sides('AF', 'af'),
  ...sides('CST', 'cst'),
  ...sides('CG', 'cg'),
  ...sides('UF', 'uf'),
  ...sides('IFO', 'ifof'),
  ...sides('ILF', 'ilf'),
  ['CC', 'cc-1'],
  ...sides('SLF_I', 'slf1'),
  ...sides('SLF_II', 'slf2'),
  ...sides('SLF_III', 'slf3'),
  ...Array.from({ length: 7 }, (_, index) => [`CC_${index + 1}`, `callosum-${index + 1}`] as const),
  ['MCP', 'mcp'],
  ...sides('ICP', 'icp'),
  ...sides('ATR', 'atr'),
]);
