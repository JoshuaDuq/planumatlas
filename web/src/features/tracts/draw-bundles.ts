import type { EngineTracts } from '../../lib/engine/api.ts';

/** Draw exactly the catalog's bundles `ids`: they are the tab's first load, or join what it holds. */
export async function drawBundles(tracts: EngineTracts, ids: readonly string[]): Promise<void> {
  await tracts.setActive(true, ids);
  await tracts.loadBundles(ids.filter((id) => !tracts.hasBundle(id)));
  const wanted = new Set(ids);
  for (const bundle of tracts.snapshot()) {
    // Hiding one bundle can let an earlier hidden one go (DIFF-41).
    if (tracts.hasBundle(bundle.id)) tracts.setVisible(bundle.id, wanted.has(bundle.catalogId));
  }
}
