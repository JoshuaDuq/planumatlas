import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The definitions and the labels of the donor sections are chunks of their own, fetched by the first
// search no region's name answers.
const definitions = createLazyComponent(
  () => import('../../lib/core/catalog/definition-search.ts'),
);
const sections = createLazyComponent(() => import('../../lib/core/catalog/section-search.ts'));

export const definitionSearch = definitions.view;
export const sectionSearch = sections.view;

export const loadDefinitionSearch = () => Promise.all([definitions.load(), sections.load()]);
