import { expect, test, vi } from 'vitest';
import { createLazyComponent } from './lazy-component.svelte.ts';

test('opening a chunk twice shares its import and keeps its component', async () => {
  const component = () => {};
  const read = vi.fn(async () => ({ default: component }));
  const lazy = createLazyComponent(read);
  expect(lazy.view.component).toBeNull();
  expect(read).not.toHaveBeenCalled();
  const first = lazy.load();
  expect(lazy.load()).toBe(first);
  await first;
  expect(lazy.view.component).toBe(component);
  expect(lazy.load()).toBe(first);
  expect(read).toHaveBeenCalledOnce();
});

test('a failed import is reported once and asked for again at the next load', async () => {
  const error = new Error('offline');
  const component = () => {};
  const read = vi.fn(async () => ({ default: component })).mockRejectedValueOnce(error);
  const lazy = createLazyComponent(read);
  await expect(lazy.load()).rejects.toBe(error);
  expect(lazy.view.component).toBeNull();
  await lazy.load();
  expect(lazy.view.component).toBe(component);
  expect(read).toHaveBeenCalledTimes(2);
});
