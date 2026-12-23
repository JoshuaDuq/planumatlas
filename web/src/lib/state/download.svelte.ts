export type DownloadState<T> =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: unknown };

/** Start on demand, keeping the result or failure until an explicit retry after failure. */
export function createDownload<T>() {
  let state = $state.raw<DownloadState<T>>({ status: 'idle' });
  let settled = Promise.resolve();

  return {
    get state() {
      return state;
    },
    get data() {
      return state.status === 'ready' ? state.data : null;
    },
    /** Resolves once the download has succeeded or failed. */
    load(read: () => Promise<T>, retry = false): Promise<void> {
      if (state.status !== 'idle' && !(retry && state.status === 'error')) return settled;
      state = { status: 'loading' };
      settled = read().then(
        (data) => {
          state = { status: 'ready', data };
        },
        (error: unknown) => {
          state = { status: 'error', error };
          console.error(error);
        },
      );
      return settled;
    },
  };
}
