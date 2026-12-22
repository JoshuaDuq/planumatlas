import type { EngineTracts } from '../../lib/engine/api.ts';

/** Draw exactly the catalog's bundles `ids`, with the tab's first load and the missing ones. */
export async function drawBundles(tracts: EngineTracts, ids: readonly string[]): Promise<void> {
  await tracts.setActive(true);
  for (const id of ids) if (!tracts.hasBundle(id)) await tracts.loadBundle(id);
  const wanted = new Set(ids);
  for (const bundle of tracts.snapshot()) {
    // Hiding one bundle can let an earlier hidden one go (DIFF-41).
    if (tracts.hasBundle(bundle.id)) tracts.setVisible(bundle.id, wanted.has(bundle.catalogId));
  }
}
