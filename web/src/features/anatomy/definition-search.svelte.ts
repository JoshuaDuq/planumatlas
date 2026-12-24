import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';

// The definitions are a chunk of their own, fetched by the first search no region's name answers.
const lazy = createLazyComponent(() => import('../../lib/core/catalog/definition-search.ts'));

export const definitionSearch = lazy.view;

export const loadDefinitionSearch = lazy.load;
