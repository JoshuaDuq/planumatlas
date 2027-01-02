<!--
  Practice, in the Anatomy list's place: a choice of set, one question at a time with the answer's
  definition, then the round's structures on the brain. The stage is `lib/controller/practice.svelte.ts`'s.
  The foot keeps the one button that moves on in one place, clear of the text above it.
-->
<script lang="ts">
  import { tick, untrack, type Snippet } from 'svelte';
  import definitionOf, { fullText } from '../../lib/core/catalog/region-definitions.ts';
  import { en, fr } from '../../lib/core/i18n/areas/practice.ts';
  import { unitOf, type PracticeItem } from '../../lib/core/practice/questions.ts';
  import {
    createPractice,
    MISTAKEN,
    TARGET,
    type PracticeDeps,
  } from '../../lib/controller/practice.svelte.ts';
  import type { Language, Rgb } from '../../lib/types/index.ts';
  import DrillRow from '../../lib/ui/DrillRow.svelte';
  import { focusHeading } from '../../lib/ui/focus.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import StatusLine from '../../lib/ui/StatusLine.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';

  let {
    deps,
    lang,
    touch,
    available,
    bar,
  }: {
    deps: PracticeDeps;
    lang: Language;
    /** A finger rather than a mouse. */
    touch: boolean;
    /** Nothing drawn over the brain would hide what a question colours. */
    available: boolean;
    /** The way out, named, and the place in the round. */
    bar: Snippet<[leave: string, position: string]>;
  } = $props();

  const copy = $derived({ en, fr }[lang]);
  const practice = untrack(() => createPractice(deps, { touch }));
  const { question, answer, missed, known } = $derived(practice);
  const definition = $derived(answer && question ? definitionOf(question.region.id) : null);
  const { number, of } = $derived(practice.position);
  const place = $derived(
    !question ? '' : practice.reviewing ? copy.left(of - number + 1) : copy.position(number, of),
  );
  const nameOf = (id: string) => copy.short[unitOf(id)] ?? practice.nameOf(id);
  const itemName = (item: PracticeItem) => nameOf(item[0]!.id);
  const css = (colour: Rgb) => `rgb(${colour.join(' ')})`;

  let body = $state<HTMLElement>();
  let heading = $state<HTMLElement>();
  let nextButton = $state<HTMLButtonElement>();

  // The question takes focus as it opens, at its top, and the way on once it is answered.
  $effect(() => {
    void [number, practice.finished, question === null];
    const answered = answer !== null;
    void tick().then(() => {
      if (answered) nextButton?.focus({ preventScroll: true });
      else if (heading) {
        body!.scrollTop = 0;
        focusHeading(heading);
      }
    });
  });

  const verdict = $derived.by(() => {
    if (!question) return '';
    if (!answer) {
      if (!practice.near) return '';
      const { met } = practice.near;
      return copy.near(met && nameOf(met.id));
    }
    if (answer.verdict === 'right') return copy.right;
    const lead = { wrong: copy.wrong, near: copy.veryClose, shown: '' }[answer.verdict];
    const where = question.kind === 'find' ? copy.inBlue : copy.answerIs(itemName(question.item));
    return `${lead} ${where}`.trim();
  });

  /** What a name on offer turned out to be. */
  function mark(choice: PracticeItem): Rgb | null {
    if (!answer) return null;
    if (choice === question!.item) return TARGET;
    return answer.mistaken && choice.includes(answer.mistaken) ? MISTAKEN : null;
  }
</script>

{#snippet names(items: readonly PracticeItem[], label: string, colour: Rgb)}
  {#if items.length}
    <h3><Swatch colour={css(colour)} />{label}</h3>
    <ul>
      {#each items as item (item)}<li>{itemName(item)}</li>{/each}
    </ul>
  {/if}
{/snippet}

<section class="practice" aria-label={copy.title}>
  {@render bar(copy.leave, place)}
  <div
    class="body scroll-fade"
    class:answered={answer !== null}
    class:naming={question?.kind === 'name'}
    bind:this={body}
  >
    {#if question}
      <h2 tabindex="-1" bind:this={heading}>
        {#if question.kind === 'find'}
          <span class="ask">{touch ? copy.find.touch : copy.find.mouse}</span>
          {itemName(question.item)}
        {:else}
          {copy.name}
        {/if}
      </h2>
      {#if question.kind === 'name'}
        <div class="choices">
          {#each question.choices as choice (choice)}
            {@const colour = mark(choice)}
            <button
              type="button"
              disabled={answer !== null || !practice.ready}
              data-answered={answer !== null}
              data-marked={colour !== null}
              onclick={() => practice.name(choice)}
            >
              {#if colour}<Swatch colour={css(colour)} />{/if}
              <span class="offered">
                {itemName(choice)}
                {#if colour === MISTAKEN && answer?.outside}
                  <span class="caption">{copy.outside}</span>
                {/if}
              </span>
            </button>
          {/each}
        </div>
      {/if}
      <div class="verdict" data-shown={verdict !== ''}>
        {#if answer?.verdict === 'right'}{@render iconGraphic('check')}{/if}
        <StatusLine text={verdict} />
      </div>
      {#if question.kind === 'find' && answer?.mistaken}
        <p class="mistaken">
          <Swatch colour={css(MISTAKEN)} />
          <span>{nameOf(answer.mistaken.id)}<span class="caption">{copy.yours}</span></span>
        </p>
      {/if}
      {#if definition}<p class="definition">{fullText(definition, lang)}</p>{/if}
    {:else if practice.finished}
      <h2 tabindex="-1" bind:this={heading}>{copy.finished}</h2>
      {@render names(missed, copy.missed, MISTAKEN)}
      {@render names(known, copy.known, TARGET)}
    {:else}
      <h2 tabindex="-1" bind:this={heading}>{copy.title}</h2>
      <p class="intro">{available ? copy.choose : copy.unavailable}</p>
      {#if available}
        <div class="sets">
          {#each practice.sets as set (set)}
            <DrillRow
              name={copy.sets[set].name}
              secondary={copy.sets[set].about}
              onclick={() => void practice.choose(set)}
            />
          {/each}
        </div>
      {/if}
    {/if}
  </div>
  {#if question}
    <div class="foot">
      {#if answer}
        <button type="button" class="primary" bind:this={nextButton} onclick={practice.next}>
          {number === of ? copy.finish : copy.next}
        </button>
      {:else}
        <button type="button" class="quiet" onclick={practice.reveal}>{copy.reveal}</button>
      {/if}
    </div>
  {:else if practice.finished}
    <div class="foot">
      {#if missed.length}
        <button type="button" class="primary" onclick={practice.review}>{copy.again}</button>
      {:else}
        <button type="button" class="primary" onclick={practice.repeat}>{copy.newRound}</button>
      {/if}
      <button type="button" class="quiet" onclick={practice.another}>{copy.another}</button>
    </div>
  {/if}
</section>

<style>
  @layer features {
    .practice {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
    .body {
      flex: 1;
      min-height: 0;
      padding: var(--space-4) var(--panel-inset);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    h2 {
      font-size: var(--text-headline);
      font-weight: 600;
      line-height: 28px;
      overflow-wrap: anywhere;
    }
    .ask {
      display: block;
      font-size: var(--text-ui);
      font-weight: 400;
      line-height: var(--lh-ui);
    }
    .intro {
      margin-top: var(--space-2);
    }
    .sets {
      margin: var(--space-3) calc(-1 * var(--panel-inset));
    }
    .sets :global(.chevron) {
      opacity: 1;
    }
    .choices {
      display: grid;
      gap: var(--space-2);
      margin-top: var(--space-4);
    }
    button {
      min-height: var(--control-height);
      border-radius: var(--radius-control);
      font-weight: 500;
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--ui-transition) var(--ease-ui);
    }
    .choices button {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      padding: 9px var(--space-3);
      background: var(--surface-tonal);
      color: var(--text-primary);
      text-align: left;
      overflow-wrap: anywhere;
    }
    .offered {
      flex: 1;
      min-width: 0;
    }
    .choices button:disabled {
      cursor: default;
      opacity: 1;
    }
    .choices button[data-answered='true'] {
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border-subtle);
    }
    .choices button[data-answered='true'][data-marked='false'] {
      color: var(--text-tertiary);
    }
    .verdict {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-title);
      font-weight: 600;
      text-wrap: pretty;
    }
    .verdict[data-shown='true'] {
      margin-top: var(--space-4);
    }
    .mistaken {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-2);
    }
    .caption {
      display: block;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .definition {
      margin-top: var(--space-3);
      line-height: 22px;
      text-wrap: pretty;
    }
    h3 {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-4);
      font-size: var(--text-ui);
      font-weight: 600;
    }
    ul {
      display: grid;
      gap: var(--space-1);
      margin: var(--space-2) 0 0;
      padding: 0 0 0 18px;
      list-style: none;
    }
    .foot {
      display: flex;
      flex: none;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-4);
      padding: var(--space-2) var(--panel-inset);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-navigation);
    }
    .primary {
      padding: 0 var(--space-4);
      background: var(--primary-fill);
      color: var(--primary-ink);
    }
    .quiet {
      padding: 0;
      background: transparent;
      color: var(--text-secondary);
    }
    .primary:active,
    .choices button:not(:disabled):active {
      transform: scale(var(--press-scale));
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      /* The question and the brain share the screen: Leave practice is the way to the other tabs. */
      :global(#workspace-panel:has(.practice .foot) .workspace-tabs) {
        display: none;
      }
      .body {
        padding-block: var(--space-2);
      }
      .naming h2 {
        font-size: var(--text-title);
        line-height: var(--lh-ui);
      }
      .choices {
        grid-template-columns: 1fr 1fr;
        margin-top: var(--space-2);
      }
      .choices button {
        padding-block: var(--space-1);
        align-items: center;
      }
      .verdict[data-shown='true'],
      .definition {
        margin-top: var(--space-2);
      }
      .answered .ask {
        display: none;
      }
      /* A naming answer: the verdict, the names it is about, then the definition. */
      .naming.answered {
        display: flex;
        flex-direction: column;
      }
      .naming.answered h2 {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      .naming.answered .verdict[data-shown='true'] {
        margin-top: 0;
      }
      .naming.answered .choices {
        order: 1;
        flex: none;
        align-items: start;
      }
      .naming.answered .definition {
        order: 2;
      }
      .choices button[data-answered='true'] {
        min-height: 0;
        padding: 0;
        align-items: baseline;
        box-shadow: none;
      }
      .choices button[data-marked='false'][data-answered='true'] {
        display: none;
      }
      @media (orientation: portrait) {
        /* Over the panel's own space for the home indicator. */
        .foot {
          margin-bottom: calc(-1 * max(var(--space-4), env(safe-area-inset-bottom)));
          padding-bottom: max(var(--space-2), env(safe-area-inset-bottom));
        }
      }
    }
    @media (hover: hover) and (pointer: fine) {
      .choices button:not(:disabled):hover {
        background: var(--surface-tonal-hover);
      }
      .primary:hover {
        background: var(--primary-fill-hover);
      }
      .quiet:hover {
        color: var(--text-primary);
      }
    }
  }
</style>
