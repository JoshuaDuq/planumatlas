<script lang="ts">
  import { tick } from 'svelte';
  import type { Circuit, CircuitDiagram } from '../../lib/core/learning/catalog.ts';
  import type { Language } from '../../lib/types/index.ts';
  import {
    origins,
    routesFrom,
    destinations,
    traceRoutes,
    routeResult,
    type Change,
  } from '../../lib/core/learning/signed-routes.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/sign-trace.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    circuit,
    lang,
    inspect,
  }: {
    open?: boolean;
    instant?: boolean;
    circuit: Circuit;
    lang: Language;
    inspect: (index: number) => Promise<boolean>;
  } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const labels = $derived(t(lang, 'circuits'));
  const diagram = $derived(circuit.diagram!);
  const arrows = { up: '↑', down: '↓' };
  const directions: Change[] = ['up', 'down'];
  let input = $state<Change>('up');
  let source = $state('cortex');
  let target = $state('thalamus');
  // null keeps all steps visible when changing to a path of a different length.
  let position = $state<number | null>(null);
  const paths = $derived(routesFrom(diagram, source));
  const targets = $derived(destinations(diagram, paths));
  const traces = $derived(traceRoutes(paths, target, input));
  const length = $derived(Math.max(...traces.map((route) => route.length)));
  const step = $derived(position ?? length);
  const result = $derived(routeResult(traces, step));
  const name = (id: string) => diagram.nodes.find((n) => n.step === id)!.label[lang];
  const options = (nodes: CircuitDiagram['nodes']) =>
    nodes.map((n) => ({ value: n.step, label: n.label[lang] }));
  const pubmed = (pmid: string) => 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
  function startAt(id: string) {
    source = id;
    if (!targets.some((n) => n.step === target)) target = 'thalamus';
    if (position !== null) position = 0;
  }
  function advance(next: number) {
    if (next >= 0 && next <= length) position = next === length ? null : next;
  }
  async function show(id: string) {
    const index = circuit.steps.findIndex((s) => s.id === id);
    open = false;
    await tick();
    await inspect(index);
  }
</script>

{#snippet node(id: string, change: Change | null)}
  <div class="landmark">
    <button type="button" aria-label={copy.inspect(name(id))} onclick={() => void show(id)}>
      {name(id)}
    </button>
    <strong class:unknown={!change}>
      {change ? arrows[change] + ' ' + copy.change[change] : '?'}{#if !change}<span
          class="visually-hidden"
        >
          {copy.hidden}
        </span>{/if}
    </strong>
  </div>
{/snippet}

<div class="tracer">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id} tabindex="-1">{labels.trace}</h2>{/snippet}
    {#if open}
      <div class="content">
        <h3>{circuit.name[lang]}</h3>
        <p>{copy.rules}</p>
        <div class="controls">
          <div>
            <label for={uid + '-source'}>{copy.from}</label>
            <Select
              id={uid + '-source'}
              options={options(origins(diagram))}
              value={source}
              onchange={startAt}
            />
          </div>
          <div>
            <label for={uid + '-target'}>{copy.to}</label>
            <Select
              id={uid + '-target'}
              options={options(targets)}
              value={target}
              onchange={(v) => {
                target = v;
                if (position !== null) position = 0;
              }}
            />
          </div>
          <div class="input">
            <span>{copy.input}</span>
            <ChoiceGroup
              label={copy.input}
              options={directions.map((value) => ({
                value,
                label: arrows[value] + ' ' + copy.change[value],
              }))}
              bind:value={input}
            />
          </div>
        </div>
        <div class="line steps">
          <button type="button" aria-disabled={step === 0} onclick={() => advance(0)}>
            {copy.start}
          </button>
          <button type="button" aria-disabled={step === 0} onclick={() => advance(step - 1)}>
            ‹ {copy.back}
          </button>
          <button type="button" aria-disabled={step === length} onclick={() => advance(step + 1)}>
            {copy.next} ›
          </button>
          <button type="button" aria-disabled={step === length} onclick={() => advance(length)}>
            {copy.all}
          </button>
        </div>
        <div class="outcome" role="status">
          <p>
            {copy.progress(step, length)} ·
            <strong>
              {result === null
                ? copy.reveal
                : result === 'opposite'
                  ? copy.opposite(name(target))
                  : copy.result(name(target), result === 'up')}
            </strong>
          </p>
          {#if step > 0 && !result}
            <p>
              {#each traces as route, i (i)}
                {@const hop = route[Math.min(step, route.length) - 1]!}
                {i ? ' · ' : ''}{name(hop.edge.to)}
                {arrows[hop.current]}
                {copy.change[hop.current]}
              {/each}
            </p>
          {/if}
          <p class="note">{copy.limits}</p>
        </div>
        <p class="note">{copy.open}</p>
        <div class="routes" class:two={traces.length > 1}>
          {#each traces as route, index (index)}
            <section>
              <h3>
                {traces.length === 1
                  ? copy.route
                  : route.some((link) => link.edge.to === 'gpe')
                    ? copy.indirect
                    : copy.direct}
              </h3>
              {@render node(source, input)}
              {#each route as link, i (link.edge.to)}
                {@const excitatory = link.edge.sign === 'excitatory'}
                <div class="hop" class:active={i === step - 1}>
                  <div class="projection">
                    <span class="sign" class:excitatory>
                      {excitatory ? '+' : '−'}
                      {labels.sign[link.edge.sign]}
                    </span>
                    <span>{excitatory ? copy.keep : copy.flip}</span>
                    <span class="cite">
                      <ExternalLink {lang} href={pubmed(link.study.pmid)}>
                        {link.study.source}
                      </ExternalLink> · {copy.animal[link.study.animal]}
                    </span>
                  </div>
                  {@render node(link.edge.to, i < step ? link.current : null)}
                </div>
              {/each}
            </section>
          {/each}
        </div>
        <Disclosure summary={copy.evidence}>
          <div class="notes">
            <p>{copy.reason}</p>
            <p>
              {copy.caution}
              <ExternalLink {lang} href={pubmed('16177028')}>Kita et al. (2005)</ExternalLink>
            </p>
            <p>
              {copy.branch}
              <ExternalLink {lang} href={pubmed('16087877')}>
                Lévesque &amp; Parent (2005)
              </ExternalLink>
            </p>
            <MethodsLink page="circuits" {lang} />
          </div>
        </Disclosure>
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .tracer :global(.dialog) {
      width: min(860px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    .content,
    .notes,
    .outcome {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin-block: var(--space-3);
    }
    h2,
    h3,
    p {
      margin: 0;
    }
    h3,
    strong {
      font-size: var(--text-ui);
      font-weight: 600;
    }
    button {
      background: none;
      color: var(--accent);
      text-align: left;
      border: 0;
      padding: 0;
      min-height: var(--control-height);
      font: inherit;
      cursor: pointer;
    }
    button[aria-disabled='true'] {
      color: var(--text-tertiary);
      opacity: 0.72;
      cursor: default;
    }
    .line,
    .landmark,
    .projection {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    .controls {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      align-items: end;
      gap: var(--space-2);
    }
    .controls > div {
      display: grid;
      min-width: 0;
      gap: var(--space-1);
    }
    .controls label,
    .input > span,
    .note,
    .notes,
    .projection,
    .unknown {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .steps {
      justify-content: space-between;
      border-top: 1px solid var(--border-subtle);
    }
    .outcome {
      margin: 0;
      padding: var(--space-2) var(--space-3);
      gap: var(--space-1);
      background: var(--surface-tonal);
      border-radius: var(--radius-control);
    }
    .routes {
      display: grid;
      align-items: start;
      gap: var(--space-4);
    }
    .two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    section h3 {
      padding-block: var(--space-1);
      border-bottom: 1px solid var(--border-control);
    }
    .landmark {
      justify-content: space-between;
      border-bottom: 1px solid var(--border-subtle);
      padding-inline: var(--space-2);
    }
    .landmark button {
      flex: 1;
      min-width: 0;
    }
    .landmark strong {
      white-space: nowrap;
    }
    .projection {
      margin-left: var(--space-3);
      padding: var(--space-1) var(--space-2);
      border-left: 2px solid var(--border-control);
    }
    .sign {
      font-weight: 600;
      color: var(--sign-inhibitory);
    }
    .sign.excitatory {
      color: var(--sign-excitatory);
    }
    .active .landmark {
      background: var(--accent-wash);
    }
    @media (hover: hover) and (pointer: fine) {
      button:not([aria-disabled='true']):hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .tracer :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 680px) {
      .controls {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .input {
        grid-column: 1/-1;
      }
      .two {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 500px) {
      .steps {
        display: grid;
        grid-template-columns: auto auto;
      }
      .steps button:nth-child(even) {
        text-align: right;
      }
      .controls {
        grid-template-columns: minmax(0, 1fr);
      }
      .controls > div:not(.input) {
        grid-template-columns: 6em minmax(0, 1fr);
        align-items: center;
      }
    }
  }
</style>
