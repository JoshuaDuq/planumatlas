<!--
  The language network in the Circuits tab's detail: its key, how much of each hemisphere's cortex it
  covers, and what the map leaves out. The stage draws it (`syncLanguageNetwork`).
-->
<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/languageNetworkPanel.ts';
  import { UNDER_FLOOR, languageColour } from '../../lib/core/learning/language-network.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import type { LanguageNetworkExplorer } from './language-network-explorer.svelte.ts';

  let { model }: { model: LanguageNetworkExplorer } = $props();

  const copy = $derived(model.lang === 'fr' ? words.fr : words.en);
  const name = $derived(t(model.lang, 'languageNetwork').name);
  const record = $derived(model.record);
  const SIDES = ['left', 'right'] as const;
  const FLOORS = ['0.1', '0.25', '0.5'] as const;
  // The stage's own colours, from the display's floor to its top.
  const ramp = $derived.by(() => {
    const [floor, top] = record.display;
    const stops = [0, 0.5, 1].map((at) => {
      const [red, green, blue] = languageColour(floor + at * (top - floor), record.display)!;
      return `rgb(${red} ${green} ${blue})`;
    });
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  });
  const under = `rgb(${UNDER_FLOOR.join(' ')})`;
  const sources = $derived<[string, string][]>([
    [record.dataset, copy.dataset],
    [record.citations[0]!, copy.paper],
  ]);

  let title = $state<HTMLElement | null>(null);
  $effect(() => {
    if (title) return model.attachTitle(title);
  });
</script>

{#if model.open}
  <section class="language-network" aria-labelledby="language-network-title">
    <h3
      id="language-network-title"
      class="title"
      data-circuit-title
      tabindex="-1"
      bind:this={title}
    >
      {name}
    </h3>
    <p class="intro">{copy.intro(record.people)}</p>

    <h4 class="heading">{copy.key}</h4>
    <ul class="legend">
      <li>
        <span class="swatch" style:background={ramp} aria-hidden="true"></span>
        {copy.range(...record.display)}
      </li>
      <li>
        <span class="swatch" style:background={under} aria-hidden="true"></span>
        {copy.under(record.display[0])}
      </li>
    </ul>

    <table class="shares">
      <caption>{copy.table}</caption>
      <thead>
        <tr>
          <th scope="col">{copy.shareColumn}</th>
          {#each SIDES as side (side)}
            <th scope="col">{copy.side(side)}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each FLOORS as floor (floor)}
          <tr>
            <th scope="row">{copy.atLeast(Number(floor))}</th>
            {#each SIDES as side (side)}
              <td>{copy.percent(record.hemispheres[side].share_at_least[floor])}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="note">
      {copy.left(record.left_share)}
      {copy.maximum(record.hemispheres.left.maximum, record.hemispheres.right.maximum)}
    </p>

    <h4 class="heading">{copy.limits}</h4>
    <ul class="limits">
      <li>{copy.group(record.people)}</li>
      <li>{copy.comprehension}</li>
      <li>{copy.individual}</li>
    </ul>

    <h4 class="heading">{copy.sources}</h4>
    <ul class="sources">
      {#each sources as [href, name] (href)}
        <li>
          <a {href} target="_blank" rel="noreferrer">
            {name}<span class="visually-hidden">
              {` ${t(model.lang, 'link').newTab}`}
            </span>{@render iconGraphic('external-link')}
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  @layer features {
    .language-network {
      padding: var(--panel-inset);
      font-size: var(--text-ui);
      line-height: var(--lh-prose);
    }
    .title {
      font-size: var(--text-headline);
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: var(--lh-title);
    }
    .intro {
      margin-top: var(--space-2);
      color: var(--text-secondary);
    }
    .legend {
      margin: var(--space-2) 0 0;
      padding: 0;
      list-style: none;
    }
    .legend li {
      display: flex;
      gap: var(--space-2);
      align-items: center;
    }
    .legend li + li {
      margin-top: var(--space-1);
    }
    .swatch {
      flex: none;
      width: 2rem;
      height: 0.875rem;
      border-radius: 2px;
    }
    .shares {
      margin-top: var(--space-4);
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    .shares caption {
      padding-bottom: var(--space-1);
      font-weight: 600;
      text-align: start;
    }
    .shares th,
    .shares td {
      padding: var(--space-1) var(--space-4) var(--space-1) 0;
      text-align: start;
    }
    .shares thead th {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 500;
    }
    .shares tbody th {
      font-weight: 400;
    }
    .note {
      margin-top: var(--space-2);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .heading {
      /* All four sides: an h4 keeps the browser's 1.33em below it, which outweighs what follows. */
      margin: var(--space-5) 0 0;
      font-size: var(--text-ui);
      font-weight: 600;
    }
    .limits,
    .sources {
      margin: var(--space-2) 0 0;
      padding-inline-start: var(--space-4);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .limits li + li,
    .sources li + li {
      margin-top: var(--space-1);
    }
  }
</style>
