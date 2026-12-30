// The chip under the pointer, driven by the engine's hover event.
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import * as mri from '../../lib/core/i18n/areas/mri.ts';
import type { EngineEvents } from '../../lib/engine/api.ts';
import type { HoverEvent, Region } from '../../lib/types/index.ts';
import HoverChip from './HoverChip.svelte';

afterEach(cleanup);

async function chip(lang: 'en' | 'fr' = 'en') {
  let hover!: (event: HoverEvent) => void;
  const engine = {
    on(type: keyof EngineEvents, listener: (event: never) => void) {
      if (type === 'hover') hover = listener as typeof hover;
      return () => {};
    },
  };
  const view = { lang, surfaceColor: 'atlas', paint: null, selectedFunction: null } as const;
  const sources = {
    regions: new Map(),
    cabNp: null,
    domains: null,
    catalogName: () => undefined,
    canSelect: () => true,
  };
  await render(HoverChip, { engine, view, sources });
  const label = document.getElementById('hover-label')!;
  return { hover, said: () => (label.hidden ? null : label.textContent) };
}
const position = { x: 40, y: 40 };
const insula = { id: 'wm:left:35', label: 'White matter of the insula', hemisphere: 'left' };

test('white matter without a region is named with its side, as the Linked MRI names it', async () => {
  const { hover, said } = await chip();
  hover({ region: null, position, whiteMatter: 'left' });
  expect(said()).toBe('Cerebral white matter · Left');
  expect(said()).toContain(mri.en.tissueNames['Left-Cerebral-White-Matter']);
  hover({ region: insula as Region, position });
  expect(said()).toBe('White matter of the insula · Left');
  hover({ region: null, position });
  expect(said()).toBeNull();
  cleanup();
  const french = await chip('fr');
  french.hover({ region: null, position, whiteMatter: 'right' });
  expect(french.said()).toBe('Substance blanche cérébrale · Droite');
});

test('Escape dismisses it over white matter until the pointer is on something else', async () => {
  const { hover, said } = await chip();
  hover({ region: null, position, whiteMatter: 'left' });
  await userEvent.keyboard('{Escape}');
  expect(said()).toBeNull();
  hover({ region: null, position: { x: 50, y: 40 }, whiteMatter: 'left' });
  expect(said()).toBeNull();
  hover({ region: null, position, whiteMatter: 'right' });
  expect(said()).toBe('Cerebral white matter · Right');
});
