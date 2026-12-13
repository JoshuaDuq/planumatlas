export const en = {
  title: 'Language overlap by region',
  prompt:
    'How much of each region reaches the chosen level of agreement across the 804 LanA participants?',
  group: 'This group map cannot locate language areas in an individual.',
  atlas: 'Cortical atlas',
  side: 'Hemisphere',
  both: 'Both',
  left: 'Left',
  right: 'Right',
  sort: 'Sort by',
  count: 'Voxels',
  share: 'Share of region',
  peak: 'Highest overlap',
  people: 'Minimum share of people',
  minimum: (n: number) => 'At least ' + n + ' of 804 per voxel',
  total: 'Voxels at this threshold',
  gap: 'Of these, unassigned',
  rounding:
    'The first count is certain after rounding. The second includes every voxel that could also qualify. Sorting uses the first count or share.',
  search: 'Region or ID',
  clear: 'Clear search',
  none: 'No matching region.',
  regions: 'Regions',
  back: 'Back to regions',
  label: 'All voxels in region',
  missing: 'No voxels with this label.',
  detail: 'Voxels by threshold',
  bar: 'Choose a threshold. Each bar shows the share of the whole region that certainly reaches it.',
  atPeak: 'People per voxel at the stored maximum',
  ties: 'Voxels tied at this value',
  location: 'First in file order · surface RAS',
  show: 'Show maximum on linked MRI',
  stage: (atlas: string) =>
    'Linked MRI keeps ' +
    atlas +
    ' and colours the map from 10% regardless of this table’s settings.',
  under: 'Below the MRI colour scale.',
  blank: 'No positive map value.',
  notes: 'How to read the counts and sources',
  method:
    'Lipkin et al. compared sentences with a control for each participant and kept the top 10% of cortical vertices across both hemispheres together. Planum registers this overlap by cortical folding and assigns each cortical ribbon voxel its nearest pial or white surface value.',
  formula:
    'The stored byte is the participant fraction times 255, rounded. For byte q we keep whole counts within (q ± 0.5) × 804 / 255, allowing 0.01 participant of source rounding on each side. The bounds describe storage precision only.',
  grid: 'Planum matches 1 mm³ voxel centres in the two grids. Destrieux uses the original cortical labels. The other atlases use surface labels projected into the ribbon. Every voxel of a region counts in its denominator, including zeros and voxels outside the map. Unassigned voxels stay separate.',
  limits:
    'The table measures volume. The main panel measures surface area. Missing coverage cannot rule out language involvement. Coordinates use this anatomy’s FreeSurfer axes.',
  export: 'Download CSV',
  scope: 'All regions and gaps in the selected hemisphere or hemispheres, regardless of search.',
  loading: 'Reading the language and label grids…',
  error: 'Could not match the language and label grids.',
  mriError: 'Could not open linked MRI.',
};
export const fr: typeof en = {
  title: 'Chevauchement du réseau du langage par région',
  prompt:
    'Quelle part de chaque région atteint le seuil choisi parmi les 804 personnes de l’étude LanA ?',
  group: 'Cette carte de groupe ne localise pas les aires du langage d’une personne.',
  atlas: 'Atlas cortical',
  side: 'Hémisphère',
  both: 'Les deux',
  left: 'Gauche',
  right: 'Droit',
  sort: 'Trier par',
  count: 'Voxels',
  share: 'Part de la région',
  peak: 'Chevauchement maximal',
  people: 'Part minimale des personnes',
  minimum: (n) => 'Au moins ' + n + ' sur 804 par voxel',
  total: 'Voxels au seuil choisi',
  gap: 'Dont sans attribution',
  rounding:
    'Le premier nombre est certain malgré l’arrondi. Le second inclut tous les voxels qui pourraient aussi atteindre le seuil. Le tri suit la borne basse du nombre ou de la part.',
  search: 'Région ou identifiant',
  clear: 'Effacer la recherche',
  none: 'Aucune région ne correspond.',
  regions: 'Régions',
  back: 'Retour aux régions',
  label: 'Tous les voxels de la région',
  missing: 'Aucun voxel portant cette étiquette.',
  detail: 'Voxels par seuil',
  bar: 'Choisir un seuil. Chaque barre indique la part de la région entière qui l’atteint avec certitude.',
  atPeak: 'Personnes par voxel au maximum enregistré',
  ties: 'Voxels à cette valeur',
  location: 'Premier du fichier · RAS de surface',
  show: 'Voir le maximum sur l’IRM liée',
  stage: (atlas) =>
    'L’IRM liée conserve ' +
    atlas +
    ' et colore la carte à partir de 10 %, quels que soient les réglages du tableau.',
  under: 'Sous le seuil de couleur de l’IRM.',
  blank: 'Aucune valeur positive de la carte.',
  notes: 'Lecture des nombres et sources',
  method:
    'Lipkin et ses collègues ont comparé des phrases à un contrôle chez chaque personne et retenu les 10 % de sommets corticaux répondant le plus, les deux hémisphères réunis. Planum reporte le chevauchement selon les plis du cortex et attribue à chaque voxel du ruban cortical la valeur du sommet le plus proche sur la surface piale ou celle de la substance blanche.',
  formula:
    'L’octet contient la fraction des personnes multipliée par 255 puis arrondie. Pour un octet q, on retient les entiers dans (q ± 0,5) × 804 / 255 avec une tolérance de 0,01 personne de chaque côté pour l’arrondi à la source. Ces bornes décrivent uniquement la précision du stockage.',
  grid: 'Planum fait coïncider les centres des voxels de 1 mm³ des deux grilles. Destrieux utilise les étiquettes corticales d’origine. Les autres atlas projettent les étiquettes de surface dans le ruban. Le dénominateur inclut tous les voxels de la région, y compris les zéros et les voxels hors de la carte. Les voxels sans attribution restent à part.',
  limits:
    'Le tableau mesure un volume. Le volet principal mesure une surface. Une absence de couverture ne permet pas d’exclure un rôle dans le langage. Les coordonnées suivent les axes FreeSurfer de cette anatomie.',
  export: 'Télécharger le CSV',
  scope:
    'Toutes les régions et les zones sans attribution des hémisphères choisis, quelle que soit la recherche.',
  loading: 'Lecture de la carte du langage et des étiquettes…',
  error: 'Impossible de faire correspondre les grilles du langage et des étiquettes.',
  mriError: 'Impossible d’ouvrir l’IRM liée.',
};
