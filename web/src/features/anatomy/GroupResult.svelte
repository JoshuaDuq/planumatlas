<!--
  A group of the tree among the search results: its name and how many regions it lists, as its row in
  the tree has them. A group on cuts only says so, since a system can have the same name.
-->
<script lang="ts">
  import type { CatalogGroup } from '../../lib/core/catalog/catalog.ts';
  import { count } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';

  interface Props {
    lang: Language;
    group: CatalogGroup;
    /** The group as the tree names it. */
    label: string;
    /** The words of the query its name shows. */
    query: string;
  }

  let { lang, group, label, query }: Props = $props();

  const regions = $derived(count(group.rows.length, 'region', lang));
  const detail = $derived(
    group.kind === 'tissue' ? `${regions} · ${t(lang, 'navigator').cutOnly}` : regions,
  );
</script>

<!-- One hidden sentence is the option's name, as a region's is. -->
<span class="group-result" data-hidden={!group.rows.some((row) => row.visible) || undefined}>
  <span class="line" aria-hidden="true">
    <span class="chevron"></span>
    <span class="name"><QueryMatch text={label} {query} /></span>
    <span class="detail measure">{detail}</span>
  </span>
  <span class="visually-hidden">{label}, {detail}</span>
</span>

<style>
  @layer features {
    .group-result {
      display: block;
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      align-content: center;
      gap: 0 var(--space-2);
      /* One line stands in the middle of a row as tall as the tree's. */
      min-height: calc(var(--row-height) - 2 * var(--space-2));
      line-height: var(--lh-ui);
    }
    .chevron {
      align-self: center;
    }
    .name {
      flex: 1;
      min-width: min-content;
      overflow-wrap: anywhere;
      font-weight: 500;
    }
    .detail {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .group-result[data-hidden] :is(.name, .detail) {
      color: var(--text-tertiary);
    }
  }
</style>
