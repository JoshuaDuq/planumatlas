// The Compare deficits dialog, fetched with it (BUILD-15); its title is `clinical.compare`.
export const en = {
  pick: (name: string) => 'Compare ' + name + ' with another profile',
  commonLabel: 'Shared label',
  commonPaper: 'Shared paper',
  change: 'Change profile',
  labels: 'Atlas labels',
  papers: 'Publications',
  both: 'In both profiles',
  only: (name: string) => 'Only in ' + name,
  noLabels: 'No shared atlas label.',
  noPapers: 'No shared publication.',
  unmapped: 'Findings without an atlas label',
  labelNote:
    'Matches require the same atlas label and side. Mappings are approximate. A shared label need not mean the same lesion site, and separate labels cannot establish a dissociation.',
  paperNote:
    'Each PMID counts once. A paper can support one finding and qualify another. Different papers may describe the same patients.',
  scope:
    'This compares all findings in the two profiles. Citations apply to the finding as a whole. An entry in just one profile does not rule it out in the other.',
  csv: 'Download evidence (CSV)',
};

export const fr: typeof en = {
  pick: (name: string) => 'Comparer «\u00a0' + name + '\u00a0» à un autre profil',
  commonLabel: 'Région commune',
  commonPaper: 'Publication commune',
  change: 'Changer de profil',
  labels: 'Régions de l’atlas',
  papers: 'Publications',
  both: 'Dans les deux profils',
  only: (name: string) => 'Uniquement dans «\u00a0' + name + '\u00a0»',
  noLabels: 'Aucune région de l’atlas en commun.',
  noPapers: 'Aucune publication en commun.',
  unmapped: 'Observations sans correspondance dans l’atlas',
  labelNote:
    'Une correspondance exige la même région du même atlas et le même côté. La cartographie est approximative. Une région commune peut recouvrir des lésions distinctes et des régions différentes ne prouvent pas une dissociation.',
  paperNote:
    'Chaque PMID compte une seule fois. Un article peut étayer une observation et en nuancer une autre. Plusieurs articles peuvent décrire les mêmes patients.',
  scope:
    'La comparaison inclut toutes les observations des deux profils. Les références portent sur chaque observation dans son ensemble. Une entrée propre à un profil reste possible dans l’autre.',
  csv: 'Télécharger les données probantes (CSV)',
};
