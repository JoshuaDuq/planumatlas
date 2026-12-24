// The counts by aphasia type under Stroke cases, fetched with the section (BUILD-15).
export const en = {
  byType: 'At least half of it damaged, by aphasia type',
  ofTested: (covered: number, tested: number) => `${covered} of ${tested}`,
  byTypeNote: (window: string) =>
    `Each count is out of everyone in the cohort with that type, tested ${window}.`,
};

export const fr: typeof en = {
  byType: 'Atteinte au moins à moitié, par type d’aphasie',
  ofTested: (covered: number, tested: number) => `${covered} sur ${tested}`,
  byTypeNote: (window: string) =>
    `Chaque nombre est rapporté à toutes les personnes de la cohorte ayant ce type, évaluées ${window}.`,
};
