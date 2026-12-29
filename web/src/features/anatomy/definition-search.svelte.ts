import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// Chunks of their own: the first search fetches the labels of the donor sections, and the first one
// no region's name answers, the definitions.
const definitions = createLazyComponent(
  () => import('../../lib/core/catalog/definition-search.ts'),
);
const sections = createLazyComponent(() => import('../../lib/core/catalog/section-search.ts'));

export const definitionSearch = definitions.view;
export const sectionSearch = sections.view;

export const loadSectionSearch = sections.load;
export const loadDefinitionSearch = () => Promise.all([definitions.load(), sections.load()]);
