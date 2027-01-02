<script lang="ts">
  import './layout.css';
  import { setContext } from 'svelte';
  import { getApp } from './application.svelte.ts';
  import { LINK_TRACTS, notLoadedNotice } from '../lib/controller/links.ts';
  import { UNSTATED } from '../lib/core/coordinates/spaces.ts';
  import { withEmbed } from '../lib/core/embed.ts';
  import { t } from '../lib/core/i18n/index.ts';
  import { subjectName } from '../lib/core/panels/header.ts';
  import { onStage } from '../lib/core/panels/on-stage.ts';
  import { modelUsable } from '../lib/core/state/session.ts';
  import { decodeState } from '../lib/core/state/url-state.ts';
  import { startLanguage } from '../lib/state/language.svelte.ts';
  import { PREF_KEYS, readPref } from '../lib/state/prefs.ts';
  import type { Language, SessionState } from '../lib/types/index.ts';
  import Tooltip from '../lib/ui/Tooltip.svelte';
  import { FeedbackDraft } from '../features/colophon/FeedbackForm.svelte';
  import EmbedLine from '../features/embed/EmbedLine.svelte';
  import EmbedPoster from '../features/embed/EmbedPoster.svelte';
  import StageStatus from '../features/stage/StageStatus.svelte';
  import { drawBundles } from '../features/tracts/draw-bundles.ts';
  import MastheadRegion from './regions/MastheadRegion.svelte';
  import PanelsRegion from './regions/PanelsRegion.svelte';
  import StageRegion from './regions/StageRegion.svelte';
  import StatusRegion from './regions/StatusRegion.svelte';
  import { stageFacts } from './stage-facts.ts';

  // The status and language follow the app (`shellOptions`); a bare shell starts loading, in the
  // language the head script of index.html already put on <html>.
  let {
    status = 'loading',
    lang = startLanguage(
      decodeState(location.hash).state.lang,
      readPref(PREF_KEYS.language),
      navigator.languages,
    ),
  }: {
    status?: SessionState['status'];
    lang?: Language;
  } = $props();

  const app = getApp();
  setContext(FeedbackDraft, new FeedbackDraft());
  const { embed } = app;

  let stage = $state<StageRegion>();
  let masthead = $state<MastheadRegion>();
  let choosing = $state(false);

  // `#app` is the mount point and the grid, so the status goes on it.
  $effect(() => {
    const root = document.getElementById('app')!;
    root.dataset.status = status;
    root.toggleAttribute('data-embed', embed !== null);
  });

  // A frame mounts no panels, tour or shortcuts sheet: what they would show is not shown.
  $effect(() => {
    if (!embed) return;
    const none = () => {};
    return app.registerPorts({
      showDetail: none,
      showDetailInPlace: none,
      showList: none,
      revealOnSelect: none,
      lowerSheet: none,
      readingPlace: () => null,
      markReadingPlace: none,
      restoreReadingPlace: none,
      back: none,
      focusSearch: none,
      walkTree: none,
      toggleShortcuts: none,
      startGuide: none,
      openFunction: none,
      openDeficit: none,
      openLessonMri: none,
      openLessonStep: none,
      async showTracts(ids) {
        const { engine, commands } = app.world!;
        try {
          await commands.download(() => drawBundles(engine.tracts, ids));
        } catch (error) {
          console.error(error);
          const notice = notLoadedNotice(error, ['tracts'], app.session.state.lang);
          app.session.notify({ ...notice, key: LINK_TRACTS });
        }
        tractsDrawn += 1;
      },
    });
  });
  /** The engine's bundles are not reactive; a frame draws only its link's, once. */
  let tractsDrawn = $state(0);

  /** The address of the view on screen, written now rather than after the link writer's delay. */
  function currentLink() {
    const { world } = app;
    if (world && !world.link.held) world.links.write();
    return location.href;
  }

  /** The link the frame was last given, in the address bar until it is applied. */
  let given = $state.raw(location.href);
  /** Open in Planum: the view on screen, or the link as given while a part of it did not load. */
  const viewHref = () =>
    withEmbed(app.session.state.notice?.kind === 'error' ? given : currentLink(), false);

  /**
   * What an embedded stage's line names: what is on it, a region the reader picked, the subject. A
   * notice stands in place of all but the region: the frame has no panel to show it.
   */
  const embedded = $derived.by(() => {
    const { world } = app;
    const { notice } = app.session.state;
    if (!world)
      return { notice, names: [subjectName(embed?.subject, app.language.current)].filter(Boolean) };
    const current = world.view.current;
    const region = current.selectedRegion;
    const picked = region
      ? [
          `${world.catalog.label(region.id).name}, ${t(current.lang, 'sides').words[region.hemisphere]}`,
        ]
      : [];
    if (notice) return { notice, names: picked };
    void tractsDrawn;
    const stageNames = onStage(current.lang, stageFacts(world)).map(({ title, details }) =>
      details.length ? `${title}: ${details.join('; ')}` : title,
    );
    const subject = subjectName(world.engine.model.manifest.anatomy, current.lang);
    return { notice, names: [...stageNames, ...picked, subject] };
  });

  /** Where the maps on the stage come from, which no notice replaces: an image both slots hold, once. */
  const sources = $derived.by(() => {
    const unstated = new Map<number, boolean>();
    for (const { image, space } of app.world?.userMap.drawnMaps ?? [])
      if (image !== null) unstated.set(image, unstated.get(image) || space === UNSTATED);
    return [...unstated].map(([image, unstated]) => ({ image, unstated }));
  });

  // Asked once, as the masthead does.
  const fullscreenAvailable = document.fullscreenEnabled;
</script>

<svelte:window onhashchange={() => (given = location.href)} />
<!-- One tooltip for every `data-tooltip` on the page. -->
<Tooltip />
{#if embed}
  <StageRegion bind:this={stage}>
    {#if embed.invited || app.failure}
      <StageStatus
        {status}
        {lang}
        progress={app.session.state.progress ?? undefined}
        failure={app.failure}
      />
    {:else}
      <EmbedPoster
        {lang}
        link={decodeState(new URL(given).hash).state}
        onLoad={() => {
          embed.invite();
          // The control goes with the poster; the stage keeps focus for the keys.
          document.getElementById('viewport')!.focus();
        }}
      />
    {/if}
  </StageRegion>
  <EmbedLine
    {lang}
    notice={embedded.notice}
    names={embedded.names}
    {sources}
    {viewHref}
    fullscreen={fullscreenAvailable
      ? {
          active: stage?.isFullscreen() ?? false,
          ready: modelUsable(status),
          toggle: () => stage!.toggleFullscreen(),
        }
      : null}
  />
{:else}
  <MastheadRegion
    bind:this={masthead}
    bind:choosing
    {lang}
    isFullscreen={() => stage?.isFullscreen() ?? false}
    onFullscreen={() => stage!.toggleFullscreen()}
    onSnapshot={(scale) => stage!.saveImage(scale)}
    onCopyImage={() => stage!.imagePng()}
  />
  <PanelsRegion {lang} />
  <StageRegion bind:this={stage}>
    <StageStatus
      {status}
      {lang}
      progress={app.session.state.progress ?? undefined}
      failure={app.failure}
    />
  </StageRegion>
  <StatusRegion {lang} {choosing} onProvenance={(event) => masthead!.openProvenance(event)} />
{/if}
