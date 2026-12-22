import type { Region, Rgb } from '../../types/index.ts';

/**
 * The colours of "Regions by lobe": one hue family per lobe and per internal system, gyri light and
 * sulci dark, neighbours kept apart in lightness and hue, in normal vision and under protanopia and
 * deuteranopia. They are the interface's own; "Regions" draws the ones each atlas publishes.
 */

/** Destrieux's parcels, by source name. */
const CORTEX: Readonly<Record<string, number>> = {
  // Frontal
  G_and_S_frontomargin: 0x6d95ab,
  G_and_S_transv_frontopol: 0x6279af,
  'G_front_inf-Opercular': 0x5d76af,
  'G_front_inf-Orbital': 0x9fc0e7,
  'G_front_inf-Triangul': 0x719ebb,
  G_front_middle: 0xa2c5de,
  G_front_sup: 0x8ca0db,
  G_orbital: 0x4e74a5,
  G_precentral: 0x6793b1,
  G_rectus: 0x8ec8f6,
  S_front_inf: 0x486a7e,
  S_front_middle: 0x47697c,
  S_front_sup: 0x3a4c76,
  'S_orbital-H_Shaped': 0x355474,
  S_orbital_lateral: 0x394c76,
  'S_orbital_med-olfact': 0x345474,
  'S_precentral-inf-part': 0x3a4c76,
  'S_precentral-sup-part': 0x3b7290,
  S_suborbital: 0x334d76,
  // Central
  G_and_S_paracentral: 0x90c4c9,
  G_and_S_subcentral: 0x8ec2ca,
  S_central: 0x276971,
  // Parietal
  'G_pariet_inf-Angular': 0xc3af71,
  'G_pariet_inf-Supramar': 0xa7894c,
  G_parietal_sup: 0xdecaa5,
  G_postcentral: 0xd1a465,
  G_precuneus: 0xc0955f,
  'S_interm_prim-Jensen': 0x624815,
  S_intrapariet_and_P_trans: 0x7f6a4b,
  S_postcentral: 0x614822,
  S_subparietal: 0x725631,
  // Occipital
  G_and_S_occipital_inf: 0x87c2b6,
  G_cuneus: 0x98c09f,
  'G_oc-temp_med-Lingual': 0x559084,
  G_occipital_middle: 0x69936e,
  G_occipital_sup: 0x597d75,
  Pole_occipital: 0x7fa59b,
  S_calcarine: 0x526e57,
  S_collat_transv_post: 0x045a4f,
  'S_oc-temp_med_and_Lingual': 0x516e56,
  S_oc_middle_and_Lunatus: 0x357d70,
  S_oc_sup_and_transversal: 0x325b49,
  S_occipital_ant: 0x376441,
  S_parieto_occipital: 0x045a4f,
  // Temporal
  'G_oc-temp_lat-fusifor': 0xb6765e,
  'G_temp_sup-G_T_transv': 0xefab91,
  'G_temp_sup-Lateral': 0xd59092,
  'G_temp_sup-Plan_polar': 0xab676d,
  'G_temp_sup-Plan_tempo': 0xad6e73,
  G_temporal_inf: 0xd9a58d,
  G_temporal_middle: 0x986a6d,
  Pole_temporal: 0xb28474,
  S_collat_transv_ant: 0x664244,
  'S_oc-temp_lat': 0x915963,
  S_temporal_inf: 0x654248,
  S_temporal_sup: 0x864f5a,
  S_temporal_transverse: 0x703b42,
  // Lateral fissure
  'Lat_Fis-ant-Horizont': 0x73675a,
  'Lat_Fis-ant-Vertical': 0x71675d,
  'Lat_Fis-post': 0x706457,
  // Insula
  G_Ins_lg_and_S_cent_ins: 0x919968,
  G_insular_short: 0xb6be8e,
  S_circular_insula_ant: 0x6d7445,
  S_circular_insula_inf: 0x4a521e,
  S_circular_insula_sup: 0x49521f,
  // Cingulate
  'G_and_S_cingul-Ant': 0xc0adcd,
  'G_and_S_cingul-Mid-Ant': 0x9b89a8,
  'G_and_S_cingul-Mid-Post': 0x7972a7,
  'G_cingul-Post-dorsal': 0xc2afcf,
  'G_cingul-Post-ventral': 0x7f78ad,
  'S_cingul-Marginalis': 0x5d4f79,
  S_pericallosal: 0x6a5976,
  // Limbic
  'G_oc-temp_med-Parahip': 0xb68fb7,
  G_subcallosal: 0x9b6d8c,
};

/** The teaching set and the arousal nuclei, by region id without its side. */
const INTERNAL: Readonly<Record<string, number>> = {
  'learning:caudate': 0xcf9c5e,
  'learning:putamen': 0xa87b5e,
  'learning:pallidum-external': 0xb48c46,
  'learning:pallidum-internal': 0xd7a566,
  'learning:accumbens': 0xedbb9d,
  'learning:subthalamic': 0xe5b574,
  'learning:substantia-nigra': 0x465267,
  'learning:claustrum': 0xb4b36f,
  'learning:ventral-pallidum': 0x9cb690,
  'learning:septal': 0xb3bd7a,
  'learning:innominata': 0x849e79,
  'learning:thalamus': 0xa3a2e4,
  'learning:hypothalamus': 0xceb2da,
  'learning:mammillary': 0xa891c9,
  'learning:zona-incerta': 0xad84bd,
  'learning:lateral-geniculate': 0x817a9e,
  'learning:medial-geniculate': 0xccb3d6,
  'learning:hippocampus': 0xb38dab,
  'learning:amygdala': 0x876a81,
  'learning:bnST': 0xae8faa,
  'learning:fornix': 0xcbc7b1,
  'learning:fimbria': 0xafac96,
  'learning:anterior-commissure': 0xe7e0b2,
  'learning:optic-tract': 0xd4c7a3,
  'learning:optic-chiasm': 0xb2a882,
  'learning:stria-terminalis': 0xe5dec8,
  'learning:mammillothalamic': 0xe3d8ba,
  'learning:superior-cerebellar-peduncle': 0xb9aa80,
  'learning:inferior-cerebellar-peduncle': 0xd7cca8,
  'learning:midbrain': 0x858e92,
  'learning:pons': 0xa3b7c5,
  'learning:medulla': 0x88949c,
  'learning:red-nucleus': 0xb75a52,
  'learning:vta': 0xda9893,
  'learning:inferior-colliculus': 0x81abc5,
  'learning:dentate': 0x915f4c,
  'learning:interposed': 0xcf9675,
  'learning:fastigial': 0xb37d72,
  'learning:caudal-medulla': 0xa1b3c1,
  'learning:ventricles': 0x5b8498,
  'learning:third-ventricle': 0x517b8e,
  'learning:fourth-ventricle': 0x517b8e,
  'learning:corpus-callosum-anterior': 0xd9ceb4,
  'learning:corpus-callosum-mid-anterior': 0xcfc2a2,
  'learning:corpus-callosum-central': 0xb5a996,
  'learning:corpus-callosum-mid-posterior': 0xf0dcb1,
  'learning:corpus-callosum-posterior': 0xcabda0,
  'learning:lobules-i-iv': 0xa89786,
  'learning:lobule-v': 0x726858,
  'learning:lobule-vi': 0xd8c6b9,
  'learning:vermis-vi': 0xa49680,
  'learning:crus-i': 0x957f6e,
  'learning:crus-ii': 0xbdb3a5,
  'learning:lobule-viib': 0x878479,
  'learning:vermis-vii': 0x745f4c,
  'learning:lobule-viiia': 0xd2cbae,
  'learning:lobule-viiib': 0x877866,
  'learning:vermis-viii': 0xbea192,
  'learning:lobule-ix': 0xd2cbae,
  'learning:vermis-ix': 0x8c817b,
  'learning:lobule-x': 0xb4a99b,
  'learning:vermis-x': 0x6b6349,
  'aan:dorsal-raphe': 0xab6c48,
  'aan:median-raphe': 0xc28586,
  'aan:periaqueductal-grey': 0xe7a37e,
  'aan:ventral-tegmental-area': 0xba7975,
  'aan:locus-coeruleus': 0xd790ad,
  'aan:laterodorsal-tegmental-nucleus': 0x8c5765,
  'aan:mesencephalic-reticular-formation': 0xae7992,
  'aan:parabrachial-complex': 0xb87b77,
  'aan:pontis-oralis': 0xeaa682,
  'aan:pedunculotegmental-nucleus': 0xd89a95,
};

/** The atlas whose parcels have a family colour. */
export const FAMILY_ATLAS = 'destrieux';

const withoutSide = (id: string) =>
  id.replace(/:(left|right|midline):/, ':').replace(/-(left|right)$/, '');

/** A region's colour under "Regions by lobe"; null where it keeps its published colour. */
export function familyColor(region: Region): Rgb | null {
  const packed =
    region.atlas === FAMILY_ATLAS
      ? CORTEX[region.source_name ?? '']
      : INTERNAL[withoutSide(region.id)];
  return packed === undefined ? null : [packed >> 16, (packed >> 8) & 255, packed & 255];
}
