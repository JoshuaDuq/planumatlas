export type DownloadState<T> =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: unknown };

/** Start on demand, keeping the result or failure until an explicit retry after failure. */
export function createDownload<T>() {
  let state = $state.raw<DownloadState<T>>({ status: 'idle' });

  return {
    get state() {
      return state;
    },
    get data() {
      return state.status === 'ready' ? state.data : null;
    },
    load(read: () => Promise<T>, retry = false): void {
      if (state.status !== 'idle' && !(retry && state.status === 'error')) return;
      state = { status: 'loading' };
      read().then(
        (data) => (state = { status: 'ready', data }),
        (error: unknown) => {
          state = { status: 'error', error };
          console.error(error);
        },
      );
    },
  };
}
