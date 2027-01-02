import type { Manifest } from '../../types/index.ts';

/** The manifest fields the comparison reads. */
export type ComparisonManifest = Pick<Manifest, 'regions' | 'anatomy' | 'atlases'> & {
  atlas_comparison?: Manifest['atlas_comparison'];
  atlas_comparisons?: Manifest['atlas_comparisons'];
  coordinate_spaces?: Manifest['coordinate_spaces'];
};

/** Each declaration identifies an independently measured pair on the same pial surface. */
export function comparisonDeclarations(manifest: ComparisonManifest) {
  return (
    manifest.atlas_comparisons ??
    (manifest.atlas_comparison
      ? [{ ...manifest.atlas_comparison, atlases: ['destrieux', 'hcp-mmp'] as const }]
      : [])
  );
}

/** The atlases a region of `atlas` is measured against, in the manifest's order, with each pair's file. */
export function comparisonPartners(manifest: ComparisonManifest, atlas: string | undefined) {
  return comparisonDeclarations(manifest).flatMap((declaration) =>
    atlas !== undefined && declaration.atlases.includes(atlas)
      ? [{ atlas: declaration.atlases.find((other) => other !== atlas)!, declaration }]
      : [],
  );
}

export function comparisonDeclaration(manifest: ComparisonManifest, atlases: readonly string[]) {
  return comparisonDeclarations(manifest).find(
    (entry) =>
      entry.atlases.length === atlases.length &&
      entry.atlases.every((atlas, index) => atlas === atlases[index]),
  );
}
