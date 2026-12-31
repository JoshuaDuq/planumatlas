export const en = {
  title: 'Atlas explorer',
  clearSearch: 'Clear search',
  practice: 'Practice',
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',
  downloadTable: 'Download table as CSV',
  tableDownloaded: 'Region table CSV downloaded.',
  searchLabel: 'Search regions',
  searchResults: 'Search results',
  browseAnatomy: 'Browse anatomy',
  cortex: 'Cortex',
  subcortical: 'Subcortical',
  cutOnly: 'On cuts only',
  // Destrieux lobes, HCP-MMP networks and structure systems can share a name.
  groupIn: {
    lobe: (name: string) => `${name} lobe`,
    network: (name: string) => `${name} network`,
    system: (name: string) => `${name} system`,
  },
  scope: 'Browse',
  scopeWhole: 'Whole brain',
  scopeSystem: 'By system',
  system: 'System',
  allSystems: 'All internal structures',
  noMatch: (q: string) => `No match for “${q}”`,
  // Under a list that shows its first rows; the count is every row.
  showAll: (count: number) => `Show all ${count}`,
  noMatchHint:
    'Cranial nerves, meninges, cisterns and blood vessels are not drawn. Try another spelling or a synonym, or look under Deficits for symptoms and syndromes.',
  showingCapped: (shown: number, total: string) =>
    `Showing ${shown} of ${total}. Refine the search to narrow it.`,
  matchesInOther: (countText: string, atlas: string) => `${countText} in ${atlas}. `,
  noMatchHere: (q: string, atlas: string) => `No region matches “${q}” in ${atlas}`,
  switchToAtlas: (atlas: string) => `Switch to ${atlas}`,
  // The other tabs that find the words: the empty list's title beside them, the sentence said,
  // and the line under the field, whose buttons show the tab and the number alone.
  noMatchInTab: (q: string, tab: string) => `No match for “${q}” in ${tab}`,
  matchesInTab: (countText: string, tab: string) => `${countText} in ${tab}. `,
  inOtherTabs: 'Also in:',
  showInTab: (tab: string, countText: string) => `Show in ${tab}, ${countText}`,
  // An on-screen region found through a part it holds, or a structure it stands in for.
  includes: (name: string) => `includes ${name}`,
  // The heading over the matches another structure set holds, after those on screen.
  alsoIn: (set: string) => `Also in ${set}`,
  inAtlas: (atlas: string) => `In ${atlas}`,
  // The heading over regions whose definition, not name, holds the words searched for.
  namedInDefinition: 'Named in the definition of',
  /** The heading of the names a misspelt search comes close to, and what is said before them. */
  didYouMean: 'Did you mean',
  // Three numbers typed in the search open Add › Coordinate with them.
  placeCoordinate: (entry: string) => `Place ${entry}`,
  placeCoordinateNote: 'As an MNI coordinate, in the template you choose',
  rowHiddenAria: (name: string, side: string, reason: string) =>
    `${name}, ${side}: ${reason}. Activate to reveal.`,
  rowUnavailableAria: (name: string, side: string, reason: string) =>
    `${name}, ${side}, not shown: ${reason}.`,
};

export const fr: typeof en = {
  title: 'Explorateur d’atlas',
  clearSearch: 'Effacer la recherche',
  practice: 'Exercices',
  expandAll: 'Tout déplier',
  collapseAll: 'Tout replier',
  downloadTable: 'Télécharger le tableau en CSV',
  tableDownloaded: 'Fichier CSV du tableau des régions téléchargé.',
  searchLabel: 'Rechercher des régions',
  searchResults: 'Résultats de recherche',
  browseAnatomy: 'Parcourir l’anatomie',
  cortex: 'Cortex',
  subcortical: 'Sous-cortical',
  cutOnly: 'En coupe seulement',
  groupIn: {
    lobe: (name: string) => `Lobe ${name.toLocaleLowerCase('fr')}`,
    network: (name: string) => `Réseau ${name.toLocaleLowerCase('fr')}`,
    system: (name: string) => `Système ${name.toLocaleLowerCase('fr')}`,
  },
  scope: 'Parcourir',
  scopeWhole: 'Cerveau entier',
  scopeSystem: 'Par système',
  system: 'Système',
  allSystems: 'Toutes les structures internes',
  noMatch: (q: string) => `Aucun résultat pour « ${q} »`,
  showAll: (count: number) => `Afficher les ${count}`,
  noMatchHint:
    'Les nerfs crâniens, les méninges, les citernes et les vaisseaux sanguins ne sont pas représentés. Essayez une autre orthographe ou un synonyme, ou cherchez les symptômes et syndromes sous Déficits.',
  showingCapped: (shown: number, total: string) =>
    `Affichage de ${shown} sur ${total}. Affinez la recherche pour restreindre.`,
  matchesInOther: (countText: string, atlas: string) => `${countText} dans ${atlas}. `,
  noMatchHere: (q: string, atlas: string) => `Aucun résultat pour « ${q} » dans ${atlas}`,
  switchToAtlas: (atlas: string) => `Passer à ${atlas}`,
  noMatchInTab: (q: string, tab: string) =>
    `Aucun résultat pour «\u00a0${q}\u00a0» dans l’onglet ${tab}`,
  matchesInTab: (countText: string, tab: string) => `${countText} dans l’onglet ${tab}. `,
  inOtherTabs: 'Aussi dans\u202f:',
  showInTab: (tab: string, countText: string) => `Afficher dans l’onglet ${tab}, ${countText}`,
  includes: (name: string) => `comprend ${name}`,
  alsoIn: (set: string) => `Aussi dans ${set}`,
  inAtlas: (atlas: string) => `Dans ${atlas}`,
  namedInDefinition: 'Cité dans la définition de',
  didYouMean: 'Vouliez-vous dire',
  placeCoordinate: (entry: string) => `Placer ${entry}`,
  placeCoordinateNote: 'Comme coordonnée MNI, dans le gabarit de votre choix',
  rowHiddenAria: (name: string, side: string, reason: string) =>
    `${name}, ${side} : ${reason}. Activer pour afficher.`,
  rowUnavailableAria: (name: string, side: string, reason: string) =>
    `${name}, ${side}, non affiché : ${reason}.`,
};
