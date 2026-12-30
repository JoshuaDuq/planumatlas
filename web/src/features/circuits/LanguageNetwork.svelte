<!--
  The language network in the Circuits tab's detail: its key, how much of each hemisphere's cortex it
  covers, and what the map leaves out. The stage draws it (`syncLanguageNetwork`).
-->
<script lang="ts">
  import './hemisphere-table.css';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/languageNetworkPanel.ts';
  import { UNDER_FLOOR, languageColour } from '../../lib/core/learning/language-network.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import type { LanguageNetworkExplorer } from './language-network-explorer.svelte.ts';

  import type { LanguageTools } from './LanguageParcels.svelte';
  import * as parcels from '../../lib/core/i18n/areas/language-parcels.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';

  let { model, tools }: { model: LanguageNetworkExplorer; tools?: LanguageTools } = $props();
  let Panel = $state<typeof import('./LanguageParcels.svelte').default>();
  let comparing = $state(false),
    instant = $state(false);
  async function compare(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    Panel ??= (await import('./LanguageParcels.svelte')).default;
    // The reader may have left the map while the chunk downloaded.
    if (model.open && tools) comparing = true;
  }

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
    <h2
      id="language-network-title"
      class="title"
      data-circuit-title
      tabindex="-1"
      bind:this={title}
    >
      {name}
    </h2>
    <p class="intro">{copy.intro(record.people)}</p>
    {#if tools}
      <button type="button" class="parcels" aria-haspopup="dialog" onclick={compare}>
        {(model.lang === 'fr' ? parcels.fr : parcels.en).title}
      </button>
      {#if Panel}
        <Panel {tools} lang={model.lang} bind:open={comparing} bind:instant />
      {/if}
    {/if}

    <h3 class="heading">{copy.key}</h3>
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

    <table class="hemisphere-table">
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
            <th scope="row" data-label={copy.shareColumn}>{copy.atLeast(Number(floor))}</th>
            {#each SIDES as side (side)}
              <td>{copy.percent(record.hemispheres[side].share_at_least[floor])}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="note">
      {#if record.left_share !== null}{copy.left(record.left_share)}{/if}
      {copy.maximum(record.hemispheres.left.maximum, record.hemispheres.right.maximum)}
    </p>

    <h3 class="heading">{copy.limits}</h3>
    <ul class="limits">
      {#if record.lesion}<li>{copy.lesion}</li>{/if}
      <li>{copy.group(record.people)}</li>
      <li>{copy.comprehension}</li>
      <li>{copy.individual}</li>
    </ul>

    <h3 class="heading">{copy.sources}</h3>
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
      container: hemisphere-panel / inline-size;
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
    .parcels {
      display: block;
      cursor: pointer;
      text-align: start;
      font: inherit;
      min-height: var(--control-height);
      background: none;
      padding: 0;
      border: 0;
      margin-top: var(--space-2);
      color: var(--accent);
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
    @container hemisphere-panel (max-width: 15rem) {
      th[scope='row']::before {
        display: block;
        content: attr(data-label) / '';
        color: var(--text-secondary);
        font-size: var(--text-caption);
      }
    }
    .note {
      margin-top: var(--space-2);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .heading {
      /* All four sides: an h3 keeps the browser's 1em below it, which outweighs what follows. */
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
