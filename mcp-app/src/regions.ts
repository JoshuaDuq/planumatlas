/** The structures the tool can show, as unions of Planum's published units. */

/** How many structures one view tells apart by colour. */
export const MOST_REGIONS = 4;
export type Side = 'left' | 'right';
export type Language = 'en' | 'fr';
export type View = 'lateral' | 'medial' | 'inferior' | 'oblique' | 'raised' | 'low';
export type Text = Record<Language, string>;

/** A limit says that the shape is not all, or not only, what its name says. The rest describes. */
export interface Note extends Text {
  limit?: true;
}

export interface Region {
  id: string;
  name: Text;
  system: Text;
  aliases: string[];
  notes: Note[];
  /** What the structure is, as the site defines it. Groups and tracts have none. */
  definition?: { text: Text; sources: { label: string; href: string }[] };
  /** Notes that hold for other structures too, and are said once for all of them. */
  general?: Note[];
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

/** How many meshes a structure has on one side. */
export const sizeOf = ({ members }: Region) => members.left.length + members.midline.length;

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
  'lobule-ix': ['lobule IX', 'cerebellar tonsil', 'tonsille cérébelleuse', 'amygdale cérébelleuse'],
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

const SLAB = both(
  'FreeSurfer labels only a slab of the corpus callosum about 5 mm thick at the midline. Its fibres continue into both hemispheres.',
  'FreeSurfer n’étiquette qu’une tranche du corps calleux d’environ 5 mm d’épaisseur sur la ligne médiane. Ses fibres se prolongent dans les deux hémisphères.',
);

const nucleus = (unit: string, aliases: string[], note?: Text): Unit => ({
  units: [`aan:${unit}`],
  aliases,
  drawnFrom: { source: 'SegmentAAN', note },
  general: both(
    'The nuclei of the brainstem are hard to see on this MRI. SegmentAAN estimates their place from it and from five post-mortem brains: a shape is an approximate position, not an outline.',
    'Les noyaux du tronc cérébral se voient mal sur cette IRM. SegmentAAN estime leur position à partir de celle-ci et de cinq cerveaux post mortem : une forme indique une position approximative, pas un contour.',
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
    aliases: [
      'GPe',
      'globus pallidus externus',
      'globus pallidus externa',
      'globus pallidus pars externa',
      'globus pallidus external segment',
      'external segment of the globus pallidus',
      'external pallidum',
      'pallidum externe',
    ],
  },
  'pallidum-internal': {
    units: ['*:pallidum-internal'],
    name: both('Internal globus pallidus', 'Globus pallidus interne'),
    aliases: [
      'GPi',
      'globus pallidus internus',
      'globus pallidus interna',
      'globus pallidus pars interna',
      'globus pallidus internal segment',
      'internal segment of the globus pallidus',
      'internal pallidum',
      'pallidum interne',
    ],
  },
  'ventral-pallidum': { units: ['*:ventral-pallidum'] },
  accumbens: { units: ['*:accumbens'], aliases: ['NAc'] },
  'subthalamic-nucleus': { units: ['*:subthalamic'], aliases: ['STN', 'noyau subthalamique'] },
  'substantia-nigra': { units: ['*:substantia-nigra'], aliases: ['locus niger'] },
  claustrum: { units: ['*:claustrum'], aliases: ['avant-mur'] },
  // These two unions, the medial geniculate and the inferior colliculus answer to their published
  // names alone, ids included: a shorter one would name more, or less, than is drawn.
  'medial-septal-nucleus-and-diagonal-band': { units: ['*:septal'] },
  'substantia-innominata-and-basal-nucleus': { units: ['*:innominata'] },
  thalamus: { units: ['*:thalamus'] },
  hypothalamus: { units: ['*:hypothalamus'] },
  // Drawn as the nuclei of the body, which its note says in view.
  'mammillary-nuclei': {
    units: ['*:mammillary'],
    aliases: [
      'mammillary body',
      'mammillary bodies',
      'mamillary body',
      'mamillary bodies',
      'corps mamillaire',
      'corps mamillaires',
    ],
  },
  'lateral-geniculate-nucleus': {
    units: ['*:lateral-geniculate'],
    aliases: [
      'LGN',
      'lateral geniculate body',
      'corps géniculé latéral',
      'corps genouillé latéral',
    ],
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
        en: 'Shows the tissue segmented as fornix; the fimbria is not included. It does not show individual axons or establish connectivity in this person. The shape and its MRI outline come from SuperSynth’s segmentation of this scan, because NextBrain’s label breaks into pieces. The shape can overlap neighbouring structures.',
        fr: 'Montre le tissu segmenté comme fornix ; la fimbria n’est pas incluse. Il ne montre pas les axones individuels et n’établit pas la connectivité chez cette personne. La forme et son contour sur l’IRM proviennent de la segmentation de cette IRM par SuperSynth, parce que l’étiquette de NextBrain se fragmente. La forme peut chevaucher les structures voisines.',
      },
    },
  },
  fimbria: { units: ['*:fimbria'] },
  'stria-terminalis': { units: ['*:stria-terminalis'] },
  'mammillothalamic-tract': {
    units: ['*:mammillothalamic'],
    aliases: ['mamillothalamic tract', 'tractus mamillothalamique'],
  },
  'superior-cerebellar-peduncle': {
    units: ['*:superior-cerebellar-peduncle'],
    aliases: ['SCP'],
  },
  'inferior-cerebellar-peduncle': { units: ['*:inferior-cerebellar-peduncle'] },
  'anterior-commissure': { units: ['*:anterior-commissure'] },
  'optic-chiasm': { units: ['midline:optic-chiasm'], aliases: ['optic chiasma'] },
  'optic-tract': { units: ['*:optic-tract'], aliases: ['tractus optiques', 'bandelette optique'] },
  'ventral-tegmental-area': { units: ['*:vta'], aliases: ['VTA', 'ATV'] },
  'corpus-callosum': {
    units: CALLOSUM.map((part) => `corpus-callosum-${part}`),
    name: both('Corpus callosum', 'Corps calleux'),
    general: SLAB,
  },
  ...Object.fromEntries(
    CALLOSUM.map((part) => [
      `corpus-callosum-${part}`,
      {
        units: [`corpus-callosum-${part}`],
        aliases: [`${part} corpus callosum`],
        general: SLAB,
      },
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
      'SegmentAAN agrees weakly with manual labels of this nucleus (Dice 0.38 in ten controls; 1 is a perfect match).',
      'SegmentAAN concorde peu avec le tracé manuel de ce noyau (Dice 0,38 chez dix témoins ; 1 : superposition parfaite).',
    ),
  ),
  'periaqueductal-grey': nucleus('midline:periaqueductal-grey', [
    'PAG',
    'periaqueductal gray',
    'periaqueductal grey matter',
    'periaqueductal gray matter',
    'central gray',
    'central grey',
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
  'dentate-nucleus': {
    units: ['*:dentate'],
    aliases: ['dentate nucleus', 'noyau dentelé', 'noyau denté'],
  },
  'lateral-ventricle': {
    units: ['ventricles-*'],
    aliases: ['lateral ventricles', 'ventricules latéraux'],
  },
  'third-ventricle': { units: ['third-ventricle'], aliases: ['3rd ventricle', '3e ventricule'] },
  'fourth-ventricle': { units: ['fourth-ventricle'], aliases: ['4th ventricle', '4e ventricule'] },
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
/** Cortex that no outside view shows, or that the cerebellum hides most of from below. */
export const BURIED = new Set([
  'fusiform',
  'insula',
  'parahippocampal',
  'pericalcarine',
  'transversetemporal',
]);

/** Other exact names of cortical regions, by FreeSurfer's own. */
export const CORTICAL_ALIASES: Record<string, string[]> = {
  insula: ['insular cortex', 'insular lobe', 'cortex insulaire', 'lobe insulaire'],
  transversetemporal: ['Heschl’s gyrus', 'transverse temporal gyri', 'gyrus de Heschl'],
  pericalcarine: ['calcarine cortex', 'cortex calcarin'],
  superiortemporal: ['STG'],
  middletemporal: ['MTG'],
  inferiortemporal: ['ITG'],
  superiorfrontal: ['SFG'],
  superiorparietal: ['SPL'],
  supramarginal: ['SMG'],
  posteriorcingulate: ['PCC', 'cortex cingulaire postérieur'],
  parahippocampal: ['gyrus parahippocampal'],
};

const MIDCINGULATE = both(
  'Its caudal region is mostly anterior midcingulate cortex.',
  'Sa région caudale correspond surtout au cortex cingulaire moyen antérieur.',
);
const MIDBRAIN = both(
  'In the midbrain, NextBrain leaves out the crura cerebri, the large fibre bundles at the front. It also misplaces the ventral tegmental area and part of the substantia nigra, and draws the red nucleus too small.',
  'Dans le mésencéphale, NextBrain exclut les crus cerebri, les gros faisceaux de fibres à l’avant. Il place aussi mal l’aire tegmentale ventrale et une partie de la substance noire, et dessine le noyau rouge trop petit.',
);
// NextBrain gives most of what is missing to the white matter of the hindbrain.
const PONS = both(
  'In the pons, NextBrain leaves out most of the tegmentum, the back part, next to the fourth ventricle. The locus coeruleus, the raphe nuclei and the cranial nerve nuclei of the pons lie there.',
  'Dans le pont, NextBrain exclut la majeure partie du tegmentum, la partie postérieure, contre le quatrième ventricule. C’est là que se trouvent le locus cœruleus, les noyaux du raphé et les noyaux des nerfs crâniens du pont.',
);
const NO_VERMIS = both(
  'The vermis of this lobule is not included.',
  'Le vermis de ce lobule n’est pas inclus.',
);
const BROKEN = both(
  'NextBrain’s label breaks into pieces. The gaps are not anatomical.',
  'L’étiquette de NextBrain se fragmente. Les interruptions ne sont pas anatomiques.',
);
/**
 * Where a name promises more, or something else, than its label holds. The measurements and papers
 * are in the comments of data/region-definitions.yaml and in docs/features/internal-anatomy.md.
 */
export const LIMITS: Record<string, Text | Text[]> = {
  midbrain: MIDBRAIN,
  pons: PONS,
  brainstem: [MIDBRAIN, PONS],
  'fourth-ventricle': both(
    'The narrow channel at its top is the cerebral aqueduct, which runs through the midbrain.',
    'L’étroit canal à son sommet est l’aqueduc cérébral, qui traverse le mésencéphale.',
  ),
  'medial-septal-nucleus-and-diagonal-band': both(
    'Only about a tenth of this shape is the diagonal band.',
    'Un dixième seulement de cette forme, environ, correspond à la bande diagonale.',
  ),
  // Centres 4.2 mm (left) and 3.8 mm (right) above those of the Julich-Brain maps, carried to this
  // brain by the published MNI registration; the subthalamic nucleus, 3.7 and 3.6 mm.
  'zona-incerta': both(
    'NextBrain places this region about 4 mm higher than the Julich-Brain atlas does, on top of a subthalamic nucleus that also extends too high.',
    'NextBrain place cette région environ 4 mm plus haut que l’atlas Julich-Brain, au-dessus d’un noyau sous-thalamique qui remonte lui aussi trop haut.',
  ),
  'lateral-geniculate-nucleus': both(
    'NextBrain’s label is small: 73 mm³ on the left and 62 mm³ on the right. Published volumes range from 60 to 160 mm³ (Aldusary et al. 2019).',
    'L’étiquette de NextBrain est petite : 73 mm³ à gauche et 62 mm³ à droite. Les volumes publiés vont de 60 à 160 mm³ (Aldusary et al. 2019).',
  ),
  // In MNI space, the centres of the Julich-Brain maps are 7.2 mm apart.
  'fastigial-nucleus': both(
    'NextBrain draws this nucleus much smaller than it measures in post-mortem brains, about 45 mm³ per side (Tellmann et al. 2015). It also places the two nuclei too close together: their centres are about 2 mm apart, against 7 mm in the Julich-Brain atlas.',
    'NextBrain dessine ce noyau beaucoup plus petit que dans les cerveaux post mortem, où il mesure environ 45 mm³ par côté (Tellmann et al. 2015). Il place aussi les deux noyaux trop près l’un de l’autre : environ 2 mm séparent leurs centres, contre 7 mm dans l’atlas Julich-Brain.',
  ),
  posteriorcingulate: both(
    'This region holds posterior midcingulate cortex and only part of the posterior cingulate cortex, most of which lies in the isthmus and precuneus regions.',
    'Cette région comprend du cortex cingulaire moyen postérieur et une partie seulement du cortex cingulaire postérieur, situé surtout dans les régions de l’isthme et du précunéus.',
  ),
  caudalanteriorcingulate: both(
    'This region is mostly anterior midcingulate cortex.',
    'Cette région correspond surtout au cortex cingulaire moyen antérieur.',
  ),
  'anterior-cingulate-cortex': MIDCINGULATE,
  frontalpole: both(
    'This region covers only part of the frontal pole.',
    'Cette région ne couvre qu’une partie du pôle frontal.',
  ),
  temporalpole: both(
    'This region covers only part of the temporal pole.',
    'Cette région ne couvre qu’une partie du pôle temporal.',
  ),
  inferiorparietal: both(
    'The supramarginal gyrus, also part of the inferior parietal lobule, is not included.',
    'Le gyrus supramarginal, qui fait aussi partie du lobule pariétal inférieur, n’est pas inclus.',
  ),
  cerebellum: both(
    'Drawn as the lobules of its cortex. The white matter and the deep nuclei are not included.',
    'Composition : les lobules de son cortex. La substance blanche et les noyaux profonds ne sont pas inclus.',
  ),
  'basal-ganglia': both(
    'NextBrain’s subthalamic nucleus extends above the visible one, and its substantia nigra lies partly too ventral.',
    'Le noyau sous-thalamique de NextBrain dépasse vers le haut le noyau visible, et sa substance noire est en partie trop ventrale.',
  ),
  'subthalamic-nucleus': both(
    'NextBrain’s label extends above the nucleus visible on this person’s T2-weighted diffusion images.',
    'L’étiquette de NextBrain dépasse vers le haut le noyau visible sur les images de diffusion pondérées en T2 de cette personne.',
  ),
  'red-nucleus': both(
    'NextBrain’s label covers less than half of the nucleus visible on this person’s T2-weighted diffusion images.',
    'L’étiquette de NextBrain couvre moins de la moitié du noyau visible sur les images de diffusion pondérées en T2 de cette personne.',
  ),
  'stria-terminalis': BROKEN,
  'dorsal-medial-geniculate-nucleus': BROKEN,
  'lobule-vi': NO_VERMIS,
  'lobule-viib': NO_VERMIS,
  'lobule-viiia': NO_VERMIS,
  'lobule-viiib': NO_VERMIS,
};
/** What lies inside a structure without being one of its meshes. */
const NUCLEI = {
  midbrain: [
    'red-nucleus',
    'ventral-tegmental-area',
    'periaqueductal-grey',
    'dorsal-raphe',
    'pedunculotegmental-nucleus',
  ],
  pons: ['locus-coeruleus', 'median-raphe'],
};
export const INSIDE: Record<string, string[]> = {
  ...NUCLEI,
  brainstem: [...NUCLEI.midbrain, ...NUCLEI.pons],
  cerebellum: ['dentate-nucleus', 'interposed-nuclei', 'fastigial-nucleus'],
};
/** Seen through the cortex alone, these would seem to float in the temporal lobe. */
export const IN_BRAINSTEM = new Set([
  ...INSIDE.brainstem!,
  'substantia-nigra',
  'inferior-colliculus-central-nucleus',
]);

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
    aliases: [
      'central fissure',
      'Rolandic fissure',
      'fissure of Rolando',
      'sulcus of Rolando',
      'scissure de Rolando',
      'sillon de Rolando',
    ],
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
    aliases: ['IPS', 'sillon intrapariétal'],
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
    aliases: ['cortex', 'écorce cérébrale'],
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
    aliases: ['noyaux gris centraux', 'noyaux de la base'],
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
  /** What this one leaves out or adds, mostly from docs/features/tracts.md. */
  caution?: Text;
  general?: Text;
}

const SLF_PART = both(
  'TractSeg outlines SLF I, II and III differently from the whole superior longitudinal fasciculus, which RecoBundles recognised.',
  'TractSeg délimite les FLS I, II et III autrement que le faisceau longitudinal supérieur entier, reconnu par RecoBundles.',
);
const slf = (part: string, digit: number): TractUnit => ({
  bundle: `slf${digit}-*`,
  view: 'lateral',
  aliases: [`SLF ${part}`, `FLS ${part}`],
  general: SLF_PART,
});

/** The published tracts of the same person, keyed by the tool's own id. */
export const TRACTS: Record<string, TractUnit> = {
  'arcuate-fasciculus': {
    bundle: 'af-*',
    view: 'lateral',
    aliases: ['arcuate', 'arcuate fascicle', 'faisceau arqué'],
  },
  'superior-longitudinal-fasciculus': {
    bundle: 'slf-*',
    view: 'lateral',
    aliases: ['SLF', 'FLS', 'superior longitudinal fascicle'],
    // Ends by the nearest wmparc region: 19% of the left streamlines, 11% of the right.
    caution: both(
      'Some streamlines, about one in five on the left and one in ten on the right, end in the temporal lobe. This bundle is known to link the parietal and frontal lobes (Wang et al. 2016).',
      'Certaines trajectoires, environ une sur cinq à gauche et une sur dix à droite, se terminent dans le lobe temporal. Ce faisceau est connu pour relier les lobes pariétal et frontal (Wang et al. 2016).',
    ),
  },
  'superior-longitudinal-fasciculus-i': slf('I', 1),
  'superior-longitudinal-fasciculus-ii': slf('II', 2),
  'superior-longitudinal-fasciculus-iii': slf('III', 3),
  'middle-longitudinal-fasciculus': { bundle: 'mdlf-*', view: 'lateral', aliases: ['MdLF'] },
  'inferior-longitudinal-fasciculus': {
    bundle: 'ilf-*',
    view: 'lateral',
    aliases: ['ILF', 'inferior longitudinal fascicle'],
    // Ends by the nearest wmparc region: 23% of the left streamlines, 43% of the right.
    caution: both(
      'Many streamlines, more on the right, end in the parietal lobe. This bundle is known to link the occipital and temporal lobes (Herbet et al. 2018).',
      'Beaucoup de trajectoires, surtout à droite, se terminent dans le lobe pariétal. Ce faisceau est connu pour relier les lobes occipital et temporal (Herbet et al. 2018).',
    ),
  },
  'inferior-fronto-occipital-fasciculus': {
    bundle: 'ifof-*',
    view: 'lateral',
    aliases: ['IFOF', 'inferior frontooccipital fasciculus', 'inferior occipitofrontal fasciculus'],
  },
  'uncinate-fasciculus': {
    bundle: 'uf-*',
    view: 'lateral',
    aliases: ['uncinate', 'uncinate fascicle'],
  },
  cingulum: {
    bundle: 'cg-*',
    view: 'lateral',
    aliases: ['cingulum bundle'],
    caution: both(
      'The streamlines follow almost only the dorsal part of the cingulum.',
      'Les trajectoires suivent presque uniquement la partie dorsale du cingulum.',
    ),
  },
  'corticospinal-tract': {
    bundle: 'cst-*',
    view: 'oblique',
    aliases: ['CST', 'tractus corticospinal'],
    caution: both(
      'The streamlines mostly reach the leg area of the motor strip, few the hand or face area, and end above the decussation. In the pons, about one in five run behind the tract’s usual place, near the fourth ventricle: a known variant or a tracking error.',
      'Les trajectoires atteignent surtout l’aire de la jambe du cortex moteur, peu celles de la main ou du visage, et s’arrêtent au-dessus de la décussation. Dans le pont, environ une sur cinq passe en arrière de la position habituelle du faisceau, près du quatrième ventricule : une variante connue ou une erreur de reconstruction.',
    ),
  },
  'anterior-thalamic-radiation': {
    bundle: 'atr-*',
    view: 'oblique',
    aliases: ['ATR', 'anterior thalamic radiations'],
  },
  'middle-cerebellar-peduncle': {
    bundle: 'mcp',
    view: 'oblique',
    aliases: ['MCP'],
    caution: both(
      'The streamlines run from one cerebellar hemisphere to the other through the pons. The real fibres start in the pontine nuclei, and most cross to the opposite hemisphere.',
      'Les trajectoires vont d’un hémisphère cérébelleux à l’autre en passant par le pont. Les vraies fibres partent des noyaux du pont, et la plupart croisent vers l’hémisphère opposé.',
    ),
  },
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
