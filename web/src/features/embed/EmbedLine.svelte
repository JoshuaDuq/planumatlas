<!--
  The one line under the stage of a frame in a course page (embed=1): what is on it (its circuit,
  tracts, coordinate or lesion, a region the reader picked, then the subject) or the standing notice in
  its place, each NeuroVault map's record, that it is not clinical anatomy, which never gives way, Full screen where the frame allows
  it, and Open in Planum: the same view, not embedded, in a tab of its own. The link is rewritten
  whenever it may be followed, so it carries the view as it stands then.
-->
<script lang="ts">
  import { withEmbed } from '../../lib/core/embed.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language, Notice } from '../../lib/types/index.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import IconButton, { iconGraphic } from '../../lib/ui/IconButton.svelte';

  interface Props {
    lang: Language;
    /** What the full viewer's panel would say, its action aside; the announcer speaks it. */
    notice: Notice | null;
    /**
     * The circuit, tracts, coordinate or lesion on the stage, the selected region and the subject; none
     * until the anatomy index has named the subject. Under a notice, the region alone.
     */
    names: string[];
    /** The NeuroVault images on the stage, and whether each one's template is a guess. */
    sources: { image: number; unstated: boolean }[];
    /**
     * The address of the view on screen, not embedded, written now unless a link is still being
     * applied. Asked only as the reader may follow the link, never to render it.
     */
    viewHref: () => string;
    /** The stage's full screen, where the frame allows it; null where it does not. */
    fullscreen: { active: boolean; ready: boolean; toggle: () => void } | null;
  }

  let { lang, notice, names, sources, viewHref, fullscreen }: Props = $props();

  const copy = $derived(t(lang, 'viewport'));
  const fullscreenLabel = $derived(fullscreen?.active ? copy.exitFullscreen : copy.fullscreen);

  let open: HTMLAnchorElement;
  // Rendered from the address as it stands, read and never written: the frame's own link is applied
  // after this line mounts, and the address bar keeps it until it has settled.
  const arrived = withEmbed(location.href, false);
  // Before it is followed by a click, a key, a middle click or the context menu.
  const refresh = () => {
    open.href = viewHref();
  };
</script>

<footer class="embed-line">
  {#if sources.length}
    <p class="embed-sources">
      {#each sources as { image, unstated } (image)}
        <span>
          <ExternalLink href="https://neurovault.org/images/{image}/" {lang}>
            NeuroVault {image}
          </ExternalLink>{unstated ? ` (${copy.templateNotStated})` : ''}
        </span>
      {/each}
    </p>
  {/if}
  <p class="embed-text">
    {#if notice}
      <span class="embed-notice" data-kind={notice.kind}>{notice.text}</span>{' '}
    {/if}<span class="embed-subject">{names.join(' · ')}</span>
    <span class="embed-statement">{t(lang, 'footer').statementAlone}</span>
  </p>
  {#if fullscreen}
    <IconButton
      icon="fullscreen"
      label={fullscreenLabel}
      data-tooltip={fullscreenLabel}
      disabled={!fullscreen.ready}
      onclick={fullscreen.toggle}
    />
  {/if}
  <a
    bind:this={open}
    class="embed-open"
    href={arrived}
    target="_blank"
    rel="noreferrer"
    onfocus={refresh}
    onpointerenter={refresh}
    onclick={refresh}
    oncontextmenu={refresh}
  >
    <span>{copy.openInPlanum}</span><span class="visually-hidden">
      {` ${t(lang, 'link').newTab}`}
    </span>{@render iconGraphic('external-link')}
  </a>
</footer>

<style>
  @layer features {
    /* The status bar's line and ink (Colophon.svelte), across the whole frame. */
    .embed-line {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-width: 0;
      min-height: var(--footer-height);
      padding: 0 var(--stage-gutter);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-base);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      white-space: nowrap;
    }
    .embed-text {
      display: flex;
      flex: 1 1 0;
      align-items: center;
      gap: var(--space-3);
      min-width: 0;
      margin: 0;
    }
    .embed-sources {
      display: flex;
      flex: none;
      flex-wrap: wrap;
      align-items: center;
      column-gap: var(--space-3);
      min-height: 28px;
      margin: 0;
    }
    .embed-sources + .embed-text {
      padding-left: var(--space-3);
      border-left: 1px solid var(--border-subtle);
    }
    /* Two maps leave the subject no room beside them. */
    .embed-line:has(.embed-sources > :nth-child(2)) {
      flex-wrap: wrap;
      row-gap: 0;
    }
    .embed-sources:has(> :nth-child(2)) {
      flex-basis: 100%;
    }
    .embed-sources:has(> :nth-child(2)) + .embed-text {
      padding-left: 0;
      border-left: 0;
    }
    /* What is shown gives way; the statement and a map's source never do. */
    .embed-subject {
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .embed-subject:empty {
      display: none;
    }
    .embed-statement {
      flex: none;
      padding-left: var(--space-3);
      border-left: 1px solid var(--border-subtle);
      font-weight: 500;
    }
    .embed-subject:empty + .embed-statement {
      padding-left: 0;
      border-left: 0;
    }
    /* A notice is read whole, in the panel notice's inks (Notice.svelte). */
    .embed-notice {
      flex: 0 1 auto;
      min-width: 0;
      padding-block: var(--space-1);
      color: var(--text-primary);
      white-space: normal;
    }
    .embed-notice[data-kind='error'] {
      color: var(--danger);
    }
    @media (min-width: 721px) {
      .embed-notice + .embed-subject:empty + .embed-statement {
        padding-left: var(--space-3);
        border-left: 1px solid var(--border-subtle);
      }
    }
    /* Where it would be a narrow column, it has the frame's width above the statement and controls. */
    @media (max-width: 720px) {
      .embed-line:has(.embed-notice, .embed-sources) {
        flex-wrap: wrap;
        row-gap: 0;
      }
      .embed-text:has(.embed-notice) {
        display: contents;
      }
      .embed-notice {
        flex: 1 0 100%;
        padding-bottom: 0;
      }
      .embed-sources {
        flex: 1 0 100%;
      }
      .embed-sources + .embed-text {
        padding-left: 0;
        border-left: 0;
      }
      .embed-notice ~ .embed-statement {
        margin-right: auto;
      }
    }
    /* A narrow frame has no width left for the subject; the statement wraps clear of the controls. */
    @media (max-width: 420px) {
      .embed-line {
        gap: var(--space-1);
      }
      .embed-subject {
        display: none;
      }
      .embed-statement {
        flex: 0 1 auto;
        padding-left: 0;
        border-left: 0;
        white-space: normal;
      }
    }
    .embed-open {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--space-1);
      min-height: 24px;
      color: var(--accent);
      font-weight: 500;
      text-decoration: none;
    }
    @media (hover: hover) and (pointer: fine) {
      .embed-open:hover {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .embed-open {
        align-self: stretch;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .embed-open {
        color: LinkText;
      }
    }
  }
</style>
