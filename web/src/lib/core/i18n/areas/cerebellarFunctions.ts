export const en = {
  heading: 'Functional regions',
  basis: 'Share of the selected structure’s voxels in each functional region.',
  browser: 'Compare cerebellar lobules',
  unassigned: (share: string) => `${share} lies in no region the atlas draws on this brain.`,
  caveat:
    'A group atlas from seven task-based fMRI datasets (Nettekoven et al. 2024), registered onto this brain from the SUIT template: not this brain’s measured function. Registration places borders a few millimetres off, and individual functional borders differ from the group’s. The atlas has no vestibular region, so lobule X lists other regions although it belongs to the vestibulocerebellum.',
};

export const fr: typeof en = {
  heading: 'Régions fonctionnelles',
  basis: 'Part des voxels de la structure sélectionnée dans chaque région fonctionnelle.',
  browser: 'Comparer les lobules cérébelleux',
  unassigned: (share: string) =>
    `${share} ne se trouve dans aucune région que l’atlas trace sur ce cerveau.`,
  caveat:
    'Un atlas de groupe issu de sept jeux de données d’IRMf de tâches (Nettekoven et al. 2024), recalé sur ce cerveau depuis le gabarit SUIT\u202f: pas la fonction mesurée de ce cerveau. Le recalage décale les limites de quelques millimètres, et les limites fonctionnelles individuelles diffèrent de celles du groupe. L’atlas n’a pas de région vestibulaire\u202f: le lobule X indique donc d’autres régions, bien qu’il appartienne au vestibulocervelet.',
};
