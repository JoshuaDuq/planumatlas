import type { LoadProgress, Manifest, OnProgress, SurfaceColor } from '../../types/index.ts';
import { FAMILY_ATLAS } from '../catalog/lobe-families.ts';
import { LOBE_ATLAS, groupsByLobe } from '../catalog/lobes.ts';
import { onceJudged } from '../assets/lost-file.svelte.ts';
import { failureKey, failureNotice } from '../i18n/errors.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';
import { clinicalLayers, showClinicalRegions } from './clinical-navigation.ts';
import type { ModelPort, SectionsPort } from './ports.ts';
import type { Session } from './session.ts';

/** Whether a subject publishes the spinal cord; a scan ending inside the medulla does not. */
export const publishesSpinalCord = (manifest: Pick<Manifest, 'supplemental_layers'>): boolean =>
  (manifest.supplemental_layers ?? []).some((layer) => layer.id === 'pam50');

/**
 * The atlas a colouring needs shown, were `atlas` the one on screen: CAB-NP and the lobe families are
 * defined on one atlas's areas, and lobes only on an atlas grouped by lobe, which any such atlas satisfies.
 */
export const requiredAtlas = (
  { cabNp }: Pick<ModelPort, 'cabNp'>,
  colour: SurfaceColor,
  atlas: string,
): string | null | undefined =>
  colour === 'cab-np'
    ? cabNp?.atlas
    : colour === 'lobe-regions'
      ? FAMILY_ATLAS
      : colour === 'lobe' && !groupsByLobe(atlas)
        ? LOBE_ATLAS
        : null;

type LayerField = 'atlas' | 'detail';

/**
 * The scene changes that wait on downloads: layer switches, surface colours and
 * drawing a set of regions. One intent token orders them: a command takes
 * `const current = begin()` and, after every await, stops once `current()` is
 * false, because a later command now owns the scene. Downloads report in the
 * status bar as the masthead's switches always have; failures become notices.
 */
export function createSceneCommands({
  model,
  sections,
  session,
  render,
}: {
  model: ModelPort;
  sections: SectionsPort;
  session: Pick<Session, 'assemble' | 'notify' | 'resolveNotice' | 'setSwitching' | 'endSwitching'>;
  render: () => void;
}) {
  let intent = 0;
  let withdrawPendingCut: (() => void) | undefined;

  /** A first cut requested for a sphere no longer on screen still has a download in flight. */
  function cancelPlacementCut() {
    const withdraw = withdrawPendingCut;
    withdrawPendingCut = undefined;
    withdraw?.();
  }
  const downloads = new Map<symbol, LoadProgress | null>();
  // The layer each switch through these commands last asked the model for, while it loads.
  const wanted: Record<LayerField, string | null> = { atlas: null, detail: null };

  function begin(): () => boolean {
    cancelPlacementCut();
    const mine = ++intent;
    return () => mine === intent && !model.disposed;
  }

  const lang = () => session.assemble({}).lang;

  /** A failure as an error notice; `retry` runs the command again, offered for a failed download. */
  function fail(operation: string, error: unknown, subject?: string, retry?: () => void) {
    console.error(error);
    onceJudged(error, () => {
      session.notify(failureNotice(error, lang(), operation, subject, retry));
      render();
    });
  }

  /** The command a failure named has now done what it failed to: its error goes, by whichever route. */
  function succeeded(operation: string, subject?: string) {
    session.resolveNotice(failureKey(operation, subject));
  }

  /** A failure is the reader's to hear only while its command still owns the scene. */
  function failIfCurrent(
    current: () => boolean,
    operation: string,
    error: unknown,
    subject?: string,
    retry?: () => void,
  ) {
    if (current()) fail(operation, error, subject, retry);
    else console.error(error);
  }

  /**
   * A masthead field's failure, keyed by the field (atlas, detail, colour) rather than its choice:
   * the field's next failure takes its place, and its next success, by any route, retires it.
   */
  function failChoice(
    current: () => boolean,
    field: LayerField | 'colour',
    error: unknown,
    [operation, subject]: [string, string],
    retry: () => void,
  ) {
    console.error(error);
    if (!current()) return;
    onceJudged(error, () => {
      if (!current()) return;
      session.notify({ ...failureNotice(error, lang(), operation, subject, retry), key: field });
      render();
    });
  }

  function showProgress() {
    let combined: LoadProgress | null = null;
    for (const progress of downloads.values()) {
      if (progress === null) continue;
      combined ??= { loaded: 0, total: 0 };
      combined.loaded += progress.loaded;
      combined.total += progress.total;
    }
    if (downloads.size) session.setSwitching(combined);
    else session.endSwitching();
    render();
  }

  async function download<T>(load: (onProgress: OnProgress) => Promise<T>): Promise<T> {
    const key = Symbol('download');
    downloads.set(key, null);
    showProgress();
    try {
      return await load((progress) => {
        if (!progress?.total) return;
        downloads.set(key, progress);
        showProgress();
      });
    } finally {
      downloads.delete(key);
      showProgress();
    }
  }

  /**
   * Asking for the layer on screen while another is loading re-asks the model
   * for it, so the older switch does not land later. Atlas and detail requests
   * can overlap, so each field tracks its own pending layer.
   */
  async function loadLayer(field: LayerField, id: string, current: () => boolean) {
    if (id === model.settings[field] && (wanted[field] ?? id) === id) return;
    wanted[field] = id;
    const apply = (progress?: OnProgress) =>
      field === 'atlas' ? model.setAtlas(id, progress) : model.setDetail(id, progress);
    try {
      await (model.hasLayer(id) ? apply() : download(apply));
    } finally {
      if (wanted[field] === id) wanted[field] = null;
    }
    if (current() && model.settings[field] !== id) {
      const label = field === 'atlas' ? 'Atlas' : 'Detail level';
      throw new Error(`${label} not applied: ${id}`);
    }
    if (model.settings[field] === id) session.resolveNotice(field);
  }

  const loadAtlas = (id: string, current: () => boolean) => loadLayer('atlas', id, current);
  const loadDetail = (id: string, current: () => boolean) => loadLayer('detail', id, current);

  const hasSpinalCord = () => publishesSpinalCord(model.manifest);

  // The model shares each download; asking first, with progress, is what puts it in the status bar.
  const envelopes = () =>
    model.envelopesLoaded ? null : download((progress) => model.ensureEnvelopes(progress));
  const supplementalLayer = (id: string) =>
    model.hasLayer(id) ? null : download((progress) => model.ensureSupplementalLayer(id, progress));

  /** Colour the surface, first showing the atlas a network colouring is defined on. */
  async function applySurfaceColor(value: SurfaceColor, current: () => boolean) {
    const atlas = requiredAtlas(model, value, model.settings.atlas);
    if (atlas) await loadAtlas(atlas, current);
    // The colour fits the shown atlas, but an older download could replace it with one it cannot use.
    else if (wanted.atlas && requiredAtlas(model, value, wanted.atlas))
      await loadAtlas(model.settings.atlas, current);
    if (!current()) return false;
    // Through the sections even when the colour is already shown, so an older colour still loading is overtaken.
    const colour = () => sections.setSurfaceColor(value, current);
    // The scan is a download of its own.
    if (value === 'mri' && value !== model.settings.surfaceColor) await download(colour);
    else await colour();
    if (model.settings.surfaceColor === value) session.resolveNotice('colour');
    return current();
  }

  /**
   * Draw another atlas's borders over the shown cortex, or none. Always asked, so a showing still
   * downloading is overtaken.
   */
  async function showAtlasBorders(atlas: string | null, current: () => boolean) {
    await model.setAtlasBorders(atlas);
    return current();
  }

  /** Show or hide the spinal cord; its first showing downloads it. */
  async function showSpinalCord(visible: boolean, current: () => boolean) {
    if (visible && !hasSpinalCord())
      throw new Error('This anatomy does not publish a spinal cord.');
    await (visible && model.spinalCordLoad !== 'ready'
      ? download((progress) => model.setSpinalCordVisible(true, progress))
      : model.setSpinalCordVisible(visible));
    if (visible && model.spinalCordLoad === 'ready') succeeded('cord');
    return current();
  }

  /**
   * Download the supplemental layers these regions lie in, which draw nothing and cannot be
   * selected until then. The cord's own regions stay hidden until the cord is shown.
   */
  async function loadSupplemental(ids: readonly (string | null)[], current: () => boolean) {
    const layers = new Set(
      ids.flatMap((id) => {
        const region = id === null ? null : model.regions.get(id)!;
        return region?.supplemental ? [region.atlas!] : [];
      }),
    );
    await Promise.all([...layers].map(supplementalLayer));
    return current();
  }

  /** The first cut downloads the tissue envelopes and the supplemental layers it caps. */
  async function prepareCut(current: () => boolean) {
    if (!sections.solidsReady) {
      await Promise.all([
        envelopes(),
        ...(model.manifest.supplemental_layers ?? []).map((layer) => supplementalLayer(layer.id)),
      ]);
    }
    return current();
  }

  async function cut(
    mode: Parameters<SectionsPort['setMode']>[0],
    current: () => boolean,
    { forPlacement = false } = {},
  ) {
    const withdraw = forPlacement
      ? () => {
          if (!sections.active)
            void sections.setMode('off').catch((error: unknown) => console.error(error));
        }
      : undefined;
    if (withdraw) withdrawPendingCut = withdraw;
    const setMode = async () => {
      try {
        await sections.setMode(mode);
      } finally {
        if (withdrawPendingCut === withdraw) withdrawPendingCut = undefined;
      }
    };
    try {
      if (mode === 'off' || sections.solidsReady) await setMode();
      else await Promise.all([prepareCut(current), download(setMode)]);
    } catch (error) {
      // Preparation can fail while the renderer is still waiting for a different asset.
      if (withdraw && withdrawPendingCut === withdraw) cancelPlacementCut();
      throw error;
    }
    if (mode !== 'off') session.resolveNotice('cut');
    return current();
  }

  /** Draw cited regions together on the layers that hold most of them, without a misleading cut. */
  async function revealRegions(ids: readonly string[], current: () => boolean) {
    const layers = clinicalLayers(model, ids);
    if (!ids.length) return current();
    await loadAtlas(layers.atlas ?? model.settings.atlas, current);
    if (!current()) return false;
    await loadDetail(layers.detail ?? model.settings.detail, current);
    if (!(await loadSupplemental(ids, current))) return false;
    await sections.setMode('off');
    if (!current()) return false;
    showClinicalRegions(model, ids);
    return true;
  }

  async function openRegion(id: string, current: () => boolean) {
    if (!(await revealRegions([id], current))) return false;
    if (model.regions.get(id)!.atlas === 'pam50' && !(await showSpinalCord(true, current))) {
      return false;
    }
    model.select(id);
    return true;
  }

  /**
   * A masthead choice clears earlier information. A successful switch clears
   * the field's error. The model drops any colouring the new atlas cannot carry. False once a later
   * command has taken over, or the layer failed.
   */
  async function chooseLayer(field: LayerField, id: string): Promise<boolean> {
    if (id === model.settings[field] && wanted[field] === null) return true;
    const current = begin();
    session.notify(null);
    try {
      await loadLayer(field, id, current);
    } catch (error) {
      failChoice(current, field, error, ['layer', atlasSwitchLabel(id, lang())], () => {
        void chooseLayer(field, id);
      });
      return false;
    }
    if (!current()) return false;
    render();
    return true;
  }

  /** The Atlas list's borders toggle: another atlas's borders over the shown one, or none. */
  async function chooseAtlasBorders(atlas: string | null) {
    const current = begin();
    session.notify(null);
    try {
      await showAtlasBorders(atlas, current);
    } catch (error) {
      failChoice(current, 'atlas', error, ['layer', atlasSwitchLabel(atlas!, lang())], () => {
        void chooseAtlasBorders(atlas);
      });
      return;
    }
    if (current()) render();
  }

  /**
   * The masthead's colour field; an atlas it switches to was named in the option. True once the colour
   * is shown and no later command has taken over.
   */
  async function chooseSurfaceColor(value: SurfaceColor, onApplied?: () => void): Promise<boolean> {
    const current = begin();
    session.notify(null);
    try {
      if (!(await applySurfaceColor(value, current))) return false;
    } catch (error) {
      const said = t(lang(), 'display').surfaceColors[value];
      failChoice(current, 'colour', error, ['colour', said], () => {
        void chooseSurfaceColor(value, onApplied);
      });
      return false;
    }
    if (model.settings.surfaceColor === value) onApplied?.();
    render();
    return true;
  }

  return {
    begin,
    cancelPlacementCut,
    fail,
    failIfCurrent,
    succeeded,
    download,
    loadAtlas,
    loadDetail,
    applySurfaceColor,
    showAtlasBorders,
    showSpinalCord,
    loadSupplemental,
    prepareCut,
    cut,
    revealRegions,
    openRegion,
    chooseAtlas: (id: string) => chooseLayer('atlas', id),
    chooseDetail: (id: string) => chooseLayer('detail', id),
    chooseSurfaceColor,
    chooseAtlasBorders,
  };
}

export type SceneCommands = ReturnType<typeof createSceneCommands>;
