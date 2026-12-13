/** Keep one component and one import promise. Panels that offer Retry release a failed promise. */
export function createLazyComponent<T>(
  read: () => Promise<{ default: T }>,
  { retry = false } = {},
) {
  let component = $state<T | null>(null);
  let loading: Promise<void> | null = null;

  const view = {
    get component() {
      return component;
    },
  };

  function load(): Promise<void> {
    if (loading) return loading;
    const pending = read().then((module) => {
      component = module.default;
    });
    loading = retry
      ? pending.catch((error: unknown) => {
          loading = null;
          throw error;
        })
      : pending;
    return loading;
  }

  return { view, load };
}
