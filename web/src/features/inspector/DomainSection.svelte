<!--
  Neuropsychological functions: the curated functions a region lists, then the
  searched Neurosynth terms in a fold, each row opening its map. HCP-MMP areas, sampled structures and
  the listed atlases give each its z; Destrieux and Desikan-Killiany regions the share their HCP-MMP
  areas cover, with the z over that share. A scored region that lists neither a function nor a term
  has no section (2026-11-23: a row reading "0" answered nothing), and one with terms alone has no
  value. The component stays mounted so its open state survives from one selection to the next.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Region } from '../../lib/types/index.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import {
    domainName,
    functionsAt,
    listedByShare,
    scoredRegion,
    termsAt,
    type NeuropsychDomains,
    type RegionFunction,
  } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { decimal, functionScore, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { namesValue } from '../../lib/core/panels/inspector.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import ShowAll from '../../lib/ui/ShowAll.svelte';
  import { REGION_ROWS_SHOWN } from '../../lib/types/constants.ts';
  import LinkRow, { linkHeads } from '../../lib/ui/LinkRow.svelte';
  import SourceLinks from './SourceLinks.svelte';

  let {
    region,
    lang,
    domains,
    onfunction,
  }: {
    region: Region | null;
    lang: Language;
    domains: NeuropsychDomains | null;
    /** Opens a function's or term's map. */
    onfunction: (id: string, restoreRow: () => Promise<boolean>) => void;
  } = $props();

  let open = $state(false);
  let termsOpen = $state(false);

  const copy = $derived(t(lang, 'domains'));
  const termsCopy = $derived(t(lang, 'functions'));
  const scored = $derived(domains !== null && region !== null && scoredRegion(domains, region));
  const byShare = $derived(scored && listedByShare(domains!, region!));
  const found = $derived(scored ? functionsAt(domains!, region!.id) : []);
  const terms = $derived(scored ? termsAt(domains!, region!) : []);
  const termNote = $derived(
    [
      terms.some((record) => record.kind !== 'population') && termsCopy.termCaveat,
      terms.some((record) => record.kind === 'population') && termsCopy.populationCaveat,
    ]
      .filter(Boolean)
      .join(' '),
  );
  // Closed, a region listed by share names the functions that cover at least half of it, two at most,
  // else the first, and counts them all.
  const leading = $derived.by(() => {
    const most = found.filter(({ share }) => share! >= 0.5).slice(0, 2);
    const named = most.length ? most : found.slice(0, 1);
    const names = named.map((record) => domainName(record, lang)).join(', ');
    return found.length > named.length ? `${names}\u00a0·\u00a0${found.length}` : names;
  });
  let unfolded = $state(false);
  let termsUnfolded = $state(false);
  let rows = $state<HTMLElement>();
  let termRows = $state<HTMLElement>();
  $effect.pre(() => {
    void region?.id;
    unfolded = false;
    termsUnfolded = false;
  });
  const shown = $derived(unfolded ? found : found.slice(0, REGION_ROWS_SHOWN));
  const termsShown = $derived(termsUnfolded ? terms : terms.slice(0, REGION_ROWS_SHOWN));
  const heads = $derived(t(lang, 'inspector').heads);
  const figures = (record: RegionFunction) => {
    const z = { label: heads.z, value: functionScore(record.z, lang) };
    // The head holds the unit.
    return record.share === undefined
      ? [z]
      : [{ label: heads.share, value: percent(record.share, lang).replace(/\s*%/, '') }, z];
  };
  const scores = $derived(
    (domains?.sources as Record<string, { short: string; doi: string }> | undefined)?.[
      domains!.scores_source as string
    ],
  );
  const note = $derived.by(() => {
    if (!scored) return '';
    const source = scores!.short;
    const atlas = region!.atlas as string;
    const atlasName = () => (t(lang, 'header').atlasShort as Record<string, string>)[atlas]!;
    const threshold = decimal(domains!.threshold_z, 0, lang);
    const none =
      !found.length &&
      (byShare ? copy.noneShare(percent(domains!.share_floor, lang)) : copy.none(threshold));
    const basis =
      atlas === domains!.atlas
        ? copy.note(source)
        : domains!.region_atlases.includes(atlas)
          ? copy.noteAtlas(atlasName(), source)
          : byShare
            ? copy.noteShare(atlasName(), source, threshold)
            : copy.noteStructure(source);
    const unit = region!.id in domains!.units && copy.noteUnit;
    const spread = region!.kind === 'cortex' && copy.noteSpread;
    return [none, basis, spread, unit].filter(Boolean).join(' ');
  });

  /** "Show all" leaves as it adds the rest: the first row it added takes focus in its place. */
  async function showAll(list: HTMLElement | undefined, unfold: () => void) {
    unfold();
    await tick();
    list?.querySelectorAll('button')[REGION_ROWS_SHOWN]?.focus();
  }

  function openMap(id: string, term: boolean) {
    const regionId = region!.id;
    const body = (term ? termRows : rows)!.closest<HTMLElement>('.detail-body');
    const scrollTop = body?.scrollTop ?? 0;
    const previous = { unfolded, termsUnfolded, termsOpen };
    onfunction(id, async () => {
      if (region?.id !== regionId || !body?.isConnected) return false;
      open = true;
      ({ unfolded, termsUnfolded, termsOpen } = previous);
      await tick();
      const index = (term ? termsShown : shown).findIndex((record) => record.id === id);
      const button = (term ? termRows : rows)?.querySelectorAll('button')[index];
      if (!button?.checkVisibility() || region?.id !== regionId) return false;
      body.scrollTop = scrollTop;
      button.focus({ preventScroll: true });
      const rowBox = button.getBoundingClientRect();
      const panelBox = body.getBoundingClientRect();
      if (rowBox.bottom <= panelBox.top || rowBox.top >= panelBox.bottom)
        button.scrollIntoView({ block: 'nearest' });
      return document.activeElement === button;
    });
  }
</script>

{#if scored && (found.length || terms.length)}
  <div class="evidence-section">
    <Disclosure
      variant="section"
      summary={t(lang, 'inspector').lead.functions}
      value={byShare ? leading : namesValue(found.map((record) => domainName(record, lang)))}
      bind:open
    >
      {#if found.length}
        {@render linkHeads(byShare ? [heads.share, heads.z] : [heads.z])}
        <ul class="function-links" bind:this={rows}>
          {#each shown as record (record.id)}
            <li>
              <LinkRow
                name={domainName(record, lang)}
                secondary={copy.term(record.term)}
                colour={networkCss(record.color)}
                figures={figures(record)}
                onclick={() => openMap(record.id, false)}
              />
            </li>
          {/each}
        </ul>
        {#if shown.length < found.length}
          <ShowAll
            label={t(lang, 'navigator').showAll(found.length)}
            inset={false}
            onclick={() => showAll(rows, () => (unfolded = true))}
          />
        {/if}
      {/if}
      {#if terms.length}
        <div class="terms">
          <Disclosure
            summary={termsCopy.termsHeading}
            value={String(terms.length)}
            bind:open={termsOpen}
          >
            {@render linkHeads(byShare ? [heads.share, heads.z] : [heads.z])}
            <ul class="function-links" bind:this={termRows}>
              {#each termsShown as record (record.id)}
                <li>
                  <LinkRow
                    name={record.term}
                    nameLang={lang === 'en' ? undefined : 'en'}
                    secondary={record.kind === 'population' ? copy.population : undefined}
                    figures={figures(record)}
                    onclick={() => openMap(record.id, true)}
                  />
                </li>
              {/each}
            </ul>
            {#if termsShown.length < terms.length}
              <ShowAll
                label={t(lang, 'navigator').showAll(terms.length)}
                inset={false}
                onclick={() => showAll(termRows, () => (termsUnfolded = true))}
              />
            {/if}
            <p class="detail-note">{termNote}</p>
          </Disclosure>
        </div>
      {/if}
      <p class="detail-note">{note}</p>
      <SourceLinks {lang} sources={[{ label: scores!.short, href: scores!.doi }]} />
    </Disclosure>
  </div>
{/if}

<style>
  @layer features {
    .function-links {
      margin: 0;
      padding: var(--space-1) 0 0;
      list-style: none;
    }
    .terms {
      margin-top: var(--space-2);
    }
  }
</style>
