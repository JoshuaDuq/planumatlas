import { createLazyComponent } from '../../lib/ui/lazy-component.svelte.ts';
import type { UserScanStore } from '../../lib/state/user-scan.svelte.ts';

// The data popover's lists are a chunk of their own (BUILD-15): fetched on the first intent, and kept
// for every bar after.
const lazy = createLazyComponent(() => import('./DataLists.svelte'));

export const dataLists = lazy.view;

export function loadLists(): Promise<void> {
  return lazy.load();
}

/** What the Subject list reads and runs of the reader's own scan. */
export type SubjectScan = Pick<
  UserScanStore,
  | 'state'
  | 'lobulesRefused'
  | 'registrationFailure'
  | 'registerAgain'
  | 'licence'
  | 'kept'
  | 'keepsOpen'
  | 'keeping'
  | 'keep'
  | 'forget'
>;
