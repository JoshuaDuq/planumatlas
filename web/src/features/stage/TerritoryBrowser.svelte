<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import { count, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/territory-browser.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import { labelSources } from '../../lib/core/catalog/label-sources.ts';
  import {
    anatomySource,
    territoryChoices,
    partners,
    territoryRegions,
    filterTerritories,
    shareText,
    territoriesCsv,
    type Section,
  } from './territory-regions.ts';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    manifest,
    atlas,
    detail,
    inspect,
  }: {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    manifest: Manifest;
    atlas: string;
    detail: string;
    inspect: (region: Region) => void;
  } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const names: Record<string, string> = $derived(t(lang, 'header').atlasShort);
  const sides = $derived(t(lang, 'sides').capitalized);
  const data = $derived(manifest.arterial_territories!);
  const branches = $derived(new Map(data.territories.map((branch) => [branch.id, branch])));
  const groups = $derived(territoryChoices(data, lang, copy.all));
  const page = 25;
  let limit = $state(page);
  let a = $state('group:mca');
  let b = $state('');
  let query = $state('');
  let side = $state('');
  let section = $state<Section>('cortex');
  let expanded = $state('');
  let credit = $state(''),
    failed = $state(false),
    attempt = $state(0);
  const first = $derived(groups.flatMap((g) => g.options).find((o) => o.value === a)!);
  const alternatives = $derived(partners(groups, first));
  const second = $derived(alternatives.flatMap((g) => g.options).find((o) => o.value === b));
  const matches = $derived(territoryRegions(manifest, atlas, detail, lang, first, second));
  const sections: Section[] = $derived(
    data.small ? ['cortex', 'structures', 'near'] : ['cortex', 'structures'],
  );
  const lists = $derived(
    sections.map((value) => ({
      value,
      rows: filterTerritories(matches[value], query, side, lang),
    })),
  );
  const tabs = $derived(
    lists.map(({ value, rows }) => ({
      value,
      label: copy.section[value] + ' (' + rows.length + ')',
    })),
  );
  const visible = $derived(lists.find((group) => group.value === section)!.rows);
  const records = $derived([
    ...new Set(visible.flatMap(({ region }) => labelSources(manifest, region))),
  ]);
  const hcp = $derived(section === 'cortex' && atlas === 'hcp-mmp');
  const containsCerebellar = $derived(
    section === 'cortex' &&
      visible.some(({ region }) =>
        region.territories?.some((entry) => entry.territory === 'superior-cerebellar'),
      ),
  );

  $effect(() => {
    void attempt;
    if (!open || !hcp || credit) return;
    let current = true;
    failed = false;
    void fetchReferenceLibrary(ASSET_BASE).then(
      (library) => {
        if (current) credit = library.hcpAcknowledgement;
      },
      (error: unknown) => {
        console.error(error);
        if (current) failed = true;
      },
    );
    return () => {
      current = false;
    };
  });
  function reset() {
    limit = page;
    expanded = '';
  }
  function choose(value: string) {
    a = value;
    if (!second) b = '';
    reset();
  }
  async function show(region: Region) {
    open = false;
    await tick();
    inspect(region);
  }
  function download() {
    downloadText(
      territoriesCsv(manifest, visible, first, second),
      'planum-' + manifest.anatomy.id + '-' + section + '-territories.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

<div class="browser">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1">{t(lang, 'territories').browser}</h2>
    {/snippet}
    {#if open}
      <div class="context">
        <span>{manifest.anatomy.display_name} · {names[atlas]} · {names[detail]}</span>
        <ExternalLink href={data.citation} {lang}>Liu et al. (2023)</ExternalLink>
      </div>
      <p class="note">{copy.caution}</p>
      <div class="filters">
        <div>
          <label for={uid + '-a'}>{copy.first}</label>
          <Select id={uid + '-a'} {groups} value={a} onchange={choose} />
        </div>
        <div>
          <label for={uid + '-b'}>{copy.second}</label>
          <Select
            id={uid + '-b'}
            groups={[{ options: [{ value: '', label: copy.none }] }, ...alternatives]}
            value={b}
            onchange={(value) => {
              b = value;
              reset();
            }}
          />
        </div>
        <div>
          <SearchField
            label={copy.search}
            clearLabel={copy.clear}
            {query}
            controls={uid + '-list'}
            showShortcut={false}
            onquery={(value) => {
              query = value;
              reset();
            }}
          />
        </div>
        <div>
          <label for={uid + '-side'}>{copy.side}</label>
          <Select
            id={uid + '-side'}
            value={side}
            options={[
              { value: '', label: copy.any },
              ...Object.entries(sides).map(([value, label]) => ({ value, label })),
            ]}
            onchange={(value) => {
              side = value;
              reset();
            }}
          />
        </div>
      </div>
      <ChoiceGroup
        label={copy.basis}
        options={tabs}
        bind:value={
          () => section,
          (next) => {
            section = next;
            reset();
          }
        }
      />
      <div class="description">
        {#if section === 'near' && data.small}
          <p>
            {copy.near(
              withUnit(data.small.under_mm3, 'mm³', lang),
              withUnit(data.small.radius_mm, 'mm', lang),
            )}
          </p>
        {:else}
          <p>
            {section === 'cortex' ? copy.vertices : copy.voxels}
            {second ? copy.paired : copy.order}
          </p>
          {#if !data.small && section === 'structures'}<p>{copy.unavailable}</p>{/if}
          {#if containsCerebellar}<p class="warning">{copy.cerebellar}</p>{/if}
        {/if}
      </div>
      <Disclosure summary={copy.sources}>
        <div class="notes">
          <p>{copy.grouping}</p>
          <p>{copy.limits}</p>
          <p>{(section === 'near' ? copy.nearbyFloor : copy.floor)(withUnit(1, '%', lang))}</p>
          <div class="links">
            <ExternalLink href={data.citation} {lang}>
              Liu et al. (2023) · {data.license}
            </ExternalLink>
            <ExternalLink href={anatomySource(manifest)} {lang}>
              {manifest.anatomy.display_name}
            </ExternalLink>
            {#each records as href (href)}
              <ExternalLink {href} {lang}>{href.replace('https://doi.org/', '')}</ExternalLink>
            {/each}
            <ExternalLink
              href={ASSET_BASE + 'models/' + manifest.anatomy.id + '/manifest.json'}
              {lang}
            >
              {copy.file}
            </ExternalLink>
            <MethodsLink page="territory" {lang} />
          </div>
          {#if hcp}
            {#if credit}<p>{credit}</p>{:else}<ExternalLink
                href={ASSET_BASE + 'references.json'}
                {lang}
              >
                {copy.credit}
              </ExternalLink>
              {#if failed}
                <p role="alert">{copy.creditFailed}</p>
                <button type="button" onclick={() => attempt++}>{t(lang, 'viewport').retry}</button>
              {/if}
            {/if}
          {/if}
        </div>
      </Disclosure>
      <div class="bar">
        <strong role="status">{count(visible.length, 'region', lang)}</strong>
        {#if visible.length}<button type="button" onclick={download}>{copy.download}</button>{/if}
      </div>
      <div id={uid + '-list'}>
        {#each visible.slice(0, limit) as row (row.region.id)}
          {@const r = row.region}
          {@const current = expanded === r.id}
          <section>
            <button
              type="button"
              class="row"
              aria-expanded={current}
              aria-controls={current ? uid + '-details' : undefined}
              onclick={() => (expanded = current ? '' : r.id)}
            >
              <span class="region">
                {row.name} <span class="side">· {sides[r.hemisphere]}</span>
              </span>
              {#if row.a !== null}
                <span class="chart" aria-hidden="true">
                  {#each r.territories ?? [] as entry (entry.territory)}
                    <span
                      style:width={entry.fraction * 100 + '%'}
                      style:background={networkCss(branches.get(entry.territory)!.color)}
                    ></span>
                  {/each}
                  {#if row.omitted}<span class="omitted" style:width={row.omitted * 100 + '%'}
                    ></span>{/if}
                </span>
                <span class="scores">
                  <span>A <b>{shareText(row.a, lang)}</b></span>
                  {#if row.b !== null}<span>B <b>{shareText(row.b, lang)}</b></span>{/if}
                </span>
              {/if}
            </button>
            {#if current}
              <div id={uid + '-details'} class="details">
                {#if row.a === null}<p>{copy.nearOnly}</p>{/if}
                {#each r.territories ?? r.territories_near!.map( (territory) => ({ territory, fraction: null }) ) as entry (entry.territory)}
                  {@const branch = branches.get(entry.territory)!}
                  {@const tag = first.ids.includes(branch.id)
                    ? 'A'
                    : second?.ids.includes(branch.id)
                      ? 'B'
                      : ''}
                  <div class="branch">
                    <Swatch colour={networkCss(branch.color)} />
                    <span>
                      {tag ? tag + ' · ' : ''}{lang === 'fr' ? branch.name_fr : branch.name} · {data
                        .major[branch.major].short}
                    </span>
                    {#if entry.fraction !== null}<b>{shareText(entry.fraction, lang)}</b>{/if}
                  </div>
                {/each}
                {#if row.omitted}
                  <div class="branch">
                    <span class="mark omitted"></span><span>{copy.omitted}</span><b>
                      {shareText(row.omitted, lang)}
                    </b>
                  </div>
                {/if}
                {#if r.territory_unassigned}
                  <div class="branch">
                    <span class="mark"></span><span>{copy.unassigned}</span><b>
                      {shareText(r.territory_unassigned, lang)}
                    </b>
                  </div>
                {/if}
                <button type="button" onclick={() => void show(r)}>{copy.inspect}</button>
              </div>
            {/if}
          </section>
        {:else}
          <p class="note">{copy.empty}</p>
        {/each}
        {#if visible.length > limit}
          <button type="button" onclick={() => (limit += page)}>
            {copy.more} · {limit} / {visible.length}
          </button>
        {/if}
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .browser :global(.dialog) {
      width: min(820px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    h2,
    p {
      margin: 0;
    }
    .context,
    .links,
    .bar,
    .scores {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    .context,
    .bar {
      justify-content: space-between;
    }
    .context {
      margin: var(--space-3) 0 var(--space-1);
      font-weight: 600;
    }
    .note,
    .notes,
    .description,
    .side {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      font-weight: 400;
    }
    .description,
    .notes {
      display: grid;
      gap: var(--space-2);
      margin-block: var(--space-2);
    }
    .warning {
      color: var(--text-primary);
    }
    .filters {
      margin-block: var(--space-3);
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-2) var(--space-4);
    }
    .filters > div {
      min-width: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
    .filters label,
    .filters :global(.search-label) {
      font-weight: 600;
      margin: 0;
      font-size: var(--text-ui);
    }
    .filters :global(select) {
      width: 100%;
      min-width: 0;
      text-overflow: ellipsis;
    }
    .browser :global(.segmented.choice-group [role='radio']) {
      flex: 1;
      white-space: normal;
      height: auto;
      min-height: calc(var(--control-height) - 4px);
      padding: var(--space-1);
    }
    button {
      padding: var(--space-1) 0;
      min-height: var(--control-height);
      border: 0;
      background: transparent;
      cursor: pointer;
      text-align: left;
      font: inherit;
      color: var(--accent);
    }
    section {
      border-top: 1px solid var(--border-subtle);
    }
    .row {
      width: 100%;
      color: var(--text-primary);
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 11.5em;
      align-items: center;
      column-gap: var(--space-4);
      padding: var(--space-3) var(--space-2) var(--space-3) var(--space-5);
      position: relative;
    }
    .row::before {
      content: '';
      position: absolute;
      left: 4px;
      top: calc(50% - 3px);
      width: 6px;
      height: 6px;
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(-45deg);
    }
    .row[aria-expanded='true']::before {
      transform: rotate(45deg);
    }
    .row[aria-expanded='true'],
    .details {
      background: var(--surface-tonal);
    }
    .region:only-child {
      grid-column: 1 / -1;
    }
    .chart,
    .mark {
      background: var(--border-control);
      border-radius: var(--radius-mark);
    }
    .chart {
      display: flex;
      overflow: hidden;
      height: 9px;
    }
    .scores {
      justify-content: flex-end;
      color: var(--text-secondary);
    }
    .scores span {
      white-space: nowrap;
    }
    b {
      color: var(--text-primary);
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .details {
      padding: 0 var(--space-3) var(--space-1) var(--space-5);
    }
    .branch {
      display: grid;
      grid-template-columns: 10px minmax(0, 1fr) auto;
      gap: var(--space-2);
      padding-block: 2px;
    }
    .mark {
      height: 10px;
      margin-top: 5px;
    }
    .omitted {
      background: repeating-linear-gradient(
        135deg,
        var(--text-secondary) 0 1px,
        var(--surface-base) 1px 3px
      );
    }
    @media (hover: hover) and (pointer: fine) {
      .row:hover {
        background: var(--surface-tonal);
      }
      button:not(.row):hover {
        text-decoration: underline;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .browser :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 620px) {
      .row {
        grid-template-columns: minmax(0, 1fr) auto;
        gap: var(--space-1) var(--space-2);
      }
      .region {
        grid-column: 1 / -1;
      }
      .scores {
        gap: var(--space-2);
        font-size: var(--text-caption);
      }
      .filters {
        gap: var(--space-2);
      }
      .filters > div:nth-child(-n + 2) {
        grid-column: 1/-1;
      }
    }
    @media (max-width: 390px) {
      .browser :global(.segmented.choice-group [role='radio']) {
        font-size: var(--text-caption);
      }
    }
  }
</style>
