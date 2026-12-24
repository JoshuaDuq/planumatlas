import type { Language } from '../../types/index.ts';

/** Usual abbreviations of structures, by the names their atlases publish, FreeSurfer's without its side. */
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
  [['Globus pallidus — external', 'external_segment_of_globus_pallidus'], ['GPe'], ['GPe']],
  [['Globus pallidus — internal', 'internal_segment_of_globus_pallidus'], ['GPi'], ['GPi']],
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
