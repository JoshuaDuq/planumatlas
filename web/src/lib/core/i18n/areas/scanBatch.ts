/**
 * Several scans measured into one table, in the scan dialog (features/scan/ScanBatch.svelte), whose
 * heading is `scan.dialog.measuring`. Loaded with that view, off the first visit (BUILD-15).
 */
export const en = {
  lead: 'Each scan is segmented and fitted as when it is opened alone, one at a time, without the registration or the cerebellar lobules. Only its measurements are kept.',
  // The queue's progress bar, then the scans ended of all beside its figure.
  progress: 'Scans measured',
  ended: (ended: number, total: number) => `${ended} of ${total} scans`,
  // The list's name, then a scan's state; a measured scan says how its cortex was made.
  scans: 'Scans',
  waiting: 'Waiting',
  failed: 'Not measured',
  cancelled: 'Cancelled',
  // A measured scan's command once the queue has ended, and the note under the list.
  open: 'Open',
  openNote: 'Open processes a scan again and opens it as the subject.',
  // Beside Cancel while the queue runs.
  continues: 'You can close this window. The scans are measured meanwhile.',
  // Said as each scan begins, then once the queue has ended.
  begun: (scan: number, total: number, name: string) => `Scan ${scan} of ${total}: ${name}`,
  done: (measured: number, total: number) => `${measured} of ${total} scans measured.`,
};

export const fr: typeof en = {
  lead: 'Chaque IRM est segmentée et ajustée comme lorsqu’elle est ouverte seule, l’une après l’autre, sans recalage ni lobules cérébelleux. Seules ses mesures sont conservées.',
  progress: 'IRM mesurées',
  ended: (ended: number, total: number) => `${ended} sur ${total} IRM`,
  scans: 'IRM',
  waiting: 'En attente',
  failed: 'Non mesurée',
  cancelled: 'Annulée',
  open: 'Ouvrir',
  openNote: 'Ouvrir traite de nouveau une IRM et l’ouvre comme sujet.',
  continues: 'Vous pouvez fermer cette fenêtre. Les IRM sont mesurées pendant ce temps.',
  begun: (scan: number, total: number, name: string) => `IRM ${scan} sur ${total} : ${name}`,
  done: (measured: number, total: number) =>
    `${measured} ${measured > 1 ? 'IRM mesurées' : 'IRM mesurée'} sur ${total}.`,
};
