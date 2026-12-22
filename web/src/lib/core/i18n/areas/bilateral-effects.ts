export const en = {
  measure: 'Measure',
  thickness: 'Cortical thickness',
  volume: 'Subcortical volume',
  pivot: 'View by',
  pair: 'One region',
  study: 'One study',
  region: 'Region on both sides',
  group: 'Study group',
  across: (name: string) => 'Show all regions for ' + name,
  within: (name: string) => 'Show ' + name + ' across studies',
  open: (name: string, side: string) => 'Open ' + name + ' · ' + side + ' on the brain',
  pickStudy: 'Choose a study name to see its other regions.',
  pickPair: 'Choose a region name to see its other studies.',
  warning:
    'These are separate group comparisons. They do not test for a difference between hemispheres or disorders and cannot predict an individual result.',
  method: 'How to read the estimates',
  meaning:
    'Each dot is the ENIGMA Toolbox estimate of the standardised difference between patients and controls. Negative values indicate a lower patient mean. The scale stays fixed for each measure.',
  dots: (rate: string) =>
    'Filled dots pass the ' +
    rate +
    ' false discovery rate (FDR) threshold within the source table. Hollow dots fall outside that threshold. A displayed zero can reflect rounding.',
  source:
    'The data come from the named Toolbox files. The papers describe the original analyses. Participant counts are medians across rows where available and may differ from study totals.',
  correction: 'Correction notice',
  corrected: 'The Toolbox does not specify whether it incorporated these corrections.',
  moved:
    'The Toolbox file prints the p values of the left pallidum, putamen, thalamus and lateral ventricle one row too low. Planum reads each from its own row, in agreement with the paper and with the file’s confidence intervals.',
  swapped:
    'The Toolbox file exchanges the patient and control counts of this table. The paper enrolled more controls than patients. Planum puts the two counts back.',
  published: 'FDR from the source table',
  calculated: 'Benjamini–Hochberg applied to the reported p values',
  contrast: 'Comparing significance across groups',
  passed: (rate: string) => 'Passes ' + rate + ' FDR',
  missed: 'Does not pass',
  missing: 'Not reported',
  pooled: 'Both',
  pooledNote: 'This study reports one value for the two sides together.',
  title: 'Effect sizes',
  tested: (count: number) => count + ' regions tested',
  patients: 'Median patients',
  controls: 'Median controls',
  sourceDetails: 'Study and data file',
  licence: 'Toolbox licence',
  csv: 'Save this table as CSV',
  paint: 'Paint results passing FDR for both measures',
  omitted: 'A source table could not be verified and has been withheld.',
  absent: 'No verified studies are available for this measure.',
  revision: 'Toolbox revision',
};
export const fr: typeof en = {
  measure: 'Mesure',
  thickness: 'Épaisseur corticale',
  volume: 'Volume sous-cortical',
  pivot: 'Affichage',
  pair: 'Une région',
  study: 'Une étude',
  region: 'Région des deux côtés',
  group: 'Groupe étudié',
  across: (name) => 'Toutes les régions pour ' + name,
  within: (name) => 'Comparer les études pour ' + name,
  open: (name, side) => 'Ouvrir ' + name + ' · ' + side + ' sur le cerveau',
  pickStudy: 'Choisissez le nom d’une étude pour voir ses autres régions.',
  pickPair: 'Choisissez le nom d’une région pour voir les autres études.',
  warning:
    'Chaque point compare deux groupes. Ces tests n’évaluent pas les différences entre hémisphères ou entre troubles et ne permettent pas de prédire un résultat individuel.',
  method: 'Lire les estimations',
  meaning:
    'Chaque point représente la différence standardisée entre patients et témoins selon la boîte à outils ENIGMA. Une valeur négative indique une moyenne plus faible chez les patients. L’échelle reste fixe pour chaque mesure.',
  dots: (rate) =>
    'Les points pleins satisfont au critère de taux de fausses découvertes (FDR) de ' +
    rate +
    ' dans le tableau source. Les points creux ne le satisfont pas. Un zéro affiché peut provenir de l’arrondi.',
  source:
    'Les valeurs proviennent des fichiers indiqués de la boîte à outils. Les articles décrivent les analyses originales. Les effectifs disponibles sont les médianes des lignes du tableau et peuvent différer du total de l’étude.',
  correction: 'Rectificatif',
  corrected: 'La boîte à outils ne précise pas si ces corrections ont été intégrées.',
  moved:
    'Le fichier de la boîte à outils décale d’une ligne vers le bas les valeurs p du pallidum, du putamen, du thalamus et du ventricule latéral gauches. Planum rend à chacun la sienne, en accord avec l’article et avec les intervalles de confiance du fichier.',
  swapped:
    'Le fichier de la boîte à outils intervertit les effectifs de patients et de témoins de ce tableau. L’étude compte plus de témoins que de patients. Planum rétablit les deux effectifs.',
  published: 'FDR du tableau source',
  calculated: 'Benjamini–Hochberg appliqué aux valeurs p publiées',
  contrast: 'Comparaison des seuils de significativité entre groupes',
  passed: (rate) => 'Critère FDR de ' + rate + ' satisfait',
  missed: 'Critère non satisfait',
  missing: 'Non rapporté',
  pooled: 'Les deux',
  pooledNote: 'Cette étude donne une seule valeur pour les deux côtés réunis.',
  title: 'Tailles d’effet',
  tested: (count) => count + ' régions testées',
  patients: 'Médiane des effectifs de patients',
  controls: 'Médiane des effectifs de témoins',
  sourceDetails: 'Étude et fichier de données',
  licence: 'Licence de la boîte à outils',
  csv: 'Enregistrer ce tableau en CSV',
  paint: 'Peindre les résultats qui satisfont au critère FDR pour les deux mesures',
  omitted: 'Un tableau source n’a pas pu être vérifié et a été écarté.',
  absent: 'Aucune étude vérifiée pour cette mesure.',
  revision: 'Version de la boîte à outils',
};
