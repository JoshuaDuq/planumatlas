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

test.each([false, true])('a failed chunk is retried only on request, retry=%s', async (retry) => {
  const error = new Error('offline');
  const component = () => {};
  const read = vi.fn(async () => ({ default: component })).mockRejectedValueOnce(error);
  const lazy = createLazyComponent(read, { retry });
  const first = lazy.load();
  await expect(first).rejects.toBe(error);
  expect(lazy.view.component).toBeNull();
  if (retry) {
    await lazy.load();
    expect(lazy.view.component).toBe(component);
    expect(read).toHaveBeenCalledTimes(2);
  } else {
    expect(lazy.load()).toBe(first);
    expect(read).toHaveBeenCalledOnce();
  }
});
