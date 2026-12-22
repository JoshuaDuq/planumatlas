<script lang="ts">
  import type { ManifestAnatomy } from '../../lib/types/index.ts';
  import type { VisualFieldTerritories } from '../../lib/core/learning/visual-field.ts';
  import {
    SWEEP_SIDES,
    SWEEP_AREAS,
    STEPS_PER_SIDE,
    areaAt,
    fieldSweep,
    sweepHeight,
    sweepCsv,
    type SweepArea,
    type SweepAxis,
  } from '../../lib/core/learning/field-sweep.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { decimal, grouped } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/field-sweep.ts';
  import * as panel from '../../lib/core/i18n/areas/visualFieldPanel.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import type { VisualFieldExplorer } from './visual-field-explorer.svelte.ts';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    model,
    anatomy,
    territories,
  }: {
    open?: boolean;
    instant?: boolean;
    model: VisualFieldExplorer;
    anatomy: ManifestAnatomy;
    territories: VisualFieldTerritories;
  } = $props();
  const uid = $props.id();
  const lang = $derived(model.lang);
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const map = $derived(lang === 'fr' ? panel.fr : panel.en);
  const record = $derived(model.retinotopy);
  const measured = $derived(record.measured_eccentricity_deg);
  const maximum = $derived(record.maximum_eccentricity_deg);
  const axes: SweepAxis[] = ['horizontal', 'vertical', 'dot'];
  let axis = $state<SweepAxis>('horizontal');
  let area = $state<SweepArea>('all');
  let extent = $state<number>();
  let selected = $state(STEPS_PER_SIDE);
  let credit = $state(''),
    failed = $state(false),
    attempt = $state(0);
  $effect(() => {
    void attempt;
    if (!open || credit) return;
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
  const dot = $derived(model.dot);
  const offset = $derived(Math.hypot(dot.x, dot.y));
  const directions = $derived(axes.filter((a) => a !== 'dot' || offset > 0));
  const direction = $derived(directions.includes(axis) ? axis : 'horizontal');
  const spans = $derived([...new Set([2, measured, 32, maximum])].sort((a, b) => a - b));
  const points = $derived(
    open ? fieldSweep(territories, dot, direction, extent ?? measured, measured) : [],
  );
  const focus = $derived(points[selected]);
  const hasSubset = $derived(
    focus && SWEEP_SIDES.some((side) => areaAt(focus!, 'all', side, 'beyond') > 0),
  );
  const ceiling = $derived(sweepHeight(points, area));
  // A template prediction: whole mm², no finer.
  function mm(v: number) {
    return v > 0 && v < 0.5 ? '<1' : grouped(Math.round(v));
  }
  function degrees(v: number) {
    return decimal(v, 2, lang, { trim: true }) + '°';
  }
  function name(value: SweepArea) {
    return value === 'all' ? copy.all : value;
  }
  function apply() {
    if (focus) {
      model.forgetReading();
      model.moveDot(focus.dot);
      open = false;
    }
  }
  function save() {
    downloadText(
      sweepCsv(points, record, anatomy),
      'planum-visual-field.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

<div class="sweep">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id} tabindex="-1">{map.sweep}</h2>{/snippet}
    {#if open && focus}
      <div class="body">
        <p>{copy.intro(degrees(dot.radius))}</p>
        <div class="settings">
          <div>
            <label for={uid + '-direction'}>{copy.axis}</label>
            <Select
              id={uid + '-direction'}
              value={direction}
              options={directions.map((value) => ({ value, label: copy.axes[value] }))}
              onchange={(v) => (axis = v as SweepAxis)}
            />
          </div>
          <div>
            <label for={uid + '-extent'}>{copy.extent}</label>
            <Select
              id={uid + '-extent'}
              value={String(extent ?? measured)}
              options={spans.map((span) => ({ value: String(span), label: '±' + degrees(span) }))}
              onchange={(v) => (extent = Number(v))}
            />
          </div>
          <div class="areas">
            <span>{copy.chart}</span>
            <ChoiceGroup
              label={copy.chart}
              options={SWEEP_AREAS.map((value) => ({ value, label: name(value) }))}
              bind:value={area}
            />
          </div>
        </div>
        <div class="line legend">
          {#each SWEEP_SIDES as side (side)}<span>
              <i class={side}></i>{copy.legend[side]}
            </span>{/each}
          <span><i class="stripes"></i>{copy.hatched(degrees(measured))}</span>
        </div>
        <div class="scale">
          {#if ceiling}{'0 – ' + mm(ceiling) + ' mm²'}{:else}{copy.zero}{/if}
        </div>
        <div class="chart" role="radiogroup" aria-label={copy.position}>
          {#each points as p, index (index)}
            <label class="sample" class:chosen={index === selected}>
              <input
                type="radio"
                name={uid}
                value={index}
                bind:group={selected}
                aria-label={degrees(p.distance) +
                  ' · ' +
                  SWEEP_SIDES.map(
                    (side) => copy.legend[side] + ' ' + mm(areaAt(p, area, side)) + ' mm²',
                  ).join(' · ')}
              />
              <span class="bars" aria-hidden="true">
                {#each SWEEP_SIDES as side (side)}
                  {@const total = areaAt(p, area, side)}
                  <span class={side} style:height={(ceiling ? (100 * total) / ceiling : 0) + '%'}>
                    <span
                      class="stripes"
                      style:height={(total ? (100 * areaAt(p, area, side, 'beyond')) / total : 0) +
                        '%'}
                    ></span>
                  </span>
                {/each}
              </span>
              <span class="tick" aria-hidden="true">{degrees(p.distance)}</span>
            </label>
          {/each}
        </div>
        <div class="line readout">
          <strong role="status">
            {copy.at(degrees(focus.distance), degrees(focus.dot.x), degrees(focus.dot.y))}
          </strong>
          <button type="button" onclick={apply}>{copy.apply}</button>
        </div>
        <table aria-label={map.territory}>
          <thead>
            <tr>
              <th scope="col">mm²</th>{#each SWEEP_SIDES as side (side)}<th scope="col">
                  {map.sideHeading(side)}
                </th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each SWEEP_AREAS as row (row)}
              <tr class:current={row === area}>
                <th scope="row">{name(row)}</th>
                {#each SWEEP_SIDES as side (side)}
                  <td>
                    {mm(areaAt(focus, row, side))}
                    {#if hasSubset}<span>
                        {copy.part}
                        {mm(areaAt(focus, row, side, 'beyond'))}
                      </span>{/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="note">{hasSubset ? copy.subset : copy.noSubset} {copy.model}</p>
        {#if Math.abs(focus.distance) + dot.radius > maximum}
          <p>{copy.partial(degrees(maximum))}</p>
        {/if}
        <div class="line sources">
          <ExternalLink href={record.method_citation} {lang}>Benson et al. (2014)</ExternalLink>
          <ExternalLink href={record.template_citation} {lang}>
            Benson &amp; Winawer (2018)
          </ExternalLink>
          <ExternalLink href={record.citation} {lang}>HCP 7T · Benson et al. (2018)</ExternalLink>
          <ExternalLink href={anatomy.source_url!} {lang}>{anatomy.display_name}</ExternalLink>
          <button type="button" onclick={save}>{copy.download}</button>
        </div>
        <Disclosure summary={copy.notes}>
          <div class="notes">
            <p>{copy.guide}</p>
            <p>{copy.method(degrees(measured))}</p>
            <div class="line">
              {record.label} · {record.license}
              <ExternalLink href={ASSET_BASE + 'models/' + anatomy.id + '/' + record.file} {lang}>
                {record.file}
              </ExternalLink>
              <MethodsLink page="visualField" {lang} />
            </div>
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
          </div>
        </Disclosure>
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .sweep :global(.dialog) {
      width: min(710px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    h2,
    p {
      margin: 0;
    }
    .body,
    .notes {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin-block: var(--space-3);
      font-variant-numeric: tabular-nums;
    }
    .settings {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.6fr) auto;
      gap: var(--space-2) var(--space-3);
      align-items: end;
    }
    .settings > div {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
    }
    .settings :global(select) {
      width: 100%;
    }
    .line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    button {
      color: var(--accent);
      cursor: pointer;
      font: inherit;
      padding: 0;
      border: none;
      background: none;
      min-height: var(--control-height);
    }
    .legend,
    .note,
    .notes,
    .scale,
    .tick,
    .sources,
    .settings label,
    .settings .areas > span,
    td span {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .legend {
      margin-top: var(--space-1);
    }
    .legend span {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
    i {
      height: 11px;
      width: 11px;
      display: inline-block;
    }
    .left {
      background: var(--accent);
    }
    .right {
      background: var(--sign-excitatory);
    }
    .stripes {
      display: block;
      background-image: repeating-linear-gradient(
        135deg,
        transparent 0 3px,
        var(--surface-base) 3px 5px
      );
    }
    i.stripes {
      background-color: var(--text-secondary);
    }
    .chart {
      display: grid;
      grid-template-columns: repeat(9, 1fr);
      border-top: 1px solid var(--border-subtle);
    }
    .sample {
      position: relative;
      display: grid;
      grid-template-rows: clamp(90px, 16vh, 156px) auto;
      text-align: center;
      cursor: pointer;
      min-width: 0;
    }
    .sample input {
      position: absolute;
      inset: 0;
      opacity: 0;
      width: 100%;
      height: 100%;
      cursor: pointer;
      margin: 0;
    }
    .sample:has(:focus-visible) {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
      z-index: 1;
    }
    .bars {
      display: flex;
      justify-content: center;
      align-items: end;
      gap: 2px;
      border-bottom: 1px solid var(--border-control);
    }
    .bars > span {
      width: 29%;
      max-width: 24px;
    }
    .tick {
      padding: var(--space-1) 0;
      white-space: nowrap;
    }
    .chosen {
      background: var(--accent-wash);
    }
    .chosen .tick {
      font-weight: 600;
      color: var(--accent);
      box-shadow: inset 0 -2px var(--accent);
    }
    .readout {
      justify-content: space-between;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: right;
    }
    th,
    td {
      padding: var(--space-1) var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
    }
    th {
      font-weight: 500;
    }
    th:first-child {
      text-align: left;
    }
    td span {
      display: inline-block;
      min-width: 7em;
    }
    .current {
      background: var(--surface-tonal);
    }
    .sources button {
      margin-inline-start: auto;
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      .sample:not(.chosen):hover {
        background: var(--surface-tonal);
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .sweep :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 565px) {
      .settings {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .areas {
        grid-column: 1/-1;
      }
      td span {
        display: block;
        min-width: 0;
      }
      .sources button {
        margin-inline-start: 0;
      }
      th,
      td {
        padding-inline: var(--space-1);
      }
    }
    @media (max-width: 420px) {
      .sample:nth-child(even):not(.chosen) .tick,
      .sample:nth-child(even).chosen + .sample .tick,
      .sample:has(+ .sample:nth-child(even).chosen) .tick {
        color: transparent;
        overflow: hidden;
      }
      .tick {
        font-size: 11px;
      }
      .sample:nth-child(even).chosen .tick {
        justify-self: center;
      }
    }
  }
</style>
