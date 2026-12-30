import { createLinkWriter } from '../core/state/link-writer.ts';
import type { Engine } from '../engine/api.ts';
import type { HighlightsStore } from './highlights.svelte.ts';
import type { LesionStore } from './lesion.svelte.ts';
import type { sectionRequest } from './section-request.svelte.ts';
import type { StrokeCasesStore } from './stroke-cases.svelte.ts';
import type { UserMapStore } from './user-map.svelte.ts';
import type { ViewStore } from './view.svelte.ts';

/**
 * Writes the link once the scene settles: 250 ms after a view
 * change, and when the camera settles. The engine's `cameraSettled` comes 250 ms after a reader's
 * move ends, so that move writes the link ~250 ms after rest; an application
 * move reports it at once, so its link is written when the move starts and again after it rests.
 * `write` is the caller's; hold and release are the link restore's (`createLinkWriter`). It stops
 * with the component that created it.
 */
export function createLink({
  engine,
  view,
  lesion,
  strokeCases,
  donorSections,
  highlights,
  userMap,
  write,
}: {
  engine: Pick<Engine, 'on'>;
  view: ViewStore;
  /** The placed lesion, which the link carries beside the view. */
  lesion: Pick<LesionStore, 'sphere' | 'mode' | 'selectedTract' | 'coordinate'>;
  /** The stroke cases on the stage, which the link carries too. */
  strokeCases: Pick<StrokeCasesStore, 'chosen'>;
  /** The open brainstem section, which the link carries too. */
  donorSections?: Pick<typeof sectionRequest, 'shown'>;
  /** The reader's highlights, which the link carries too. */
  highlights?: Pick<HighlightsStore, 'list'>;
  /** The overlays, of which the link carries the NeuroVault images. */
  userMap?: Pick<UserMapStore, 'linked'>;
  write: () => void;
}) {
  const writer = createLinkWriter(write);
  $effect(() => engine.on('cameraSettled', () => writer.schedule(0)));
  // The ticked tracts are the engine's, not the view's.
  $effect(() => engine.on('tractsVisibility', () => writer.schedule()));
  $effect(() => {
    // The view and the lesion are this effect's whole input; the writer ignores their values.
    void view.current;
    void lesion.sphere;
    void lesion.mode;
    void lesion.selectedTract;
    void lesion.coordinate;
    void strokeCases.chosen;
    void donorSections?.shown;
    void highlights?.list;
    void userMap?.linked;
    writer.schedule();
    return writer.cancel;
  });
  return writer;
}

export type LinkStore = ReturnType<typeof createLink>;
