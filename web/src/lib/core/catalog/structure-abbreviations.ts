import type { Language } from '../../types/index.ts';

const LENTIFORM = { en: ['Lentiform nucleus', 'Lenticular nucleus'], fr: ['Noyau lenticulaire'] };

/** Usual abbreviations of structures and names of the nuclei they are parts of, by the names their atlases publish, FreeSurfer's without its side. */
const ABBREVIATIONS: [sources: string[], en: string[], fr: string[]][] = [
  [
    [
      'Subthalamic nucleus',
      'medial_portion_of_sth',
      'laterodorsal_portion_of_sth',
      'lateroventral_portion_of_sth',
    ],
    ['STN'],
    ['NST', 'STN'],
  ],
  [['Lateral geniculate nucleus', 'dorsal_lateral_geniculate_nucleus'], ['LGN'], ['CGL', 'LGN']],
  [
    ['Dorsal medial geniculate nucleus', 'dorsal_medial_geniculate_nucleus'],
    ['MGN'],
    ['CGM', 'MGN'],
  ],
  [
    [
      'rostral_division_of_ventral_posterior_lateral_nucleus',
      'caudal_division_of_ventral_posterior_lateral_nucleus',
    ],
    ['VPL'],
    ['VPL'],
  ],
  // Both parts are drawn as one.
  [['Substantia nigra', 'substantia_nigra'], ['SNc and SNr'], ['SNc et SNr']],
  [
    ['Globus pallidus — external', 'external_segment_of_globus_pallidus'],
    ['GPe', ...LENTIFORM.en],
    ['GPe', ...LENTIFORM.fr],
  ],
  [
    ['Globus pallidus — internal', 'internal_segment_of_globus_pallidus'],
    ['GPi', ...LENTIFORM.en],
    ['GPi', ...LENTIFORM.fr],
  ],
  [['Putamen', 'putamen', 'posteroventral_putamen', 'Pallidum'], LENTIFORM.en, LENTIFORM.fr],
  [
    ['parvocellular_division_of_va', 'magnocellular_division_of_va'],
    ['Ventral anterior nucleus'],
    ['Noyau ventral antérieur'],
  ],
  [
    [
      'rostral_division_of_vl',
      'dorsal_subdivision_of_vlc',
      'ventral_subdivision_of_vlc',
      'medial_subdivision_of_vlc_(area_x)',
    ],
    ['Ventral lateral nucleus'],
    ['Noyau ventral latéral'],
  ],
  [['Accumbens-area', 'Nucleus accumbens core', 'core_of_nucleus_accumbens'], ['NAcc'], ['NAcc']],
  [
    [
      'central_part_of_ventromedial_hypothalamic_nucleus',
      'dorsal_part_of_ventromedial_hypothalamic_nucleus',
      'ventral_part_of_ventromedial_hypothalamic_nucleus',
    ],
    ['VMH'],
    ['VMH'],
  ],
  [['Brain-Stem'], ['brain stem'], []],
];

const bySource = new Map(
  ABBREVIATIONS.flatMap(([sources, en, fr]) => sources.map((source) => [source, { en, fr }])),
);

/** The abbreviations a structure answers to in the search, none for most. */
export const abbreviationsOf = (sourceName: string | null | undefined, lang: Language): string[] =>
  bySource.get(sourceName?.replace(/^(?:Left|Right)-/, '') ?? '')?.[lang] ?? [];
