export const en = {
  partner: 'B · Compare with',
  none: 'Choose an area',
  view: 'View',
  all: 'Receptor profiles',
  across: 'One receptor across areas',
  unmeasured: 'Not measured',
  noDifference: 'No difference calculated',
  withheld: 'SD withheld',
  unpublished: 'SD unpublished',
  donor: (count: number, ages: string) => count + ' donors aged ' + ages,
  hemispheres: (left: number, right: number) =>
    'Hemispheres · ' + left + ' left, ' + right + ' right',
  title: (unit: string) => 'Mean ± SD in ' + unit,
  context:
    'Post-mortem autoradiography. Values pool the sampled hemispheres and apply to both sides by name. The displayed brain was not sampled.',
  notes: 'Samples and interpretation',
  caveat:
    'Counts describe the dataset. Some receptors may have fewer observations. Donor groups can differ or overlap. B − A subtracts the two published means without a statistical test.',
  scale:
    'Bars use the highest reported mean for each receptor as its full scale. Compare lengths within a receptor only.',
  suppressed:
    'Planum withholds a suspect D1 standard deviation for ifs1. See the methods for the source check.',
  explore: 'Choose a receptor to see its values across areas.',
  choose:
    'Choose an area name to use it as B. Each dataset appears once, even if several regions share it.',
  measured: (n: number, total: number) => 'Measured in ' + n + ' of ' + total + ' datasets',
  shared: (n: number, total: number) => 'Measured in both · ' + n + ' / ' + total,
  back: 'Back to profiles',
  compare: (name: string) => 'Compare ' + name + ' with A',
  csv: 'Download profiles (CSV)',
  seriesCsv: 'Download receptor (CSV)',
  source: 'Source',
  author: 'Zilles, Palomero-Gallagher, Ruland, Amunts et al. · EBRAINS',
};

export const fr: typeof en = {
  partner: 'B · Comparer avec',
  none: 'Choisir une aire',
  view: 'Vue',
  all: 'Profils de récepteurs',
  across: 'Un récepteur dans toutes les aires',
  unmeasured: 'Non mesuré',
  noDifference: 'Différence non calculée',
  withheld: 'Écart-type écarté',
  unpublished: 'Écart-type non publié',
  donor: (count, ages) => count + ' donneurs de ' + ages + ' ans',
  hemispheres: (left, right) => 'Hémisphères · ' + left + ' à gauche, ' + right + ' à droite',
  title: (unit) => 'Moyenne ± écart-type en ' + unit,
  context:
    'Autoradiographie post mortem. Les mesures regroupent les hémisphères échantillonnés et sont attribuées aux deux côtés par le nom de la région. Le cerveau affiché n’a pas été échantillonné.',
  notes: 'Échantillons et interprétation',
  caveat:
    'Les effectifs décrivent le jeu de données. Certains récepteurs peuvent avoir moins d’observations. Les groupes de donneurs peuvent différer ou se recouper. B − A soustrait les moyennes publiées sans test statistique.',
  scale:
    'La barre entière correspond à la moyenne la plus élevée pour chaque récepteur. Comparez les longueurs pour un même récepteur uniquement.',
  suppressed:
    'Planum écarte un écart-type douteux de D1 pour ifs1. La vérification est décrite dans les méthodes.',
  explore: 'Choisissez un récepteur pour consulter ses valeurs dans toutes les aires.',
  choose:
    'Choisissez une aire pour la placer en B. Chaque jeu de données apparaît une fois, même si plusieurs régions le partagent.',
  measured: (n, total) => 'Mesuré dans ' + n + ' jeux de données sur ' + total,
  shared: (n, total) => 'Mesuré dans les deux · ' + n + ' / ' + total,
  back: 'Retour aux profils',
  compare: (name) => 'Comparer ' + name + ' à A',
  csv: 'Télécharger les profils (CSV)',
  seriesCsv: 'Télécharger le récepteur (CSV)',
  source: 'Source',
  author: 'Zilles, Palomero-Gallagher, Ruland, Amunts et coll. · EBRAINS',
};
