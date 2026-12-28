/** The structures the tool can show, as unions of Planum's published units. */

/** How many structures one view tells apart by colour. */
export const MOST_REGIONS = 4;
export type Side = 'left' | 'right';
export type Language = 'en' | 'fr';
export type View = 'lateral' | 'medial' | 'inferior' | 'superior' | 'oblique' | 'raised' | 'low';
export type Text = Record<Language, string>;

export interface Region {
  id: string;
  name: Text;
  system: Text;
  aliases: string[];
  notes: Text[];
  /** What the structure is, as the site defines it. Groups and tracts have none. */
  definition?: { text: Text; sources: { label: string; href: string }[] };
  /** Notes that hold for other structures too, and are said once for all of them. */
  general?: Text[];
  /** Published names of the segmentations its units come from. */
  sources: string[];
  /** Mesh ids by side; `midline` ones are drawn with either. */
  members: Record<Side | 'midline', string[]>;
  cortical: boolean;
  /** Streamlines, not a segmented structure. */
  tract: boolean;
  /** The structures that lie inside it, which it would hide. */
  encloses: string[];
  /** Where one hemisphere shows it best; `buried` cortex is seen through its cover. */
  view: View;
  buried: boolean;
}

export interface Catalogue {
  subject: string;
  regions: Region[];
  /** The cortical meshes, in the order the sections number them. */
  parcels: string[];
  /** The streamlines drawn, in the order dist/tracts.gz holds them. */
  tracts: { id: string; lines: number; points: number }[];
}

interface Unit {
  /** In place of the atlas's note and source, where they do not hold for this picture. */
  drawnFrom?: { source: string; note?: Text };
  /** Holds for other structures too. */
  general?: Text;
  /** Learning units, by the part of the id after `learning:`, or whole ids of the arousal nuclei. */
  // `*` stands for each side.
  units: string[];
  /** Given where the unit's own published name does not say what is drawn. */
  name?: Text;
  aliases?: string[];
}

const both = (en: string, fr: string): Text => ({ en, fr });
const LOBULES = [
  ['lobules-i-iv', 'lobule-v', 'lobule-vi', 'crus-i', 'crus-ii', 'lobule-viib'],
  ['lobule-viiia', 'lobule-viiib', 'lobule-ix', 'lobule-x'],
].flat();
const VERMIS = ['vermis-vi', 'vermis-vii', 'vermis-viii', 'vermis-ix', 'vermis-x'];
const CALLOSUM = ['anterior', 'mid-anterior', 'central', 'mid-posterior', 'posterior'];

/** Beside the published names, which give two for these. */
const CEREBELLAR_ALIASES: Record<string, string[]> = {
  'lobule-ix': ['lobule IX', 'cerebellar tonsil', 'tonsille cérébelleuse'],
  'lobule-x': ['lobule X', 'flocculus'],
  'vermis-vi': ['vermis VI', 'declive'],
  'vermis-vii': ['vermis VII'],
  'vermis-viii': ['vermis VIII', 'pyramis'],
  'vermis-ix': ['vermis IX', 'uvula of the vermis', 'luette du vermis'],
  'vermis-x': ['vermis X', 'nodulus', 'nodule du vermis'],
};
/** The parts the tool's description sums up. */
export const NUMEROUS = new Set([
  ...LOBULES,
  ...VERMIS,
  ...CALLOSUM.map((part) => `corpus-callosum-${part}`),
  ...['frontal-lobe', 'parietal-lobe', 'temporal-lobe', 'occipital-lobe'],
  ...[
    'anterior-cingulate-cortex',
    'inferior-frontal-gyrus',
    'middle-frontal-gyrus',
    'inferior-parietal-lobule',
  ],
  ...['ventricles', 'lateral-ventricle', 'third-ventricle', 'fourth-ventricle'],
  // Plain, or named in full by the refusal of a near name.
  ...['cerebral-cortex', 'dorsal-striatum', 'pallidum-external', 'pallidum-internal'],
  ...['medial-septal-nucleus-and-diagonal-band', 'substantia-innominata-and-basal-nucleus'],
]);

const nucleus = (unit: string, aliases: string[], note?: Text): Unit => ({
  units: [`aan:${unit}`],
  aliases,
  drawnFrom: { source: 'SegmentAAN', note },
  general: both(
    'The nuclei of the brainstem are hard to see on this MRI. SegmentAAN placed them from the MRI and from five other brains, so a shape marks about where a nucleus lies, not its outline in this person.',
    'Les noyaux du tronc cérébral se voient mal sur cette IRM. SegmentAAN les a placés à partir de l’IRM et de cinq autres cerveaux : une forme indique donc à peu près où se trouve un noyau, pas son contour chez cette personne.',
  ),
});

/** The internal structures, keyed by the tool's own id. */
export const INTERNAL: Record<string, Unit> = {
  caudate: { units: ['*:caudate'], aliases: ['caudate'] },
  putamen: { units: ['*:putamen'] },
  'globus-pallidus': {
    units: ['*:pallidum-external', '*:pallidum-internal'],
    name: both('Globus pallidus', 'Globus pallidus'),
    aliases: ['pallidum'],
  },
  'pallidum-external': {
    units: ['*:pallidum-external'],
    name: both('External globus pallidus', 'Globus pallidus externe'),
    aliases: ['GPe', 'globus pallidus externus', 'globus pallidus externa', 'external pallidum'],
  },
  'pallidum-internal': {
    units: ['*:pallidum-internal'],
    name: both('Internal globus pallidus', 'Globus pallidus interne'),
    aliases: ['GPi', 'globus pallidus internus', 'globus pallidus interna', 'internal pallidum'],
  },
  'ventral-pallidum': { units: ['*:ventral-pallidum'] },
  accumbens: { units: ['*:accumbens'] },
  'subthalamic-nucleus': { units: ['*:subthalamic'], aliases: ['STN'] },
  'substantia-nigra': { units: ['*:substantia-nigra'], aliases: ['locus niger'] },
  claustrum: { units: ['*:claustrum'] },
  // These two unions, the medial geniculate and the inferior colliculus answer to their published
  // names alone, ids included: a shorter one would name more, or less, than is drawn.
  'medial-septal-nucleus-and-diagonal-band': { units: ['*:septal'] },
  'substantia-innominata-and-basal-nucleus': { units: ['*:innominata'] },
  thalamus: { units: ['*:thalamus'] },
  hypothalamus: { units: ['*:hypothalamus'] },
  'mammillary-nuclei': { units: ['*:mammillary'] },
  'lateral-geniculate-nucleus': {
    units: ['*:lateral-geniculate'],
    aliases: ['LGN', 'lateral geniculate body', 'corps géniculé latéral'],
  },
  'dorsal-medial-geniculate-nucleus': { units: ['*:medial-geniculate'] },
  'zona-incerta': { units: ['*:zona-incerta'] },
  'bed-nucleus-of-stria-terminalis': {
    units: ['*:bnST'],
    aliases: ['BNST', 'bed nucleus of the stria terminalis'],
  },
  hippocampus: { units: ['*:hippocampus'], aliases: ['hippocampus', 'hippocampe'] },
  amygdala: {
    units: ['*:amygdala'],
    aliases: ['amygdala', 'amygdale', 'amygdaloid complex', 'complexe amygdalien'],
  },
  fornix: {
    units: ['*:fornix'],
    aliases: ['trigone cérébral'],
    drawnFrom: {
      source: 'SuperSynth',
      note: {
        en: 'Shows the tissue segmented as fornix; the fimbria is not included. It does not show individual axons or establish connectivity in this person. The shape and its MRI outline come from SuperSynth’s segmentation of this scan, because NextBrain’s label breaks into pieces. They can overlap neighbouring structures.',
        fr: 'Montre le tissu segmenté comme fornix ; la fimbria n’est pas incluse. Il ne montre pas les axones individuels et n’établit pas la connectivité chez cette personne. La forme et son contour sur l’IRM proviennent de la segmentation de cette IRM par SuperSynth, parce que l’étiquette de NextBrain se fragmente. Ils peuvent chevaucher les structures voisines.',
      },
    },
  },
  fimbria: { units: ['*:fimbria'] },
  'stria-terminalis': { units: ['*:stria-terminalis'] },
  'mammillothalamic-tract': {
    units: ['*:mammillothalamic'],
    aliases: ['mamillothalamic tract', 'tractus mamillothalamique'],
  },
  'superior-cerebellar-peduncle': { units: ['*:superior-cerebellar-peduncle'] },
  'inferior-cerebellar-peduncle': { units: ['*:inferior-cerebellar-peduncle'] },
  'anterior-commissure': { units: ['*:anterior-commissure'] },
  'optic-chiasm': { units: ['midline:optic-chiasm'] },
  'optic-tract': { units: ['*:optic-tract'], aliases: ['optic tracts', 'tractus optiques'] },
  'ventral-tegmental-area': { units: ['*:vta'], aliases: ['VTA', 'ATV'] },
  'corpus-callosum': {
    units: CALLOSUM.map((part) => `corpus-callosum-${part}`),
    name: both('Corpus callosum', 'Corps calleux'),
  },
  ...Object.fromEntries(
    CALLOSUM.map((part) => [
      `corpus-callosum-${part}`,
      { units: [`corpus-callosum-${part}`], aliases: [`${part} corpus callosum`] },
    ]),
  ),
  midbrain: {
    units: ['*:midbrain', '*:substantia-nigra', '*:red-nucleus', '*:vta', '*:inferior-colliculus'],
    name: both('Midbrain', 'Mésencéphale'),
    aliases: ['mesencephalon'],
  },
  pons: { units: ['*:pons'], name: both('Pons', 'Pont'), aliases: ['protubérance'] },
  medulla: {
    units: ['*:medulla', 'caudal-medulla'],
    name: both('Medulla oblongata', 'Bulbe rachidien'),
    aliases: ['medulla', 'bulbe', 'moelle allongée'],
  },
  'inferior-colliculus-central-nucleus': { units: ['*:inferior-colliculus'] },
  'red-nucleus': { units: ['*:red-nucleus'] },
  'locus-coeruleus': nucleus(
    '*:locus-coeruleus',
    ['LC', 'locus ceruleus'],
    both(
      'SegmentAAN agrees weakly with manual labels of this nucleus (Dice 0.38 in ten controls).',
      'SegmentAAN concorde peu avec le tracé manuel de ce noyau (Dice 0,38 chez dix témoins).',
    ),
  ),
  'periaqueductal-grey': nucleus('midline:periaqueductal-grey', [
    'PAG',
    'periaqueductal gray',
    'periaqueductal grey matter',
    'periaqueductal gray matter',
    'central gray',
  ]),
  'dorsal-raphe': nucleus('midline:dorsal-raphe', [
    'dorsal raphe nucleus',
    'noyau du raphé dorsal',
    'noyau raphé dorsal',
  ]),
  'median-raphe': nucleus('midline:median-raphe', [
    'median raphe nucleus',
    'noyau du raphé médian',
    'noyau raphé médian',
  ]),
  'pedunculotegmental-nucleus': nucleus('*:pedunculotegmental-nucleus', [
    'PPN',
    'pedunculopontine nucleus',
    'pedunculopontine tegmental nucleus',
    'noyau pédonculopontin',
  ]),
  cerebellum: {
    units: [...LOBULES.map((lobule) => `${lobule}-*`), ...VERMIS],
    name: both('Cerebellum', 'Cervelet'),
  },
  ...Object.fromEntries(
    LOBULES.map((lobule) => [
      lobule,
      { units: [`${lobule}-*`], aliases: CEREBELLAR_ALIASES[lobule] },
    ]),
  ),
  ...Object.fromEntries(
    VERMIS.map((part) => [part, { units: [part], aliases: CEREBELLAR_ALIASES[part] }]),
  ),
  'interposed-nuclei': {
    units: ['*:interposed'],
    aliases: ['interposed nucleus', 'globose and emboliform nuclei'],
  },
  'fastigial-nucleus': { units: ['*:fastigial'] },
  'dentate-nucleus': { units: ['*:dentate'], aliases: ['dentate nucleus', 'noyau dentelé'] },
  'lateral-ventricle': {
    units: ['ventricles-*'],
    aliases: ['lateral ventricles', 'ventricules latéraux'],
  },
  'third-ventricle': { units: ['third-ventricle'], aliases: ['3rd ventricle'] },
  'fourth-ventricle': { units: ['fourth-ventricle'], aliases: ['4th ventricle'] },
};

/** The best view of each Desikan-Killiany region that the lateral one does not show. */
export const CORTICAL_VIEWS: Record<string, View> = {
  superiorfrontal: 'raised',
  superiorparietal: 'raised',
  caudalanteriorcingulate: 'medial',
  cuneus: 'medial',
  entorhinal: 'inferior',
  frontalpole: 'oblique',
  fusiform: 'inferior',
  isthmuscingulate: 'medial',
  lateralorbitofrontal: 'inferior',
  lingual: 'medial',
  medialorbitofrontal: 'medial',
  paracentral: 'medial',
  parahippocampal: 'inferior',
  pericalcarine: 'medial',
  posteriorcingulate: 'medial',
  precuneus: 'medial',
  rostralanteriorcingulate: 'medial',
  temporalpole: 'inferior',
};
/** Drawn as two halves that meet at the midline: its distance from there means nothing. */
export const UNPAIRED = new Set([
  'anterior-commissure',
  'brainstem',
  'cerebellum',
  // CerebNet keeps the anterior vermis in these two.
  'lobule-v',
  'lobules-i-iv',
  'medulla',
  'midbrain',
  'pons',
  'ventricles',
]);
/** Cortex inside a sulcus, which no outside view shows. */
export const BURIED = new Set(['insula', 'pericalcarine', 'transversetemporal']);

/** Other exact names of cortical regions, by FreeSurfer's own. */
export const CORTICAL_ALIASES: Record<string, string[]> = {
  insula: ['insular cortex', 'insular lobe', 'cortex insulaire', 'lobe insulaire'],
  transversetemporal: ['Heschl’s gyrus', 'transverse temporal gyri', 'gyrus de Heschl'],
  pericalcarine: ['calcarine cortex', 'cortex calcarin'],
};

interface Sulcus {
  /** The Destrieux atlas's own names of its labels. */
  labels: string[];
  /** Given where the published name of the label does not name the whole. */
  name?: Text;
  aliases?: string[];
  view: View;
}

/**
 * The main sulci, as the cortex that lines them. The Destrieux atlas labels only parts of the
 * lateral sulcus, and the cingulate sulcus together with its gyrus.
 */
export const SULCI: Record<string, Sulcus> = {
  'central-sulcus': {
    labels: ['S_central'],
    aliases: ['central fissure', 'Rolandic fissure', 'fissure of Rolando', 'scissure de Rolando'],
    view: 'lateral',
  },
  'superior-temporal-sulcus': { labels: ['S_temporal_sup'], aliases: ['STS'], view: 'lateral' },
  'inferior-temporal-sulcus': { labels: ['S_temporal_inf'], view: 'lateral' },
  'superior-frontal-sulcus': { labels: ['S_front_sup'], view: 'raised' },
  'inferior-frontal-sulcus': { labels: ['S_front_inf'], view: 'lateral' },
  'precentral-sulcus': {
    labels: ['S_precentral-inf-part', 'S_precentral-sup-part'],
    name: both('Precentral sulcus', 'Sillon précentral'),
    view: 'lateral',
  },
  'postcentral-sulcus': { labels: ['S_postcentral'], view: 'lateral' },
  // The site's search takes IPS here too, though the label holds more.
  'intraparietal-sulcus': {
    labels: ['S_intrapariet_and_P_trans'],
    aliases: ['IPS'],
    view: 'raised',
  },
  'parieto-occipital-sulcus': {
    labels: ['S_parieto_occipital'],
    aliases: ['parieto-occipital fissure', 'scissure pariéto-occipitale'],
    view: 'medial',
  },
  'calcarine-sulcus': {
    labels: ['S_calcarine'],
    aliases: ['calcarine fissure', 'scissure calcarine'],
    view: 'medial',
  },
  'olfactory-sulcus': {
    labels: ['S_orbital_med-olfact'],
    aliases: ['olfactory sulcus', 'sillon olfactif'],
    view: 'inferior',
  },
};

interface Group {
  name: Text;
  /** In place of the list of its parts. */
  note?: Text;
  aliases?: string[];
  view: View;
  parts: string[];
}

/**
 * Larger structures made of the ones above. The lobes are FreeSurfer's own mapping of the
 * Desikan-Killiany regions, with the cingulate cortex apart
 * (surfer.nmr.mgh.harvard.edu/fswiki/CorticalParcellation).
 */
export const GROUPS: Record<string, Group> = {
  'cerebral-cortex': {
    name: both('Cerebral cortex', 'Cortex cérébral'),
    aliases: ['cortex'],
    note: both(
      'Drawn as all 34 Desikan-Killiany regions.',
      'Composition : les 34 régions de Desikan-Killiany.',
    ),
    view: 'lateral',
    parts: [], // Every cortical region, which build/scene.ts fills in.
  },
  'frontal-lobe': {
    name: both('Frontal lobe', 'Lobe frontal'),
    aliases: ['frontal lobes', 'frontal cortex', 'cortex frontal'],
    view: 'lateral',
    parts: [
      'superiorfrontal',
      'rostralmiddlefrontal',
      'caudalmiddlefrontal',
      'parsopercularis',
      'parstriangularis',
      'parsorbitalis',
      'lateralorbitofrontal',
      'medialorbitofrontal',
      'precentral',
      'paracentral',
      'frontalpole',
    ],
  },
  'parietal-lobe': {
    name: both('Parietal lobe', 'Lobe pariétal'),
    aliases: ['parietal lobes', 'parietal cortex', 'cortex pariétal'],
    view: 'lateral',
    parts: ['superiorparietal', 'inferiorparietal', 'supramarginal', 'postcentral', 'precuneus'],
  },
  'temporal-lobe': {
    name: both('Temporal lobe', 'Lobe temporal'),
    aliases: ['temporal lobes', 'temporal cortex', 'cortex temporal'],
    view: 'lateral',
    parts: [
      'superiortemporal',
      'middletemporal',
      'inferiortemporal',
      'bankssts',
      'fusiform',
      'transversetemporal',
      'entorhinal',
      'temporalpole',
      'parahippocampal',
    ],
  },
  'occipital-lobe': {
    name: both('Occipital lobe', 'Lobe occipital'),
    aliases: ['occipital lobes', 'occipital cortex', 'cortex occipital'],
    view: 'lateral',
    parts: ['lateraloccipital', 'lingual', 'cuneus', 'pericalcarine'],
  },
  'cingulate-cortex': {
    name: both('Cingulate cortex', 'Cortex cingulaire'),
    aliases: ['cingulate gyrus', 'gyrus cingulaire'],
    view: 'medial',
    parts: [
      'rostralanteriorcingulate',
      'caudalanteriorcingulate',
      'posteriorcingulate',
      'isthmuscingulate',
    ],
  },
  'anterior-cingulate-cortex': {
    name: both('Anterior cingulate cortex', 'Cortex cingulaire antérieur'),
    aliases: [
      'ACC',
      'anterior cingulate',
      'anterior cingulate gyrus',
      'gyrus cingulaire antérieur',
    ],
    view: 'medial',
    parts: ['rostralanteriorcingulate', 'caudalanteriorcingulate'],
  },
  'orbitofrontal-cortex': {
    name: both('Orbitofrontal cortex', 'Cortex orbito-frontal'),
    aliases: ['OFC', 'cortex orbitofrontal'],
    view: 'inferior',
    parts: ['lateralorbitofrontal', 'medialorbitofrontal'],
  },
  'inferior-frontal-gyrus': {
    name: both('Inferior frontal gyrus', 'Gyrus frontal inférieur'),
    aliases: ['IFG'],
    view: 'lateral',
    parts: ['parsopercularis', 'parstriangularis', 'parsorbitalis'],
  },
  'middle-frontal-gyrus': {
    name: both('Middle frontal gyrus', 'Gyrus frontal moyen'),
    aliases: ['MFG'],
    view: 'lateral',
    parts: ['rostralmiddlefrontal', 'caudalmiddlefrontal'],
  },
  'basal-ganglia': {
    name: both('Basal ganglia', 'Ganglions de la base'),
    aliases: ['noyaux gris centraux'],
    view: 'oblique',
    parts: [
      'caudate',
      'putamen',
      'globus-pallidus',
      'accumbens',
      'subthalamic-nucleus',
      'substantia-nigra',
    ],
  },
  brainstem: {
    name: both('Brainstem', 'Tronc cérébral'),
    aliases: ['brain stem'],
    view: 'oblique',
    parts: ['midbrain', 'pons', 'medulla'],
  },
  'dorsal-striatum': {
    name: both('Dorsal striatum', 'Striatum dorsal'),
    view: 'oblique',
    parts: ['caudate', 'putamen'],
  },
  striatum: {
    name: both('Striatum', 'Striatum'),
    view: 'oblique',
    parts: ['caudate', 'putamen', 'accumbens'],
  },
  'lentiform-nucleus': {
    name: both('Lentiform nucleus', 'Noyau lenticulaire'),
    aliases: ['lenticular nucleus', 'noyau lentiforme'],
    view: 'oblique',
    parts: ['putamen', 'globus-pallidus'],
  },
  ventricles: {
    name: both('Ventricles', 'Ventricules'),
    aliases: ['ventricular system', 'système ventriculaire', 'ventricules cérébraux'],
    view: 'oblique',
    parts: ['lateral-ventricle', 'third-ventricle', 'fourth-ventricle'],
  },
  'inferior-parietal-lobule': {
    name: both('Inferior parietal lobule', 'Lobule pariétal inférieur'),
    aliases: ['IPL'],
    view: 'lateral',
    parts: ['supramarginal', 'inferiorparietal'],
  },
};

interface TractUnit {
  /** The id in data/diffusion-cdmd.yaml; `*` stands for each side. */
  bundle: string;
  view: View;
  /** Given where a structure of the atlas has the published name. */
  name?: Text;
  aliases?: string[];
  /** What docs/features/tracts.md says this one leaves out. */
  caution?: Text;
  general?: Text;
}

const SLF_PART = both(
  'TractSeg outlines SLF I, II and III differently from the whole superior longitudinal fasciculus, which RecoBundles recognised.',
  'TractSeg délimite les SLF I, II et III autrement que le faisceau longitudinal supérieur entier, reconnu par RecoBundles.',
);
const slf = (part: string, digit: number): TractUnit => ({
  bundle: `slf${digit}-*`,
  view: 'lateral',
  aliases: [`SLF ${part}`],
  general: SLF_PART,
});

/** The published tracts of the same person, keyed by the tool's own id. */
export const TRACTS: Record<string, TractUnit> = {
  'arcuate-fasciculus': {
    bundle: 'af-*',
    view: 'lateral',
    aliases: ['arcuate', 'arcuate fascicle', 'faisceau arqué'],
  },
  'superior-longitudinal-fasciculus': { bundle: 'slf-*', view: 'lateral', aliases: ['SLF'] },
  'superior-longitudinal-fasciculus-i': slf('I', 1),
  'superior-longitudinal-fasciculus-ii': slf('II', 2),
  'superior-longitudinal-fasciculus-iii': slf('III', 3),
  'middle-longitudinal-fasciculus': { bundle: 'mdlf-*', view: 'lateral', aliases: ['MdLF'] },
  'inferior-longitudinal-fasciculus': { bundle: 'ilf-*', view: 'lateral', aliases: ['ILF'] },
  'inferior-fronto-occipital-fasciculus': {
    bundle: 'ifof-*',
    view: 'lateral',
    aliases: ['IFOF', 'inferior frontooccipital fasciculus', 'inferior occipitofrontal fasciculus'],
  },
  'uncinate-fasciculus': { bundle: 'uf-*', view: 'lateral', aliases: ['uncinate'] },
  cingulum: {
    bundle: 'cg-*',
    view: 'lateral',
    aliases: ['cingulum bundle'],
    caution: both(
      'They follow almost only the dorsal part of the cingulum.',
      'Elles suivent presque uniquement la partie dorsale du cingulum.',
    ),
  },
  'corticospinal-tract': {
    bundle: 'cst-*',
    view: 'oblique',
    aliases: ['CST', 'tractus corticospinal'],
    caution: both(
      'They mostly reach the leg area of the motor strip, few the hand or face area, and end above the decussation. In the pons, about one in five run behind the tract’s usual place, near the fourth ventricle: a known variant or a tracking error.',
      'Elles atteignent surtout l’aire de la jambe du cortex moteur, peu celles de la main ou du visage, et s’arrêtent au-dessus de la décussation. Dans le pont, environ une sur cinq passe en arrière de la position habituelle du faisceau, près du quatrième ventricule : une variante connue ou une erreur de reconstruction.',
    ),
  },
  'anterior-thalamic-radiation': {
    bundle: 'atr-*',
    view: 'oblique',
    aliases: ['ATR', 'anterior thalamic radiations'],
  },
  'middle-cerebellar-peduncle': { bundle: 'mcp', view: 'oblique', aliases: ['MCP'] },
  'inferior-cerebellar-peduncle-streamlines': {
    bundle: 'icp-*',
    view: 'oblique',
    name: both(
      'Inferior cerebellar peduncle streamlines',
      'Trajectoires du pédoncule cérébelleux inférieur',
    ),
  },
  'corpus-callosum-streamlines': {
    bundle: 'cc-1',
    view: 'oblique',
    name: both('Corpus callosum streamlines', 'Trajectoires du corps calleux'),
  },
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].map((segment): [string, TractUnit] => [
      `callosal-streamlines-${segment}`,
      { bundle: `callosum-${segment}`, view: 'oblique' },
    ]),
  ),
};
