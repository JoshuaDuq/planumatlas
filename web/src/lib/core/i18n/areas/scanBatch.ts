/**
 * Several subject folders measured into one table, in the scan dialog (features/scan/ScanBatch.svelte), whose
 * heading is `scan.dialog.measuring`. Loaded with that view, off the first visit (BUILD-15).
 */
export const en = {
  lead: 'Planum processes one subject folder at a time and keeps only the measurements.',
  report: 'The CSV includes measurements and a status row for each subject.',
  // The queue's progress bar, then the scans ended of all beside its figure.
  progress: 'Scans measured',
  ended: (ended: number, total: number) => `${ended} of ${total} scans`,
  // The list's name, then a scan's state; a measured scan says how its cortex was made.
  scans: 'Scans',
  waiting: 'Waiting',
  measured: 'Measured',
  review: 'Review warnings in Statistics',
  failed: 'Not measured',
  cancelled: 'Cancelled',
  // A measured scan's command once the queue has ended, and the note under the list.
  open: 'Open',
  openNote: 'Opening a scan processes it again.',
  // Beside Cancel while the queue runs.
  continues: 'You can close this window. The scans are measured meanwhile.',
  // Said as each scan begins, then once the queue has ended.
  begun: (scan: number, total: number, name: string) => `Scan ${scan} of ${total}: ${name}`,
  done: (measured: number, total: number) => `${measured} of ${total} scans measured.`,
};

export const fr: typeof en = {
  lead: 'Planum traite un dossier de sujet à la fois et conserve uniquement les mesures.',
  report: 'Le fichier CSV contient les mesures et une ligne indiquant le statut de chaque sujet.',
  progress: 'IRM mesurées',
  ended: (ended: number, total: number) => `${ended} sur ${total} IRM`,
  scans: 'IRM',
  waiting: 'En attente',
  measured: 'Mesurée',
  review: 'Voir les avertissements dans Statistiques',
  failed: 'Non mesurée',
  cancelled: 'Annulée',
  open: 'Ouvrir',
  openNote: 'L’ouverture d’une IRM relance son traitement.',
  continues: 'Vous pouvez fermer cette fenêtre. Les IRM sont mesurées pendant ce temps.',
  begun: (scan: number, total: number, name: string) => `IRM ${scan} sur ${total} : ${name}`,
  done: (measured: number, total: number) =>
    `${measured} ${measured > 1 ? 'IRM mesurées' : 'IRM mesurée'} sur ${total}.`,
};
