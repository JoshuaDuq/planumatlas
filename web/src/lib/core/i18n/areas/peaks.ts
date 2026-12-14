export const en = {
  title: 'Table of peaks',
  intro:
    'Look up published coordinates in the Julich-Brain probability maps. Use only peaks reported in the template below. For SPM12 or an unspecified MNI template, use the single coordinate tool.',
  label: 'One x, y, z triplet per line, in mm',
  format: (n: number) =>
    'Paste up to ' +
    n +
    ' peaks, separated into columns by spaces, tabs, commas or semicolons. To include short labels, start with the header id,x,y,z and use commas, tabs or semicolons throughout.',
  source: 'Study DOI or PMID (optional)',
  reader: 'Source supplied by you',
  confirm: 'My coordinates are in',
  run: 'Look up peaks',
  clear: 'Clear input',
  privacy:
    'The table stays in memory until you reload. Opening a peak adds just that coordinate to the view link.',
  empty: 'Enter at least one coordinate.',
  invalid: 'Check the three columns and any IDs on these lines',
  limit: (n: number) => 'Split the table into groups of at most ' + n + ' peaks.',
  badSource: 'Enter a DOI or a PubMed ID, or leave the source blank.',
  check: 'Confirm the template used by the study.',
  back: 'Edit table',
  csv: 'Download all (CSV)',
  reading: 'Reading probability maps…',
  failed: 'Could not read the maps. Check your connection and try again.',
  floor: (floor: string) =>
    'All maps at or above ' +
    floor +
    ' at the nearest voxel. Maps can overlap. Their probabilities need not sum to 100%. A gap marks cortex the atlas has yet to assign.',
  note: 'These group maps describe the template point. Opening a peak places the entered coordinates on the displayed anatomy and replaces the current sphere.',
  how: (steps: number) =>
    'Each map is stored sparsely, rounded to 1/' +
    steps +
    '. Planum rounds half-voxel ties towards the higher index. A shared voxel gives the same readings. It does not establish that peaks come from the same study or sample.',
  methods: 'Sampling and sources',
  filters: {
    all: 'All peaks',
    multiple: 'Multiple maps',
    gap: 'Includes a gap',
    shared: 'Shared voxel',
    empty: 'No listed map',
  },
  filter: 'Show',
  line: (n: number) => 'Line ' + n,
  shared: 'Same voxel as line',
  centre: 'Sampled at',
  gap: 'Gap map',
  show: 'Open peak',
  status: {
    'below-floor': 'No map reaches the display threshold.',
    'outside-crop': 'Within the template grid, outside the stored maps.',
    'outside-grid': 'Outside the template grid. Check the values and space.',
    listed: '',
  },
  current: 'Last opened',
  placing: 'Opening…',
  count: (n: number, total: number) => n + ' of ' + total,
};
export const fr: typeof en = {
  title: 'Tableau de pics',
  intro:
    'Consultez les cartes de probabilité Julich-Brain aux coordonnées publiées. Seul le gabarit ci-dessous convient. Pour SPM12 ou un gabarit MNI non précisé, utilisez la saisie d’une seule coordonnée.',
  label: 'Un triplet x, y, z par ligne, en mm',
  format: (n) =>
    'Collez jusqu’à ' +
    n +
    ' pics. Séparez les colonnes par des espaces, tabulations, virgules ou points-virgules. Pour ajouter des noms courts, commencez par id,x,y,z et utilisez le même séparateur partout (virgule, tabulation ou point-virgule).',
  source: 'DOI ou PMID de l’étude (facultatif)',
  reader: 'Source indiquée par vos soins',
  confirm: 'Mes coordonnées sont dans le gabarit',
  run: 'Consulter les cartes',
  clear: 'Effacer les entrées',
  privacy:
    'Le tableau reste en mémoire jusqu’au rechargement de la page. Seule la coordonnée ouverte est ajoutée au lien de la vue.',
  empty: 'Entrez au moins une coordonnée.',
  invalid: 'Vérifiez les trois colonnes et les éventuels identifiants aux lignes suivantes',
  limit: (n) => 'Divisez le tableau en groupes de ' + n + ' pics au maximum.',
  badSource: 'Entrez un DOI ou un identifiant PubMed, ou laissez le champ vide.',
  check: 'Confirmez le gabarit utilisé par l’étude.',
  back: 'Modifier le tableau',
  csv: 'Tout télécharger (CSV)',
  reading: 'Lecture des cartes de probabilité…',
  failed: 'Lecture des cartes impossible. Vérifiez votre connexion et réessayez.',
  floor: (floor) =>
    'Toutes les cartes atteignant au moins ' +
    floor +
    ' au voxel le plus proche. Les cartes peuvent se chevaucher et leurs probabilités ne totalisent pas forcément 100 %. Une lacune indique du cortex que l’atlas n’a pas encore attribué.',
  note: 'Ces cartes de groupe décrivent le point du gabarit. Ouvrir un pic place les coordonnées saisies sur l’anatomie affichée et remplace la sphère actuelle.',
  how: (steps) =>
    'Planum conserve les valeurs non nulles arrondies à 1/' +
    steps +
    ' et arrondit les demi-voxels à l’indice supérieur. Deux pics dans un même voxel donnent les mêmes valeurs. Cela ne prouve pas qu’ils viennent de la même étude ou du même échantillon.',
  methods: 'Échantillonnage et sources',
  filters: {
    all: 'Tous les pics',
    multiple: 'Plusieurs cartes',
    gap: 'Avec lacune',
    shared: 'Voxel commun',
    empty: 'Aucune carte affichée',
  },
  filter: 'Afficher',
  line: (n) => 'Ligne ' + n,
  shared: 'Même voxel que la ligne',
  centre: 'Échantillonné à',
  gap: 'Carte de lacune',
  show: 'Ouvrir le pic',
  status: {
    'below-floor': 'Aucune carte n’atteint le seuil d’affichage.',
    'outside-crop': 'Dans la grille du gabarit, hors des cartes conservées.',
    'outside-grid': 'Hors de la grille du gabarit. Vérifiez les valeurs et le gabarit.',
    listed: '',
  },
  current: 'Dernier pic ouvert',
  placing: 'Ouverture…',
  count: (n, total) => n + ' sur ' + total,
};
