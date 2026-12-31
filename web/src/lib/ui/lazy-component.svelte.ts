/** Keep one component and one import promise. A failed import is released, so the next load asks again. */
export function createLazyComponent<T>(read: () => Promise<{ default: T }>) {
  let component = $state<T | null>(null);
  let loading: Promise<void> | null = null;

  const view = {
    get component() {
      return component;
    },
  };

  function load(): Promise<void> {
    loading ??= read().then(
      (module) => {
        component = module.default;
      },
      (error: unknown) => {
        loading = null;
        throw error;
      },
    );
    return loading;
  }

  return { view, load };
}

/**
 * Loads a chunk while `wanted` gives something, and again when that changes. The value is compared, not
 * what it was read from: a failed import posts a notice, and the new snapshot would ask again for ever.
 */
export function loadWhen(wanted: () => unknown, load: () => Promise<unknown>): void {
  const key = $derived(wanted());
  $effect(() => {
    if (key) void load();
  });
}
