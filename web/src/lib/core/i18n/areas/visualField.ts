// The visual field map's name in the Circuits list; the panel's wording is in `visualFieldPanel`, fetched with it.
export const en = {
  guided: 'Guided circuits',
  maps: 'Maps',
  name: 'Visual field map',
  summary: 'Visual field ↔ V1, V2, V3, predicted',
  mapCount: (count: number) => `${count} ${count === 1 ? 'map' : 'maps'}`,
};

export const fr: typeof en = {
  guided: 'Parcours guidés',
  maps: 'Cartes',
  name: 'Carte du champ visuel',
  summary: 'Champ visuel ↔ V1, V2, V3, prédits',
  mapCount: (count: number) => `${count} ${count > 1 ? 'cartes' : 'carte'}`,
};
