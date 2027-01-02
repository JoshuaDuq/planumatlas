import { tractCatalog } from '../lib/core/diffusion/catalogs.ts';
import type { StageFacts } from '../lib/core/panels/on-stage.ts';
import type { World } from './application.svelte.ts';

/** What the stage shows besides its regions and paints, read as it stands now. */
export function stageFacts({ engine, view, circuits, lesion }: World): StageFacts {
  const { explorer, lesson, referenceAnatomy } = view.current;
  const { tracts, model } = engine;
  const drawn = new Set(
    tracts.streamlinesVisible
      ? tracts.snapshot().flatMap(({ visible, catalogId }) => (visible ? [catalogId] : []))
      : [],
  );
  return {
    circuit:
      explorer === 'circuits' && lesson.circuit
        ? { circuit: circuits.get(lesson.circuit), step: lesson.route ? null : lesson.step }
        : null,
    bundles: tractCatalog(referenceAnatomy).bundles.filter(({ id }) => drawn.has(id)),
    sphere: engine.lesion.drawn ? lesion.sphere : null,
    coordinate: lesion.coordinate,
    spaces: model.manifest.coordinate_spaces,
  };
}
