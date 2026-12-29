import type { Language } from '../../types/index.ts';

const LENTIFORM = { en: ['Lentiform nucleus', 'Lenticular nucleus'], fr: ['Noyau lenticulaire'] };

/**
 * Usual abbreviations of structures, their textbook names, and names of the wholes they are parts of, by
 * the names their atlases publish, FreeSurfer's without its side. English follows FIPAT's Terminologia
 * Neuroanatomica; French, FIPAT's TA98 list and the Académie nationale de médecine's dictionary.
 */
const ABBREVIATIONS: [sources: string[], en: string[], fr: string[]][] = [
  [['Subthalamic nucleus'], ['STN', 'Subthalamic nuclei'], ['NST', 'STN']],
  [
    ['medial_portion_of_sth', 'laterodorsal_portion_of_sth', 'lateroventral_portion_of_sth'],
    ['STN'],
    ['NST', 'STN'],
  ],
  [
    ['Lateral geniculate nucleus', 'dorsal_lateral_geniculate_nucleus'],
    ['LGN', 'Lateral geniculate body'],
    ['CGL', 'LGN', 'Corps genouillé latéral'],
  ],
  [
    ['Dorsal medial geniculate nucleus', 'dorsal_medial_geniculate_nucleus'],
    ['MGN', 'Medial geniculate body'],
    ['CGM', 'MGN'],
  ],
  [
    [
      'rostral_division_of_ventral_posterior_lateral_nucleus',
      'caudal_division_of_ventral_posterior_lateral_nucleus',
    ],
    ['VPL', 'Ventral posterolateral nucleus'],
    ['VPL', 'Noyau ventral postérolatéral'],
  ],
  [
    ['ventral_posterior_medial_nucleus', 'parvocellular_division_of_vpm'],
    ['VPM', 'Ventral posteromedial nucleus'],
    ['VPM', 'Noyau ventral postéromédial'],
  ],
  [
    [
      'magnocellular_(medial)_division_of_md',
      'central_part_of_medial_division_of_md',
      'parvocellular_(central)_division_of_md',
      'densocelllular_(paralamellar)_division_of_md',
      'multiform_(lateral)_division_of_md',
    ],
    ['Mediodorsal nucleus'],
    [],
  ],
  // Both parts are drawn as one.
  [['Substantia nigra', 'substantia_nigra'], ['SNc and SNr'], ['SNc et SNr', 'Locus niger']],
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
  [['Accumbens-area', 'Nucleus accumbens', 'core_of_nucleus_accumbens'], ['NAcc'], ['NAcc']],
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
  [['Pontine territory', 'pons'], [], ['Protubérance annulaire']],
  [['Mammillary nuclei'], ['Mammillary body', 'Mammillary bodies'], []],
  [['pineal_body'], ['Pineal gland'], ['Glande pinéale']],
  [
    ['Amygdala and transition areas', 'amygdaloid_complex', 'Amygdala'],
    ['Amygdaloid body', 'Amygdaloid nuclei'],
    ['Corps amygdaloïde'],
  ],
  [['head_of_caudate'], ['Head of caudate nucleus'], []],
  [['body_of_caudate'], ['Body of caudate nucleus'], []],
  [['tail_of_caudate'], ['Tail of caudate nucleus'], []],
  // FreeSurfer cuts the callosum in fifths; its end fifths hold the genu with the rostrum, and the splenium.
  [
    ['Corpus callosum, anterior', 'CC_Anterior'],
    ['Genu of corpus callosum', 'Rostrum of corpus callosum'],
    ['Genou du corps calleux', 'Rostrum du corps calleux'],
  ],
  [
    [
      'Corpus callosum, mid-anterior',
      'Corpus callosum, central',
      'Corpus callosum, mid-posterior',
      'CC_Mid_Anterior',
      'CC_Central',
      'CC_Mid_Posterior',
    ],
    ['Body of corpus callosum'],
    ['Tronc du corps calleux', 'Corps du corps calleux'],
  ],
  [
    ['Corpus callosum, posterior', 'CC_Posterior'],
    ['Splenium of corpus callosum'],
    ['Splénium du corps calleux', 'Bourrelet du corps calleux'],
  ],
  [
    [
      'Cerebellar dentate nucleus',
      'Fastigial nucleus',
      'dentate_(lateral)_nucleus',
      'fastigial_(medial)_nucleus',
    ],
    ['Deep cerebellar nuclei'],
    ['Noyaux du cervelet'],
  ],
  [
    [
      'Interposed nuclei',
      'lateral_interpositus_(emboliform)_nucleus',
      'medial_interpositus_(globose)_nucleus',
    ],
    ['Interposed nucleus', 'Deep cerebellar nuclei'],
    ['Noyaux du cervelet'],
  ],
  [['Lobules I–IV', 'Lobule V'], ['Anterior lobe of cerebellum'], ['Lobe antérieur du cervelet']],
  [
    ['Lobule IX (tonsil)'],
    ['Tonsil of cerebellum', 'Cerebellar tonsil'],
    ['Tonsille cérébelleuse', 'Amygdale cérébelleuse'],
  ],
  [
    ['Lobule X (flocculus)'],
    ['Flocculonodular lobe'],
    ['Lobe floculonodulaire', 'Lobe flocculonodulaire'],
  ],
  [
    ['Vermis X (nodulus)'],
    ['Nodule of vermis', 'Flocculonodular lobe', 'Vermis of cerebellum'],
    ['Nodule du vermis', 'Lobe floculonodulaire', 'Lobe flocculonodulaire', 'Vermis du cervelet'],
  ],
  [
    [
      'Vermis VI (declive)',
      'Vermis VII (folium and tuber)',
      'Vermis VIII (pyramis)',
      'Vermis IX (uvula)',
    ],
    ['Vermis of cerebellum'],
    ['Vermis du cervelet'],
  ],
  [['LC'], ['Locus ceruleus'], []],
  [['pontine_nucleus'], ['Pontine nuclei'], ['Noyaux du pont']],
  [['dorsal_raphe_nucleus', 'DR', 'MnR'], ['Raphe nuclei'], ['Noyaux du raphé']],
  [
    [
      'left fasciculus gracilis',
      'right fasciculus gracilis',
      'left fasciculus cuneatus',
      'right fasciculus cuneatus',
    ],
    ['Posterior funiculus'],
    ['Cordon postérieur de la moelle'],
  ],
  // The territories are drawn, not the vessels.
  [
    ['basilar'],
    ['Basilar artery territory'],
    ['Territoire de l’artère basilaire', 'Territoire du tronc basilaire'],
  ],
  [
    ['superior-cerebellar'],
    ['Superior cerebellar artery territory', 'SCA territory'],
    ['Territoire de l’artère cérébelleuse supérieure'],
  ],
  [
    ['inferior-cerebellar'],
    [
      'Posterior inferior cerebellar artery territory',
      'PICA territory',
      'Anterior inferior cerebellar artery territory',
      'AICA territory',
    ],
    [
      'Territoire de l’artère cérébelleuse postéro-inférieure',
      'Territoire de l’artère cérébelleuse inféro-antérieure',
    ],
  ],
  [
    ['lateral-lenticulostriate'],
    ['Lateral lenticulostriate artery territory'],
    ['Territoire des artères lenticulostriées latérales'],
  ],
  [
    ['anterior-choroidal-thalamoperforating'],
    ['Anterior choroidal artery territory'],
    ['Territoire de l’artère choroïdienne antérieure'],
  ],
];

const bySource = new Map(
  ABBREVIATIONS.flatMap(([sources, en, fr]) => sources.map((source) => [source, { en, fr }])),
);

/** The abbreviations a structure answers to in the search, none for most. */
export const abbreviationsOf = (sourceName: string | null | undefined, lang: Language): string[] =>
  bySource.get(sourceName?.replace(/^(?:Left|Right)-/, '') ?? '')?.[lang] ?? [];
