import { flushSync } from 'svelte';
import { expect, test, vi } from 'vitest';
import { codeOf } from '../i18n/errors.ts';
import { judgeLostFile } from './lost-file.svelte.ts';

test('a panel showing a lost chunk corrects its reason once the server answers', async () => {
  let answer!: (response: Response) => void;
  vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const error = new TypeError('Failed to fetch dynamically imported module');
  const judged = judgeLostFile(error);
  const codes: unknown[] = [];
  const stop = $effect.root(() => {
    $effect(() => void codes.push(codeOf(error)));
  });
  flushSync();
  expect(codes).toEqual(['asset-fetch']);
  answer(new Response(null));
  await judged;
  flushSync();
  stop();
  expect(codes).toEqual(['asset-fetch', 'asset-updated']);
});
