<!--
  Functional networks (inspector.js:139-160): the region's Yeo shares with a bar and a percentage,
  its shares of Yeo's 17 networks, downloaded when the section first opens, the CAB-NP network that
  assigns the whole HCP-MMP area, and a striatal structure's shares in each network's striatal
  territory (Choi et al. 2012), or the networks round a striatal structure too small for shares.
  Nothing selected leaves the section out: a chart
  of the whole cortex is not a selection. The section stays mounted so its open state survives from
  one selection to the next.
-->
<script lang="ts">
  import type {
    Language,
    Manifest,
    Networks17,
    Region,
    Rgb,
    StriatalNetworks,
  } from '../../lib/types/index.ts';
  import {
    cabNpName,
    network17Name,
    networkBasis,
    networkCss,
    networkName,
    networksOf,
    striatalNetworksOf,
  } from '../../lib/core/catalog/networks.ts';
  import type { CabNpPartition } from '../../lib/core/catalog/networks.ts';
  import { decimal, grouped, percent, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import type { Networks17Store } from '../../lib/state/networks-17.svelte.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import * as crosswalk from '../../lib/core/i18n/areas/network-crosswalk.ts';

  let {
    region,
    lang,
    colors,
    cabNp,
    striatal: atlas = null,
    yeo17 = null,
    shares17 = null,
    manifest,
    onregion,
  }: {
    region: Region | null;
    manifest?: Manifest;
    onregion?: (id: string) => void;
    lang: Language;
    /** The manifest's Yeo network colours; read only for a region that has shares. */
    colors: Readonly<Record<string, Rgb>> | undefined;
    cabNp: CabNpPartition | null;
    /** The manifest's striatal network atlas, for its confidence threshold. */
    striatal?: StriatalNetworks | null;
    /** The manifest's Yeo 17 networks, for their colours; null where none are published. */
    yeo17?: Networks17 | null;
    /** Each region's shares of them, downloaded when the section first opens; null for none. */
    shares17?: Networks17Store | null;
  } = $props();

  let open = $state(false);
  let Crosswalk = $state<typeof import('./NetworkCrosswalk.svelte').default>();
  let comparing = $state(false),
    instant = $state(false);
  async function compare(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    Crosswalk ??= (await import('./NetworkCrosswalk.svelte')).default;
    comparing = true;
  }

  const copy = $derived(t(lang, 'networks'));
  const shares = $derived(networksOf(region));
  // Every cortical region the seven are shared out over has shares of the 17: the same vertices
  // carry both. A striatal territory is Choi's map of the seven and has none.
  const has17 = $derived(Boolean(yeo17 && shares17 && shares.length && region?.atlas !== 'choi'));
  const download = $derived(has17 ? shares17!.state : undefined);
  const errorCode = $derived(download?.status === 'error' ? codeOf(download.error) : null);
  let status17 = $state<HTMLElement>();
  $effect(() => {
    if (open && has17) shares17!.load();
  });
  const seventeen = $derived(
    download?.status === 'ready' && region
      ? networksOf({ networks: download.data.get(region.id) })
      : [],
  );
  function recover() {
    if (errorCode === 'asset-updated') return reloadWithoutStoredModels();
    status17?.focus({ preventScroll: true });
    shares17?.load({ retry: true });
  }
  // CAB-NP assigns a whole HCP-MMP area, so its one network is the area's entire share.
  const assigned = $derived(region ? (cabNp?.regions[region.id] ?? null) : null);
  const striatal = $derived(striatalNetworksOf(region));
  const outside = $derived(region?.striatal_networks_unassigned ?? 0);
  // A striatal structure too small for shares names the networks round it.
  const near = $derived(atlas ? (region?.striatal_networks_near ?? []) : []);
  const radius = $derived(
    withUnit(decimal(atlas?.small?.radius_mm ?? 0, 1, lang, { trim: true }), 'mm', lang),
  );
  function yeoColour(network: string): string {
    const rgb = colors?.[network];
    if (!rgb) throw new Error(`No colour published for network ${network}.`);
    return networkCss(rgb);
  }
  function yeo17Colour(network: string): string {
    const rgb = yeo17?.colors[network];
    if (!rgb) throw new Error(`No colour published for network ${network}.`);
    return networkCss(rgb);
  }
</script>

<!-- Choi's confidence in this region's voxels, and the authors' warning where it is mostly putamen. -->
{#snippet confidenceNotes()}
  {@const graded = region!.striatal_networks_confidence}
  {#if graded && atlas}
    <p class="detail-note">
      {copy.confidence(
        percent(graded.confident, lang),
        percent(graded.low, lang),
        percent(graded.filled, lang),
      )}
      {copy.confidenceNote(decimal(atlas.minimum_confidence, 2, lang, { trim: true }))}
    </p>
  {/if}
  {#if (region!.striatal_networks_putamen ?? 0) >= 0.5}
    <p class="detail-note">{copy.putamenCaveat}</p>
  {/if}
{/snippet}

{#if shares.length || assigned || striatal.length || near.length}
  <div class="evidence-section" data-lead="network">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      {#if region?.kind === 'cortex' && manifest && (manifest.anatomy.id === 'cdmd' || manifest.anatomy.id === 'mni152') && manifest.atlas_comparisons?.some((d) => d.atlases.join(',') === 'hcp-mmp,schaefer') && cabNp && colors && onregion && download?.status === 'ready'}
        <div class="actions">
          <button type="button" aria-haspopup="dialog" onclick={compare}>
            {(lang === 'fr' ? crosswalk.fr : crosswalk.en).title}
          </button>
        </div>
        {#if Crosswalk}
          {#key region.id}
            <Crosswalk
              {manifest}
              {region}
              {lang}
              {colors}
              {onregion}
              cab={cabNp}
              shares={download.data}
              bind:open={comparing}
              bind:instant
            />
          {/key}
        {/if}
      {/if}
      {#if shares.length}
        <p class="network-map">{copy.yeo}</p>
        <ul class="network-list">
          {#each shares as share (share.network)}
            <li class="network-row">
              <Swatch colour={yeoColour(share.network)} />
              <span class="network-row-name">{networkName(share.network, lang)}</span>
              <Swatch kind="bar" share={share.fraction} />
              <span class="network-share measure">{percent(share.fraction, lang)}</span>
            </li>
          {/each}
        </ul>
        {@const basis = networkBasis(region!)}
        {#if basis === 'territory'}
          <p class="detail-note">{copy.territory}</p>
          {@render confidenceNotes()}
          <p class="detail-note">{copy.striatalCaveat}</p>
        {:else}
          <p class="detail-note">{copy.notes[basis]}</p>
        {/if}
        {#if has17}
          <p class="network-map">{copy.yeo17}</p>
          {#if seventeen.length}
            <ul class="network-list">
              {#each seventeen as share (share.network)}
                <li class="network-row">
                  <Swatch colour={yeo17Colour(share.network)} />
                  <span class="network-row-name">
                    {network17Name(share.network, lang) ?? share.network}
                  </span>
                  <Swatch kind="bar" share={share.fraction} />
                  <span class="network-share measure">{percent(share.fraction, lang)}</span>
                </li>
              {/each}
            </ul>
            <p class="detail-note">{copy.yeo17Note}</p>
          {:else if download?.status !== 'ready'}
            <p class="detail-note" tabindex="-1" bind:this={status17}>
              <span role="status">
                {#if download?.status === 'error'}{errorCode === 'asset-updated'
                    ? t(lang, 'errors').updated
                    : copy.yeo17Failed}
                {:else}{copy.yeo17Loading}{/if}
              </span>
            </p>
            {#if errorCode === 'asset-fetch' || errorCode === 'asset-updated'}
              <div class="actions">
                <button type="button" onclick={recover}>
                  {errorCode === 'asset-updated'
                    ? t(lang, 'errors').reload
                    : t(lang, 'viewport').retry}
                </button>
              </div>
            {/if}
          {/if}
        {/if}
      {/if}
      {#if assigned}
        <p class="network-map">{copy.cabNp}</p>
        <ul class="network-list">
          <li class="network-row">
            <Swatch colour={networkCss(cabNp!.colors[assigned])} />
            <span class="network-row-name">{cabNpName(assigned, lang)}</span>
            <Swatch kind="bar" share={1} />
            <span class="network-share measure">{percent(1, lang)}</span>
          </li>
        </ul>
        <p class="detail-note">{copy.cabNpNote}</p>
      {/if}
      {#if striatal.length}
        <p class="network-map">{copy.striatal}</p>
        <ul class="network-list">
          {#each striatal as share (share.network)}
            <li class="network-row">
              <Swatch colour={yeoColour(share.network)} />
              <span class="network-row-name">{networkName(share.network, lang)}</span>
              <Swatch kind="bar" share={share.fraction} />
              <span class="network-share measure">{percent(share.fraction, lang)}</span>
            </li>
          {/each}
        </ul>
        <p class="detail-note">
          {copy.striatalNote}
          {#if outside >= 0.005}{copy.striatalUnassigned(percent(outside, lang))}{/if}
        </p>
        {@render confidenceNotes()}
        <p class="detail-note">{copy.striatalCaveat}</p>
      {:else if near.length}
        <p class="network-map">{copy.striatal}</p>
        <ul class="network-list">
          {#each near as network (network)}
            <li class="network-row">
              <Swatch colour={yeoColour(network)} />
              <span class="network-row-name unshared">{networkName(network, lang)}</span>
            </li>
          {/each}
        </ul>
        <p class="detail-note">
          {near.length === 1 ? copy.striatalWithin(radius) : copy.striatalBorder(radius)}
          {copy.striatalSmall(withUnit(grouped(atlas!.small!.under_mm3), 'mm³', lang), radius)}
        </p>
        <p class="detail-note">{copy.striatalCaveat}</p>
      {/if}
      <p class="detail-note">{copy.caveat}</p>
    </Disclosure>
  </div>
{/if}
