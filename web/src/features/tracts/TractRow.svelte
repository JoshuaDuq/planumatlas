<!--
  One tract: its name, then a lettered key per side (or numbered segment). Each key is a native
  checkbox named in full, with the text it shows ("Arcuate fasciculus L, left"); the row is a group
  named by the tract.
  The count and lengths live in `TractMetrics`, independent of the row's height.
-->
<script lang="ts">
  import type { TractBundle as LoadedBundle } from '../../lib/engine/api.ts';
  import { bundleName, isWhole, tractMemberMatches, tractRowName } from '../../lib/core/tracts.ts';
  import type { TractRow } from '../../lib/core/tracts.ts';
  import { selectionName } from '../../lib/core/workspace.ts';
  import type { Language } from '../../lib/types/index.ts';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';

  let {
    row,
    lang,
    query,
    loaded,
    pending,
    sides,
    text,
    hidden,
    current = false,
    ontoggle,
    onopen,
  }: {
    row: TractRow;
    lang: Language;
    query: string;
    /** The bundles the engine has loaded, by catalog id. */
    loaded: ReadonlyMap<string, LoadedBundle>;
    /** Keys asked for whose bundle is still downloading: shown as on, the row marked busy. */
    pending: ReadonlySet<string>;
    sides: {
      glyphs: Readonly<Record<string, string>>;
      words: Readonly<Record<string, string>>;
    };
    text: { whole: string };
    hidden: boolean;
    /** The key's wish; the owner applies it and the key follows what the engine then holds. */
    ontoggle: (id: string, wanted: boolean, opener: HTMLInputElement) => void;
    /** The row's profile is the one open. */
    current?: boolean;
    /** Opens the tract's profile; without it the name is plain text. */
    onopen?: (key: string, opener: HTMLButtonElement) => void;
  } = $props();

  const nameId = $derived(`native-tract-row-${row.key}`);
  const name = $derived(tractRowName(row, lang));
  const match = $derived(hidden ? null : tractMemberMatches(row, query, lang));
  const drawn = (id: string) => Boolean(loaded.get(id)?.visible);
  const busy = $derived(row.members.some(({ bundle }) => pending.has(bundle.id)));
  const keyLabel = (part: string) =>
    row.sided ? sides.glyphs[part] : isWhole(row) ? text.whole : part;
  // A key's name holds the text it shows (WCAG 2.5.3): a side's glyph, as a side key's name does,
  // and "whole" for a tract of one bundle whose name has no qualifier.
  const keyName = (bundle: TractRow['members'][number]['bundle'], part: string) =>
    row.sided
      ? selectionName({
          label: name,
          side: sides.glyphs[part],
          sideWord: sides.words[part],
        })
      : isWhole(row) && !part
        ? `${bundleName(bundle, lang)}, ${text.whole.toLocaleLowerCase(lang)}`
        : bundleName(bundle, lang);
</script>

{#snippet rowLabel()}
  <QueryMatch
    text={match?.name ?? name}
    {query}
  />{#each match?.captions ?? [] as caption (caption)}{' '}<span class="match-caption">
      <QueryMatch text={caption} {query} />
    </span>{/each}
{/snippet}

<section class="bundle" data-layout={row.members.length > 2 ? 'segments' : 'sides'} {hidden}>
  <div class="head">
    {#if onopen}
      <!-- The name drills into the profile, as other mode lists' rows do; the keys keep toggling what is drawn. -->
      <button
        type="button"
        class="name drill"
        id={nameId}
        aria-current={current ? 'true' : undefined}
        onclick={(event) => onopen(row.key, event.currentTarget)}
      >
        <span class="drill-text">{@render rowLabel()}</span><span class="chevron" aria-hidden="true"
        ></span>
      </button>
    {:else}
      <span class="name" id={nameId}>{@render rowLabel()}</span>
    {/if}
    <span class="parts" role="group" aria-labelledby={nameId} aria-busy={busy || undefined}>
      {#each row.members as { bundle, part } (bundle.id)}
        {@const isDrawn = drawn(bundle.id)}
        <label class="part">
          <input
            type="checkbox"
            id="native-diffusion-bundle-{bundle.id}"
            aria-label={keyName(bundle, part)}
            aria-describedby={isDrawn ? `native-diffusion-bundle-${bundle.id}-meta` : undefined}
            data-tooltip={bundleName(bundle, lang)}
            checked={isDrawn || pending.has(bundle.id)}
            onchange={(event) => {
              const input = event.currentTarget;
              ontoggle(bundle.id, input.checked, input);
              // What the engine now holds decides, whatever the box was clicked to.
              input.checked = drawn(bundle.id) || pending.has(bundle.id);
            }}
          />
          <span aria-hidden="true" class:matched={match?.parts.includes(part)}>
            {keyLabel(part)}
          </span>
        </label>
      {/each}
    </span>
  </div>
</section>

<style>
  @layer features {
    /* One full-bleed ruled row per tract at the tree's pitch: its name, then a key per side (or per segment) ending on the right column. */
    .bundle {
      padding: 0 var(--panel-inset);
    }
    .head {
      display: flex;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-height: var(--row-height);
    }
    .name {
      flex: 1;
      min-width: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-weight: 500;
      text-wrap: pretty;
      overflow-wrap: anywhere;
    }
    .parts {
      display: flex;
      flex: none;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-1);
    }
    /* Numbered segments take their own line and begin on the name's column. */
    .bundle[data-layout='segments'] .head {
      flex-wrap: wrap;
      padding-top: var(--space-1);
    }
    .bundle[data-layout='segments'] .name {
      flex-basis: 100%;
    }
    /* The name as a drill row's: plain ink at rest, the chevron on hover or focus, as mode lists show it. */
    .drill {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: auto;
      min-height: var(--row-height);
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-primary);
      text-align: left;
    }
    .drill-text {
      min-width: 0;
    }
    .match-caption {
      display: block;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .drill .chevron {
      opacity: 0;
    }
    .drill:focus-visible {
      outline-offset: 2px;
    }
    .drill:focus-visible .chevron,
    .drill[aria-current='true'] .chevron {
      opacity: 1;
    }
    .drill[aria-current='true'] {
      color: var(--accent);
      font-weight: 600;
    }
    @media (hover: hover) and (pointer: fine) {
      .drill:hover .chevron {
        opacity: 1;
      }
      .drill:hover .drill-text {
        color: var(--accent-hover);
      }
    }
    /* Touch shows the chevron always: a press there has no hover to announce it. */
    @media not ((hover: hover) and (pointer: fine)) {
      .drill .chevron {
        opacity: 1;
      }
    }
    .bundle[data-layout='segments'] .parts {
      flex-shrink: 1;
      justify-content: flex-start;
      padding-bottom: var(--space-1);
    }
    /* Borrow from the gutters so all seven 28px keys fit the narrow landscape rail. */
    @container tract-list (max-width: 16.5rem) {
      @media (pointer: fine) {
        .bundle[data-layout='segments'] .parts {
          margin-inline: calc(-1 * var(--space-2));
          column-gap: calc(var(--space-1) / 2);
        }
      }
    }

    /*
     * A part key is a checkbox drawn as a lettered tonal key, edgeless at rest. Drawn is a selection: the
     * list's teal wash with a 1px teal edge and a 600 letter, so on and off differ beyond colour.
     */
    .part {
      position: relative;
      display: inline-grid;
      margin: 0;
      cursor: pointer;
    }
    .part > * {
      grid-area: 1 / 1;
    }
    /* A key is as wide as its word ("Whole"), and never narrower than a letter's 28px. */
    .part input {
      appearance: none;
      width: 100%;
      min-width: 28px;
      height: max(24px, var(--lh-caption));
      margin: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-small);
      background: var(--surface-tonal);
      cursor: pointer;
    }
    .part > span {
      place-self: center;
      padding-inline: var(--space-2);
      pointer-events: none;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      color: var(--text-secondary);
    }
    @media (hover: hover) and (pointer: fine) {
      .part:hover input:not(:checked, :disabled) {
        background: var(--surface-tonal-hover);
      }
    }
    .part input:checked {
      background: var(--accent-wash);
      border-color: var(--accent);
    }
    .part input:checked + span {
      color: var(--accent);
      font-weight: 600;
    }
    /* An underline identifies the search hit. Only a drawn bundle gets the filled key. */
    .part .matched {
      text-decoration: underline;
      text-underline-offset: 2px;
      text-decoration-thickness: 2px;
    }
    .part input:disabled {
      background: var(--surface-sunken);
      cursor: default;
    }
    .part input:disabled + span {
      color: var(--text-tertiary);
    }
    .part input:checked:disabled {
      border-color: var(--text-tertiary);
    }
    .part:has(input:disabled) {
      cursor: default;
    }
    /* A finger's keys, as the tree's (tree.css): a 44px target round a 28px face, so stacked rows do not read as slabs. */
    @media (pointer: coarse) {
      .parts {
        gap: 0;
      }
      .part input {
        min-width: 44px;
        height: max(44px, calc(var(--lh-caption) + 16px));
        border: 8px solid transparent;
        border-radius: calc(var(--radius-small) + 8px);
        background-clip: padding-box;
      }
      .part > span {
        padding-inline: calc(var(--space-2) + 8px);
      }
      .part input:checked {
        border-color: transparent;
        box-shadow: inset 0 0 0 1px var(--accent);
      }
      .part input:checked:disabled {
        border-color: transparent;
        box-shadow: inset 0 0 0 1px var(--text-tertiary);
      }
    }
  }

  @layer a11y {
    /* Where every key must show its edge, the edge is the target's own. */
    @media (pointer: coarse) and ((prefers-contrast: more) or (forced-colors: active)) {
      .part input {
        border-width: 1px;
        border-radius: var(--radius-small);
        box-shadow: none;
      }
    }
    /* a11y.css:45 and 94-100. */
    @media (prefers-contrast: more) {
      .part input {
        border-color: var(--border-control);
      }
      .part input:checked {
        border-color: var(--accent);
      }
    }
    @media (forced-colors: active) {
      .part input {
        forced-color-adjust: none;
        background: Canvas;
        border-color: CanvasText;
      }
      .part > span {
        forced-color-adjust: none;
        color: CanvasText;
      }
      .part input:checked {
        background: Highlight;
        border-color: Highlight;
      }
      .part input:checked + span {
        color: HighlightText;
      }
      .part input:disabled {
        border-color: GrayText;
      }
      .part input:disabled + span {
        color: GrayText;
      }
      .part input:focus-visible {
        outline: 2px solid Highlight;
      }
    }
  }
</style>
