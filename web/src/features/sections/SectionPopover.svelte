<!--
  The Section popover's body:
  the cutting plane. StagePopover is the frame. A cut has no labels of its own to choose: it
  shows the Atlas, Colour and Internal anatomy the masthead shows, and the section bar says which.
  - The planes are a toolbar of `aria-pressed` toggles (decision 0003): a cut is an expensive choice, so
    the arrows only move. Pressing one chooses it, closes the popover and returns focus to the Section
    tool; it reads as pressed at once, while its anatomy is still being prepared.
  - On a phone the five choices share one row with the plane names below their icons.
    Only the full-brain option uses its short label.
-->
<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import { CUTS } from '../../lib/types/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import ToggleToolbar from '../../lib/ui/ToggleToolbar.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import type { SectionControls } from './section-controls.svelte.ts';

  interface Props {
    controls: SectionControls;
    lang: Language;
    /** The phone layout uses the short label for the uncut brain. */
    phone: boolean;
    /**
     * In a course page's frame: the oblique plane only while its link has opened one, and no link to the
     * methods, whose line would raise the popover over the colour key in a phone's frame.
     */
    embedded?: boolean;
    /** Closes the popover and returns focus to the Section tool. */
    close: () => void;
  }

  let { controls, lang, phone, embedded = false, close }: Props = $props();

  const uid = $props.id();
  const captionId = `cut-mode-label-${uid}`;

  const copy = $derived(t(lang, 'cuts'));
  const planes = $derived(
    CUTS.filter((plane) => !embedded || plane !== 'oblique' || controls.plane === 'oblique').map(
      (plane) => ({
        value: plane,
        icon: `cut-${plane}` as const,
        label: phone && plane === 'off' ? copy.fullShort : copy.modes[plane],
        name: phone && plane === 'off' ? copy.modes.off : undefined,
      }),
    ),
  );
</script>

<p id={captionId} class="stage-field-label">{copy.cuttingPlane}</p>
<ToggleToolbar
  labelledby={captionId}
  class="cut-mode"
  items={planes}
  pressed={controls.plane}
  onpress={(plane) => {
    void controls.choose(plane);
    close();
  }}
/>
{#if !embedded}<p class="stage-methods"><MethodsLink page="section" {lang} /></p>{/if}

<style>
  @layer features {
    /*
     * Whole brain across the top, then one pair of planes per row. A plane whose
     * name no longer fits half the row, at 200 % text, takes the whole row rather than break its word.
     */
    :global(.toggle-toolbar.cut-mode) {
      display: flex;
      flex-wrap: wrap;
    }
    :global(.toggle-toolbar.cut-mode button) {
      flex: 1 1 calc(50% - var(--space-1));
      height: auto;
      min-height: var(--control-height);
      min-width: min-content;
      justify-content: flex-start;
      padding: 0 var(--space-3);
      font-size: var(--text-stage);
      white-space: normal;
      text-align: left;
    }
    :global(.toggle-toolbar.cut-mode button:first-child) {
      flex-basis: 100%;
    }
    /* On a phone the icon sits above its name. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      :global(.toggle-toolbar.cut-mode button:first-child) {
        flex-basis: 0;
      }
      :global(.toggle-toolbar.cut-mode button) {
        flex-basis: 0;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        min-height: 44px;
        padding: 0 2px;
        font-size: var(--text-caption);
        line-height: var(--lh-caption);
        text-align: center;
      }
    }
    @media (pointer: coarse) {
      :global(.toggle-toolbar.cut-mode button) {
        min-height: 44px;
      }
    }
  }
</style>
