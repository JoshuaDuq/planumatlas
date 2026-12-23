import { loadClinicalProse } from '../core/clinical/load.ts';
import type { ClinicalProse } from '../core/clinical/types.ts';
import { createDownload } from './download.svelte.ts';

/**
 * The findings' and publications' text, downloaded once: at idle after the start (app/boot.ts), or
 * as soon as something shows it. Asked again after a failure, it is downloaded again.
 */
export function createClinicalProseStore(read: () => Promise<ClinicalProse> = loadClinicalProse) {
  const download = createDownload<ClinicalProse>();
  return {
    get state() {
      return download.state;
    },
    load(): Promise<void> {
      return download.load(read, true);
    },
  };
}

export type ClinicalProseStore = ReturnType<typeof createClinicalProseStore>;
