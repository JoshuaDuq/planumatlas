/**
 * Writes dist/regions.json (names, notes and mesh ids), dist/scene.glb.gz (light meshes),
 * dist/tracts.gz (a share of the published streamlines), dist/sections.json (where planes cross the
 * solids and streamlines) and dist/assets/planes (every MRI section, with its cortical labels and
 * the cuts of the cortical regions between the pial and white surfaces) from the published CDMD
 * model. Names come from the site's own label functions.
 */
import { createRequire, registerHooks } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Document, NodeIO, type TypedArray } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Line3,
  Matrix3,
  Matrix4,
  Ray,
  Vector3,
} from 'three';
import type { Matrix4Tuple } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { labelOf } from '../../web/src/lib/core/catalog/labels.ts';
import {
  BURIED,
  type Catalogue,
  CORTICAL_ALIASES,
  CORTICAL_VIEWS,
  GROUPS,
  INTERNAL,
  type Language,
  LIMITS,
  type Note,
  type Region,
  SULCI,
  type Text,
  TRACTS,
} from '../src/regions.ts';
import { readTracts, TRACT_STEP_MM } from '../src/tracts.ts';
import { readTrk } from '../../web/src/lib/engine/diffusion/tract-decode.ts';
import { ribbonPatches, ribbonWedges } from '../../web/src/lib/engine/tissues/ribbon-wedges.ts';
import type { Measures } from '../src/scan.ts';
import { type Solid, writePlanes } from './planes.ts';
import { areaOf, crossing, type Plane, PLANES, STEP_MM as CUT_STEP_MM } from '../src/section.ts';

const MODELS = new URL('../../public/models/cdmd/', import.meta.url);
const DIFFUSION = new URL('../../public/diffusion/', import.meta.url);
const DIST = new URL('../dist/', import.meta.url);
/** About how many streamlines of a tract, both sides together, the view draws. */
const STREAMLINES = 300;
/** How far a drawn streamline may lie from the published one. */
const STREAMLINE_MM = 0.3;
/** The simplifier's error target; the distance it leaves is measured below. */
const TARGET_MM = 0.25;
/** No published vertex may lie farther than this from the light surface. */
const LIMIT_MM = 1;
/** Nor may a closed piece gain or lose more of its volume: 1 mm is much of a thin tract. */
const LIMIT_VOLUME = 0.02;
/** A structure lies inside another that hides this share of it. */
const HIDDEN = 0.75;
/** A shape that lacks this share of its label's volume says so. */
const SMALLER = 0.1;
/** A region covers a sulcus when it has this share of the cortex that lines it. */
const LINED = 0.05;
/** Of the head kept around the brain on the MRI sections. */
const MARGIN_MM = 8;
/** Positions are whole steps in a 16-bit integer, which reach ±1.6 m. */
const STEP_MM = 0.05;

const manifest = JSON.parse(readFileSync(new URL('manifest.json', MODELS), 'utf8'));
const published = new Map<string, any>(manifest.regions.map((region: any) => [region.id, region]));
const record = (id: string) => {
  const found = published.get(id);
  if (!found) throw new Error(`The published model has no region ${id}.`);
  return found;
};
const label = (id: string, lang: Language) => {
  const found = labelOf(record(id), lang);
  if (!found) throw new Error(`${id} has no ${lang} label.`);
  return found;
};
const unique = <T>(values: T[]) => [...new Set(values)];

const SOURCES: Record<string, string> = {
  nextbrain: 'NextBrain',
  aseg: 'FreeSurfer aseg',
  cerebnet: 'CerebNet',
};

/** The site's notes speak of the other units as shown beside this one, which they are not here. */
const REWORDED: [RegExp, string][] = [
  [/The teaching set includes/g, 'The region shown includes'],
  [/L’Ensemble pédagogique inclut/g, 'La région montrée inclut'],
  [/(is|are) shown separately/g, '$1 not included'],
  [/est représenté(e?) séparément/g, 'n’est pas inclus$1'],
  [/sont représentées séparément/g, 'ne sont pas incluses'],
  [/sont représentés séparément/g, 'ne sont pas inclus'],
  [/is a separate teaching unit/g, 'is not included'],
  [/constitue une unité pédagogique distincte/g, 'n’est pas inclus'],
  [
    / geniculate units are not included; this union does not isolate a motor or sensory relay territory\./g,
    ' geniculate nuclei are not included. No motor or sensory relay territory is shown apart.',
  ],
  [
    /Les unités géniculées latérale et médiale dorsale ne sont pas incluses ; cette union n’isole pas un territoire relais moteur ou sensoriel\./g,
    'Les noyaux géniculés latéral et médial dorsal ne sont pas inclus. Aucun territoire relais moteur ou sensoriel n’est montré à part.',
  ],
  // In view, a limit has to stand without the sentence before it.
  [/Celle du noyau septal médial/g, 'L’étiquette du noyau septal médial'],
  [
    /Fragmentation of this thin structure reflects the segmentation; the display does not fill the gaps\./g,
    'The gaps in this thin sheet come from NextBrain’s segmentation and are left unfilled.',
  ],
  [
    /La fragmentation de cette structure fine reflète la segmentation ; l’affichage ne comble pas les lacunes\./g,
    'Les lacunes de cette lame mince viennent de la segmentation de NextBrain et ne sont pas comblées.',
  ],
  [
    /CerebNet’s SUIT-based labels include the corresponding anterior vermis within the hemispheric lobules\. Vermis I–V cannot be isolated as separate units in this set\./g,
    'CerebNet’s labels follow the SUIT atlas, which has no separate vermis for lobules I–V: it is included here.',
  ],
  [
    /Les étiquettes de CerebNet fondées sur SUIT incluent le vermis antérieur correspondant dans les lobules hémisphériques\. Le vermis I–V ne peut pas être isolé en unités distinctes dans cet ensemble\./g,
    'Les étiquettes de CerebNet suivent l’atlas SUIT, qui n’a pas de vermis distinct pour les lobules I–V : il est inclus ici.',
  ],
  [
    /NextBrain’s simplified atlas places its pars compacta about 2 mm too ventral, on the pars reticulata\./g,
    'NextBrain places the pars compacta about 2 mm too ventral, on the pars reticulata. The label comes from the simplified version of the atlas.',
  ],
  [
    /L’atlas simplifié de NextBrain place sa pars compacta environ 2 mm trop en position ventrale, sur la pars reticulata\./g,
    'NextBrain place la pars compacta environ 2 mm trop ventralement, sur la pars reticulata. L’étiquette provient de la version simplifiée de l’atlas.',
  ],
  [
    /NextBrain’s simplified atlas places this area about 4\.5 mm anterior to its place in the CIT168 atlas, measured between centroids on the MNI template\./g,
    'NextBrain places this area about 4.5 mm in front of its place in the CIT168 atlas. The 4.5 mm are measured between centroids on the MNI template.',
  ],
  [
    /L’atlas simplifié de NextBrain place cette aire environ 4,5 mm en avant de sa position dans l’atlas CIT168, écart mesuré entre centroïdes sur le gabarit MNI\./g,
    'NextBrain place cette aire environ 4,5 mm en avant de sa position dans l’atlas CIT168. Ces 4,5 mm sont mesurés entre centroïdes sur le gabarit MNI.',
  ],
  [
    /In the published NextBrain atlas, this name has a different outline or marks a different region \(Dice ([\d.]+) with the simplified atlas used here\)\./g,
    'NextBrain’s published atlas and the simplified one used here agree poorly on this structure (Dice $1; 1 is a perfect match).',
  ],
  [
    /Dans l’atlas NextBrain publié, ce nom a un autre contour ou désigne une autre région \(Dice ([\d,]+) avec l’atlas simplifié utilisé ici\)\./g,
    'L’atlas publié de NextBrain et l’atlas simplifié utilisé ici concordent peu sur cette structure (Dice $1 ; 1 : superposition parfaite).',
  ],
  // It reads as if these nuclei lay in the shape; the limit on the pons says where they are.
  [/ This territory does not delineate individual cranial nerve nuclei or fibre pathways\./g, ''],
  [
    / Ce territoire ne délimite pas individuellement les noyaux des nerfs crâniens ou les voies de fibres\./g,
    '',
  ],
  // The card gives no volume, and says how thick the slab is in words of its own.
  [/The volume is that of a slab about 5 mm thick at the midline\.\s*/g, ''],
  [/Le volume est celui d’une tranche d’environ 5 mm d’épaisseur sur la ligne médiane\.\s*/g, ''],
];
const met = new Set<RegExp>();
const reword = (text: string) =>
  REWORDED.reduce((said, [from, to]) => {
    const reworded = said.replace(from, to);
    if (reworded !== said) met.add(from);
    return reworded;
  }, text);

const { parse } = createRequire(new URL('../../web/package.json', import.meta.url))('yaml');
// The site's build reads YAML as a module, and so does its lookup.
registerHooks({
  load: (url, context, next) =>
    url.endsWith('.yaml')
      ? {
          format: 'module',
          source: `export default ${JSON.stringify(parse(readFileSync(new URL(url), 'utf8')))}`,
          shortCircuit: true,
        }
      : next(url, context),
});
const {
  default: definitionOf,
  fullText,
  noteOf,
} = await import('../../web/src/lib/core/catalog/region-definitions.ts');

const internal = Object.entries(INTERNAL).map(
  ([id, { units, name, aliases = [], drawnFrom, general }]): Region => {
    const whole = (unit: string) => (unit.startsWith('aan:') ? unit : `learning:${unit}`);
    const of = (side: string) =>
      units.filter((unit) => unit.includes('*')).map((unit) => whole(unit.replace('*', side)));
    const members = {
      left: of('left'),
      right: of('right'),
      midline: units.filter((unit) => !unit.includes('*')).map(whole),
    };
    const drawn = [...members.left, ...members.midline];
    const first = drawn[0]!;
    if (drawn.some((unit) => record(unit).whole_shape) && !drawnFrom) {
      throw new Error(`${id} is drawn from another segmentation than its label: say which.`);
    }
    const notes = unique(drawn.map((unit) => JSON.stringify(record(unit).notes ?? null)))
      .map((note) => JSON.parse(note))
      .filter(Boolean)
      .map(({ en, fr }) => ({ en: reword(en), fr: reword(fr) }));
    // What the site says of these labels under Segmentation limits.
    const limits =
      drawnFrom || LIMITS[id]
        ? []
        : unique(drawn.map((unit) => JSON.stringify(noteOf(unit, 'cdmd'))))
            .map((note) => JSON.parse(note))
            .filter(Boolean)
            .map(({ en, fr }) => ({ en: reword(en), fr: reword(fr) }))
            .filter(({ en }) => en);
    return {
      id,
      name: name ?? { en: label(first, 'en').name, fr: label(first, 'fr').name },
      system: { en: label(first, 'en').group!, fr: label(first, 'fr').group! },
      aliases,
      // A union has its own name; the notes of its units describe units it does not show apart.
      notes: drawnFrom ? [drawnFrom.note ?? []].flat() : drawn.length === 1 ? notes : [],
      general: [...(general ? [general] : []), ...limits],
      sources: drawnFrom
        ? [drawnFrom.source]
        : unique(drawn.map((unit) => SOURCES[record(unit).source_atlas]!)),
      members,
      cortical: false,
      tract: false,
      encloses: [],
      view: 'oblique',
      buried: false,
    };
  },
);

/** FreeSurfer writes "lateral orbitofrontal" alone; others end one name with "gyrus" or "cortex". */
function endings(name: string) {
  const stem = name.replace(/ (cortex|gyrus|lobule)$/, '');
  return stem === name || name.includes(' of ') ? [] : [stem, `${stem} cortex`, `${stem} gyrus`];
}

const cortical: Region[] = manifest.regions
  .filter(
    ({ atlas, kind, hemisphere }: any) =>
      atlas === 'desikan' && kind === 'cortex' && hemisphere === 'left',
  )
  .map(({ id, source_name }: any): Region => ({
    id: source_name,
    name: { en: label(id, 'en').name, fr: label(id, 'fr').name },
    system: { en: label(id, 'en').group!, fr: label(id, 'fr').group! },
    // The gyri answer to M1 and S1 in the site's search, which lists them. Here one answer is
    // drawn, and a gyrus is not the area.
    aliases: unique([
      ...label(id, 'en').aliases,
      ...label(id, 'fr').aliases,
      ...endings(label(id, 'en').name),
      ...(CORTICAL_ALIASES[source_name] ?? []),
    ]).filter((alias) => !['M1', 'S1', 'GFI', label(id, 'en').name].includes(alias)),
    notes: [],
    sources: ['Desikan-Killiany'],
    members: { left: [id], right: [id.replace(':left:', ':right:')], midline: [] },
    cortical: true,
    tract: false,
    encloses: [],
    view: CORTICAL_VIEWS[source_name] ?? 'lateral',
    buried: BURIED.has(source_name),
  }));

const sulci = Object.entries(SULCI).map(([id, { labels, name, aliases = [], view }]): Region => {
  const of = (side: string) =>
    labels.map((label) => {
      const found = manifest.regions.find(
        ({ atlas, hemisphere, source_name }: any) =>
          atlas === 'destrieux' && hemisphere === side && source_name === label,
      );
      if (!found) throw new Error(`The Destrieux atlas has no ${side} ${label}.`);
      return found.id;
    });
  const members = { left: of('left'), right: of('right'), midline: [] };
  const [first] = members.left;
  const own = name ?? { en: label(first, 'en').name, fr: label(first, 'fr').name };
  return {
    id,
    name: own,
    system: { en: 'Sulci', fr: 'Sillons' },
    aliases,
    notes: [],
    general: [
      {
        en: 'A sulcus is drawn as the cortex that lines it, which also belongs to the gyri on either side.',
        fr: 'Un sillon est représenté par le cortex qui le tapisse, qui appartient aussi aux gyrus voisins.',
      },
    ],
    sources: ['Destrieux'],
    members,
    cortical: true,
    tract: false,
    encloses: [],
    view,
    buried: true,
  };
});

const single = new Map<string, Region>(
  [...internal, ...cortical].map((region) => [region.id, region]),
);
const groups = Object.entries(GROUPS).map(
  ([id, { name, aliases = [], note, view, parts }]): Region => {
    const all = parts.length ? parts : cortical.map((region) => region.id);
    const made = all.map((part) => {
      const region = single.get(part);
      if (!region) throw new Error(`${id} names ${part}, which is not a region.`);
      return region;
    });
    const members = (side: 'left' | 'right' | 'midline') =>
      unique(made.flatMap((region) => region.members[side]));
    const list = (lang: Language) => made.map((region) => region.name[lang]).join(', ');
    return {
      id,
      name,
      system: made.every((region) => region.cortical)
        ? { en: 'Cerebral cortex', fr: 'Cortex cérébral' }
        : { en: 'Internal structures', fr: 'Structures internes' },
      aliases,
      notes: [note ?? { en: `Drawn as: ${list('en')}.`, fr: `Composition : ${list('fr')}.` }],
      sources: unique(made.flatMap((region) => region.sources)),
      members: { left: members('left'), right: members('right'), midline: members('midline') },
      cortical: made.every((region) => region.cortical),
      tract: false,
      encloses: [],
      view,
      buried: false,
    };
  },
);

const diffusion = parse(
  readFileSync(new URL('../../data/diffusion-cdmd.yaml', import.meta.url), 'utf8'),
);
const bundles = new Map<string, any>(diffusion.bundles.map((bundle: any) => [bundle.id, bundle]));
const { files } = JSON.parse(readFileSync(new URL(diffusion.provenance, DIFFUSION), 'utf8'));
const CLASSES: Record<string, Region['system']> = {
  association: { en: 'Association tracts', fr: 'Faisceaux d’association' },
  projection: { en: 'Projection tracts', fr: 'Faisceaux de projection' },
  commissural: { en: 'Commissural tracts', fr: 'Faisceaux commissuraux' },
  cerebellar: { en: 'Cerebellar tracts', fr: 'Faisceaux cérébelleux' },
};
/** Of how many published streamlines one is drawn, the same on both sides. */
const every = new Map<string, number>();
const tracts = Object.entries(TRACTS).map(([id, tract]): Region => {
  const of = (side: string) =>
    tract.bundle.includes('*') ? [tract.bundle.replace('*', side)] : [];
  const members = {
    left: of('left'),
    right: of('right'),
    midline: tract.bundle.includes('*') ? [] : [tract.bundle],
  };
  const all = Object.values(members).flat();
  const [first] = all.map((bundle) => bundles.get(bundle));
  const published = all.map((bundle) =>
    files.find(({ file }: any) => bundles.get(bundle).file.endsWith(`/${file}`)),
  );
  const { method } = published[0];
  const total = published.reduce((sum, { streamlines }) => sum + streamlines, 0);
  const share = Math.ceil(total / STREAMLINES);
  for (const bundle of all) every.set(bundle, share);
  const name = (lang: Language): string =>
    tract.name?.[lang] ??
    (first.segment
      ? `${lang === 'en' ? 'Callosal streamlines' : 'Trajectoires calleuses'}, ${first.segment[lang]}`
      : first.name[lang].split(' · ')[0]);
  const named = (list: string[]) => list.map((bundle) => `tract:${bundle}`);
  return {
    id,
    name: { en: name('en'), fr: name('fr') },
    system: CLASSES[first.class]!,
    aliases: tract.aliases ?? [],
    notes: [
      {
        en: `Shows one in ${share} of the streamlines that ${method} found in this person’s diffusion MRI.`,
        fr: `Montre une trajectoire sur ${share} parmi celles que ${method} a trouvées dans l’IRM de diffusion de cette personne.`,
      },
      ...(tract.caution ? [{ ...tract.caution, limit: true as const }] : []),
    ],
    general: [
      ...(tract.general ? [tract.general] : []),
      {
        en: 'Streamlines are not axons, and their number does not measure the strength of a connection. On the MRI, each dot is where a streamline crosses the section.',
        fr: 'Les trajectoires ne sont pas des axones, et leur nombre ne mesure pas la force d’une connexion. Sur l’IRM, chaque point marque l’endroit où une trajectoire traverse la coupe.',
      },
    ],
    sources: [method],
    members: {
      left: named(members.left),
      right: named(members.right),
      midline: named(members.midline),
    },
    cortical: false,
    tract: true,
    encloses: [],
    view: tract.view,
    buried: false,
  };
});

const segmented: Region[] = [...groups, ...single.values(), ...sulci];
for (const [id, limit] of Object.entries(LIMITS)) {
  const region = segmented.find((each) => each.id === id);
  if (!region) throw new Error(`A limit is given for ${id}, which is not a region.`);
  region.notes.push(...[limit].flat().map((each) => ({ ...each, limit: true as const })));
}
for (const { members } of segmented) for (const id of Object.values(members).flat()) record(id);
const regions = [...segmented, ...tracts];

/** Sentences of the site's notes, and of those above, that give a limit, not the evidence for it. */
const LIMITING =
  /(?<!In this brain )NextBrain(?! names this label|’s label breaks)|geniculate nuclei are not included|The gaps in|can overlap|no separate vermis|FreeSurfer cuts|These cuts|FreeSurfer labels only|Its fibres continue|FreeSurfer’s label also|SegmentAAN|These are nuclei, not|The nuclei of the brainstem|A sulcus is|Streamlines are not axons/;
/** Limits that name what they hold for, and can be said once below several names. */
const SELF_STANDING = /^In the (midbrain|pons)|no separate vermis|^FreeSurfer cuts/;
/** A note as its description, then its limits. */
function parted(note: Note): Note[] {
  if (note.limit) return [note];
  const sentences = (text: string) => text.split(/(?<=[.!?]) (?=\p{Lu})/u);
  const [en, fr] = [sentences(note.en), sentences(note.fr)];
  if (en.length !== fr.length) throw new Error(`The two languages part differently: ${note.en}`);
  const of = (limit: boolean) => {
    const kept = (_: string, at: number) => LIMITING.test(en[at]!) === limit;
    return { en: en.filter(kept).join(' '), fr: fr.filter(kept).join(' ') };
  };
  return [of(false), { ...of(true), limit: true as const }].filter((part) => part.en);
}
for (const region of regions) {
  const parts = region.notes.flatMap(parted);
  region.notes = parts.filter(({ en }) => !SELF_STANDING.test(en));
  region.general = [
    ...parts.filter(({ en }) => SELF_STANDING.test(en)),
    ...(region.general ?? []).flatMap(parted),
  ];
}

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const scene = new Document();
scene.createExtension(KHRMeshQuantization).setRequired(true);
const buffer = scene.createBuffer();
const root = scene.createScene();
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const measured: Measures['meshes'] = {};
const shapes = new Map<string, { points: Float32Array; index: Uint32Array }>();
const reach = { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] };

/** The model counts metres to the right, up and back; the scan, millimetres R, A, S. */
function toScan(positions: Float32Array) {
  const points = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    points[i] = positions[i]! * 1000;
    points[i + 1] = -positions[i + 2]! * 1000;
    points[i + 2] = positions[i + 1]! * 1000;
    for (const axis of [0, 1, 2]) {
      reach.low[axis] = Math.min(reach.low[axis]!, points[i + axis]!);
      reach.high[axis] = Math.max(reach.high[axis]!, points[i + axis]!);
    }
  }
  return points;
}

/** Needs a closed mesh, so a cortical region is measured on its solid. */
function measure(points: Float32Array, index: Uint32Array): Measures['meshes'][string] {
  let volume = 0;
  const center = [0, 0, 0];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(points, index[i + k]! * 3));
    const part = a!.dot(b!.clone().cross(c!)) / 6;
    volume += part;
    const sum = a!.clone().add(b!).add(c!).toArray();
    for (const axis of [0, 1, 2]) center[axis]! += (part * sum[axis]!) / 4;
  }
  const areas = (plane: Plane) => {
    const { normal } = PLANES[plane];
    let [low, high] = [Infinity, -Infinity];
    for (const vertex of index) {
      low = Math.min(low, points[vertex * 3 + normal]!);
      high = Math.max(high, points[vertex * 3 + normal]!);
    }
    const from = Math.ceil(low);
    // The triangles that reach each plane.
    const near = Array.from(
      { length: Math.max(1, Math.floor(high) - from + 1) },
      (): number[] => [],
    );
    for (let i = 0; i < index.length; i += 3) {
      const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
      const heights = corners.map((vertex) => points[vertex * 3 + normal]!);
      const last = Math.min(Math.floor(Math.max(...heights)), from + near.length - 1);
      for (let at = Math.ceil(Math.min(...heights)); at <= last; at++) {
        near[at - from]!.push(...corners);
      }
    }
    const mm2 = near.map((corners, step) =>
      Number(areaOf(crossing(points, corners, plane, from + step)).toFixed(1)),
    );
    return { from, each: mm2 };
  };
  return {
    center: center.map((value) => Number((value / volume).toFixed(1))) as [number, number, number],
    volume: Math.round(Math.abs(volume)),
    areas: { sagittal: areas('sagittal'), coronal: areas('coronal'), axial: areas('axial') },
  };
}

let before = 0,
  after = 0,
  worst = { id: '', mm: 0 };

async function add(file: string, wanted: (id: string) => boolean) {
  const source = await io.read(new URL(file, MODELS).pathname);
  for (const node of source.getRoot().listNodes()) {
    const id = node.getName();
    if (!wanted(id)) continue;
    const closed = !/^(desikan|destrieux):/.test(id);
    const primitive = node.getMesh()!.listPrimitives()[0]!;
    const positions = new Float32Array(primitive.getAttribute('POSITION')!.getArray()!);
    const normals = primitive.getAttribute('NORMAL')!;
    const indices = new Uint32Array(primitive.getIndices()!.getArray()!);
    // Each piece on its own: a fragment a voxel or two wide would otherwise vanish into the error
    // allowed to the whole.
    const pieces = connected(indices, positions.length / 3).map((piece) =>
      simplify(piece, positions, closed),
    );
    const light = Uint32Array.from(pieces.flatMap((piece) => [...piece.light]));
    const mm = Math.max(...pieces.map((piece) => piece.mm));
    before += indices.length / 3;
    after += light.length / 3;
    if (mm > worst.mm) worst = { id, mm };
    const points = toScan(positions);
    if (closed) {
      measured[id] = measure(points, light);
      // A copy, since compactMesh below renumbers the list it is given.
      shapes.set(id, { points, index: light.slice() });
    }

    const [remap, count] = MeshoptSimplifier.compactMesh(light);
    const position = new Int16Array(count * 3);
    const normal = new Int8Array(count * 3);
    for (const [vertex, to] of remap.entries()) {
      if (to === 0xffffffff) continue;
      const at = positions.subarray(vertex * 3, vertex * 3 + 3);
      position.set(
        at.map((metres) => Math.round((metres * 1000) / STEP_MM)),
        to * 3,
      );
      normal.set(
        normals.getElement(vertex, []).map((value) => Math.round(value * 127)),
        to * 3,
      );
    }
    const accessor = (type: 'SCALAR' | 'VEC3', array: TypedArray) =>
      scene.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const mesh = scene.createMesh(id).addPrimitive(
      scene
        .createPrimitive()
        .setAttribute('POSITION', accessor('VEC3', position))
        .setAttribute('NORMAL', accessor('VEC3', normal).setNormalized(true))
        .setIndices(accessor('SCALAR', count < 65536 ? new Uint16Array(light) : light)),
    );
    root.addChild(
      scene
        .createNode(id)
        .setMesh(mesh)
        .setScale([STEP_MM / 1000, STEP_MM / 1000, STEP_MM / 1000]),
    );
  }
}

/** Triangle lists of the surfaces that share no vertex. */
function connected(indices: Uint32Array, vertices: number) {
  const parent = Uint32Array.from({ length: vertices }, (_, vertex) => vertex);
  const find = (vertex: number) => {
    while (parent[vertex] !== vertex) vertex = parent[vertex] = parent[parent[vertex]!]!;
    return vertex;
  };
  for (let i = 0; i < indices.length; i += 3) {
    parent[find(indices[i + 1]!)] = find(indices[i]!);
    parent[find(indices[i + 2]!)] = find(indices[i]!);
  }
  const pieces = new Map<number, number[]>();
  for (let i = 0; i < indices.length; i += 3) {
    const piece = find(indices[i]!);
    if (!pieces.has(piece)) pieces.set(piece, []);
    pieces.get(piece)!.push(indices[i]!, indices[i + 1]!, indices[i + 2]!);
  }
  return [...pieces.values()].map((piece) => Uint32Array.from(piece));
}

/** Of a closed surface, in the cube of the positions' unit. */
function volumeOf(positions: Float32Array, index: Uint32Array) {
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(positions, index[i + k]! * 3));
    volume += a!.dot(b!.cross(c!)) / 6;
  }
  return volume;
}

/** A lighter triangle list, and how far in mm its surface leaves the piece's farthest vertex. */
function simplify(piece: Uint32Array, positions: Float32Array, closed: boolean) {
  const whole = closed && volumeOf(positions, piece);
  for (let target = TARGET_MM; target > TARGET_MM / 100; target /= 2) {
    // Locked borders keep neighbouring parcels meeting without a gap.
    const [light] = MeshoptSimplifier.simplify(piece, positions, 3, 0, target / 1000, [
      'LockBorder',
      'ErrorAbsolute',
    ]);
    if (whole && Math.abs(volumeOf(positions, light) / whole - 1) > LIMIT_VOLUME) continue;
    const mm = light.length ? farthest(piece, positions, light) : Infinity;
    if (mm <= LIMIT_MM) return { light, mm };
  }
  return { light: piece, mm: 0 };
}

function farthest(piece: Uint32Array, positions: Float32Array, light: Uint32Array) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(light.slice(), 1));
  const tree = new MeshBVH(geometry);
  const point = new Vector3();
  let metres = 0;
  for (const vertex of new Set(piece)) {
    point.fromArray(positions, vertex * 3);
    metres = Math.max(metres, tree.closestPointToPoint(point)!.distance);
  }
  return metres * 1000;
}

const drawn = new Set(segmented.flatMap(({ members }) => Object.values(members).flat()));
// The whole cortex is the context of every view, its unlabelled medial wall included.
await add('cortex-desikan.glb', () => true);
for (const file of ['learning.glb', 'arousal-nuclei.glb', 'cortex-destrieux.glb']) {
  await add(file, (id) => drawn.has(id));
}

/** The subject's own pial and white surfaces, closed into one solid per cortical region. */
const envelopes = await io.read(new URL(manifest.solid_envelopes.file, MODELS).pathname);
const solids: Solid[] = [];
/** By atlas, the region of every vertex of the pial surface. */
const vertexIds: string[][] = [];
for (const atlas of ['desikan', 'destrieux']) {
  const { ribbon_labels: ribbon } = manifest.atlases.find(({ id }: any) => id === atlas);
  const labels = new Uint16Array(new Uint8Array(readFileSync(new URL(ribbon.file, MODELS))).buffer);
  vertexIds.push(Array.from(labels, (place) => ribbon.region_ids[place]));
  let label0 = 0;
  for (const side of ['left', 'right']) {
    const surface = (boundary: string) => {
      const node = envelopes
        .getRoot()
        .listNodes()
        .find((each) => each.getName() === `${side}:${boundary}`)!;
      const primitive = node.getMesh()!.listPrimitives()[0]!;
      return {
        position: primitive.getAttribute('POSITION')!.getArray() as Float32Array,
        index: primitive.getIndices()!.getArray()!,
      };
    };
    const [pial, white] = [surface('pial'), surface('white')];
    const patches = ribbonPatches(
      {
        faces: pial.index,
        pial: pial.position,
        white: white.position,
        labels: labels.subarray(label0, (label0 += ribbon.vertex_counts[side])),
      },
      false,
    );
    for (const [place, geometry] of ribbonWedges(patches)) {
      const id: string = ribbon.region_ids[place];
      if (!drawn.has(id)) continue;
      const points = toScan(geometry.getAttribute('position').array as Float32Array);
      const steps = Int16Array.from(points, (mm) => Math.round(mm / CUT_STEP_MM));
      const index = Uint32Array.from(geometry.getIndex()!.array);
      measured[id] = measure(points, index);
      solids.push({ id, steps, index });
    }
  }
}

mkdirSync(DIST, { recursive: true });
const parcels = solids.map(({ id }) => id).filter((id) => id.startsWith('desikan:'));

/** Every streamline kept is a published one, without the points that a straight line replaces. */
const { scanner_ras_to_surface_ras: toSurface } = JSON.parse(
  readFileSync(new URL(diffusion.reference_space, DIFFUSION), 'utf8'),
);
const scanner = new Matrix4().set(...(toSurface.flat() as Matrix4Tuple));
function straighten(points: Vector3[]): Vector3[] {
  const [from, to] = [points[0]!, points.at(-1)!];
  const chord = new Line3(from, to);
  const near = new Vector3();
  let [worst, split] = [0, 0];
  points.forEach((point, index) => {
    const mm = chord.closestPointToPoint(point, true, near).distanceTo(point);
    if (mm > worst) [worst, split] = [mm, index];
  });
  if (worst <= STREAMLINE_MM) return [from, to];
  return [
    ...straighten(points.slice(0, split + 1)).slice(0, -1),
    ...straighten(points.slice(split)),
  ];
}
const streams: Catalogue['tracts'] = [];
const words: number[] = [];
for (const [bundle, share] of every) {
  const file = gunzipSync(readFileSync(new URL(bundles.get(bundle).file, DIFFUSION)));
  const { pts, offsetPt0 } = readTrk(new Uint8Array(file).buffer);
  const lines: Vector3[][] = [];
  for (let line = 0; line + 1 < offsetPt0.length; line += share) {
    const points = Array.from({ length: offsetPt0[line + 1]! - offsetPt0[line]! }, (_, point) =>
      new Vector3().fromArray(pts, (offsetPt0[line]! + point) * 3).applyMatrix4(scanner),
    );
    lines.push(straighten(points));
  }
  const points = lines.flat();
  streams.push({ id: `tract:${bundle}`, lines: lines.length, points: points.length });
  words.push(...lines.map(({ length }) => length));
  for (const axis of ['x', 'y', 'z'] as const) {
    let before = 0;
    for (const point of points) {
      const step = Math.round(point[axis] / TRACT_STEP_MM);
      words.push(step - before);
      before = step;
    }
  }
}
const packed = Int16Array.from(words);
writeFileSync(new URL('tracts.gz', DIST), gzipSync(new Uint8Array(packed.buffer), { level: 9 }));

/** How many of the drawn streamlines cross each whole-millimetre plane, each counted once. */
const crossings = Object.fromEntries(
  [...readTracts(packed.buffer, streams)].map(([id, { points, starts }]) => {
    const counts = (plane: Plane) => {
      const { normal } = PLANES[plane];
      const spans = Array.from({ length: starts.length - 1 }, (_, line) => {
        const along = points
          .subarray(starts[line]! * 3, starts[line + 1]! * 3)
          .filter((_, index) => index % 3 === normal);
        return [Math.min(...along), Math.max(...along)] as const;
      });
      const from = Math.ceil(Math.min(...spans.map(([low]) => low)));
      const to = Math.floor(Math.max(...spans.map(([, high]) => high)));
      const each = Array.from(
        { length: to - from + 1 },
        // As `passes` counts a point on the plane: above it.
        (_, step) => spans.filter(([low, high]) => low < from + step && from + step <= high).length,
      );
      return { from, each };
    };
    return [
      id,
      { sagittal: counts('sagittal'), coronal: counts('coronal'), axial: counts('axial') },
    ];
  }),
);

/** Published triangles of the internal structures, in the scan's millimetres. */
function inner(ids: string[]) {
  const parts = ids.map((id) => shapes.get(id)!);
  const geometry = new BufferGeometry();
  const corners = parts.flatMap(({ points, index }) =>
    Array.from(index, (vertex) => points.subarray(vertex * 3, vertex * 3 + 3)),
  );
  const flat = new Float32Array(corners.length * 3);
  corners.forEach((corner, place) => flat.set(corner, place * 3));
  geometry.setAttribute('position', new BufferAttribute(flat, 3));
  geometry.computeBoundingBox();
  return geometry;
}
/** Towards where the reader stands when two internal structures open, from either side. */
const READERS = [-1, 1].flatMap((side) =>
  [-0.35, 0.35].map((height) => new Vector3(side * 0.8, 0.7, height).normalize()),
);
/** The share of one structure that another hides from there. */
function hiddenBy(inside: BufferGeometry, tree: MeshBVH) {
  const { position } = inside.attributes;
  const ray = new Ray();
  const each = Math.max(1, Math.floor(position!.count / 300));
  let [blocked, total] = [0, 0];
  for (let vertex = 0; vertex < position!.count; vertex += each) {
    ray.origin.fromBufferAttribute(position!, vertex);
    for (const direction of READERS) {
      ray.direction.copy(direction);
      if (tree.raycastFirst(ray, DoubleSide)) blocked++;
      total++;
    }
  }
  return blocked / total;
}
const solid = segmented.filter(({ cortical }) => !cortical);
for (const outer of solid) {
  const ids = [...outer.members.left, ...outer.members.midline, ...outer.members.right];
  for (const other of solid) {
    const own = new Set([...other.members.left, ...other.members.midline, ...other.members.right]);
    // What both have is drawn in the smaller one's colour.
    const rest = ids.filter((id) => !own.has(id));
    if (outer === other || !rest.length) continue;
    const [around, inside] = [inner(rest), inner([...own])];
    const reach = around.boundingBox!.clone().expandByScalar(1);
    if (!reach.containsBox(inside.boundingBox!)) continue;
    const share = hiddenBy(inside, new MeshBVH(around));
    if (share >= HIDDEN) outer.encloses.push(other.id);
  }
}

for (const sulcus of sulci) {
  const lining = vertexIds[0]!.filter((_, at) => sulcus.members.left.includes(vertexIds[1]![at]!));
  for (const region of [...groups, ...cortical]) {
    const own = lining.filter((id) => region.members.left.includes(id)).length;
    if (own / lining.length >= LINED) region.encloses.push(sulcus.id);
  }
}

for (const region of regions) {
  const found = Object.values(region.members).flat().map(definitionOf);
  // One of a part says too little of the whole.
  if (!found[0] || new Set(found.map((each) => each?.text)).size > 1) continue;
  const text: Text = {
    en: reword(fullText(found[0], 'en')),
    fr: reword(fullText(found[0], 'fr')),
  };
  region.definition = { text, sources: found[0].sources };
}

for (const region of segmented) {
  const ids = Object.values(region.members).flat();
  // A whole shape is not drawn from the label.
  if (region.cortical || ids.some((id) => record(id).whole_shape)) continue;
  const total = (of: (id: string) => number) => ids.reduce((sum, id) => sum + of(id), 0);
  const drawnMm3 = total((id) => volumeOf(shapes.get(id)!.points, shapes.get(id)!.index));
  const lost = 1 - Math.abs(drawnMm3) / total((id) => record(id).segmentation_volume_mm3);
  if (lost < SMALLER) continue;
  const percent = Math.round(lost * 100);
  const [source] = region.sources;
  region.notes.push(
    source === 'CerebNet'
      ? // The published surface leaves them out on purpose: brain_model/labels/cerebellum.py.
        {
          en: `The shape leaves out the fissures that this MRI shows as open. It is about ${percent}% smaller than CerebNet’s label.`,
          fr: `La forme exclut les fissures visiblement ouvertes sur cette IRM. Elle est environ ${percent} % plus petite que l’étiquette de CerebNet.`,
        }
      : {
          en: `Drawn about ${percent}% smaller than ${source}’s label: a smooth surface trims small shapes.`,
          fr: `Dessin environ ${percent} % plus petit que l’étiquette de ${source} : une surface lisse rogne les petites formes.`,
          limit: true,
        },
  );
}

const catalogue: Catalogue = {
  subject: manifest.anatomy.subject,
  regions,
  parcels,
  tracts: streams,
};
writeFileSync(new URL('regions.json', DIST), JSON.stringify(catalogue, null, 1));
await scene.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
scene
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
// The browser inflates it with its own DecompressionStream.
const glb = gzipSync(await io.writeBinary(scene), { level: 9 });
writeFileSync(new URL('scene.glb.gz', DIST), glb);
console.log(
  `${regions.length} regions; ${before} to ${after} triangles; farthest vertex ${worst.mm.toFixed(2)} mm (${worst.id}); ${(glb.length / 1e6).toFixed(2)} MB`,
);

const { mri, display } = JSON.parse(readFileSync(new URL('volumes.json', MODELS), 'utf8'));
const head = gunzipSync(readFileSync(new URL(mri.file, MODELS)));
const [columns, rows] = mri.shape;
// Rows of voxel_to_surface_ras_mm: R = 128 - i, A = k - 128, S = 128 - j.
const expected = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
];
if (JSON.stringify(mri.voxel_to_surface_ras_mm) !== JSON.stringify(expected) || mri.order !== 'F') {
  throw new Error('The scan is not laid out as this script reads it.');
}
const from = reach.low.map((value) => Math.floor(value) - MARGIN_MM) as [number, number, number];
const size = reach.high.map((value, axis) => Math.ceil(value) + MARGIN_MM - from[axis]! + 1) as [
  number,
  number,
  number,
];
const scan = new Uint8Array(size[0] * size[1] * size[2]);
const black = display.window_center - display.window_width / 2;
let voxel = 0;
for (let s = from[2]; s < from[2] + size[2]; s++) {
  for (let a = from[1]; a < from[1] + size[1]; a++) {
    for (let r = from[0]; r < from[0] + size[0]; r++) {
      const value = head[128 - r + columns * (128 - s + rows * (a + 128))]!;
      scan[voxel++] = Math.max(0, Math.min(255, ((value - black) / display.window_width) * 255));
    }
  }
}
/** The published label of every cortical voxel, on the grid of the scan. */
const tissue = JSON.parse(readFileSync(new URL('tissue-labels.json', MODELS), 'utf8')).atlases
  .desikan;
const tissues = new Uint16Array(
  new Uint8Array(gunzipSync(readFileSync(new URL(tissue.file, MODELS)))).buffer,
);
const [wide, tall, deep] = tissue.shape;
const corner = tissue.voxel_to_surface_ras_mm.map((row: number[]) => row[3]);
const aligned = expected.map((row, axis) => [...row.slice(0, 3), corner[axis]]);
if (
  JSON.stringify(tissue.voxel_to_surface_ras_mm) !== JSON.stringify(aligned) ||
  tissue.order !== 'F'
) {
  throw new Error('The labels are not laid out as this script reads them.');
}
const numbers = tissue.labels.map(({ region_id }: any) => parcels.indexOf(region_id) + 1);
const named = new Uint8Array(scan.length);
for (let k = 0, place = 0; k < deep; k++) {
  for (let j = 0; j < tall; j++) {
    for (let i = 0; i < wide; i++) {
      const [r, a, s] = [corner[0] - i - from[0], corner[1] + k - from[1], corner[2] - j - from[2]];
      const number = numbers[tissues[place++]!];
      if (number) named[r + size[0] * (a + size[1] * s)] = number;
    }
  }
}
/**
 * From the scan to the same head turned level: the rotation that best takes the published
 * registration's points onto the MNI template's, without its scaling, so millimetres stay the
 * person's own.
 */
function level() {
  const { field } = manifest.coordinate_spaces.spaces.find(
    ({ id }: any) => id === 'mni152nlin2009casym',
  );
  const steps = new Int16Array(
    new Uint8Array(gunzipSync(readFileSync(new URL(field.file, MODELS)))).buffer,
  );
  const toTemplate = new Matrix4().set(...(field.node_to_template_mm.flat() as Matrix4Tuple));
  const [wide, tall] = field.shape;
  const pairs: { scan: Vector3; template: Vector3 }[] = [];
  for (let node = 0; node < steps.length / 3; node++) {
    if (steps[node * 3] === field.outside) continue;
    const template = new Vector3(
      node % wide,
      Math.floor(node / wide) % tall,
      Math.floor(node / wide / tall),
    ).applyMatrix4(toTemplate);
    const shift = new Vector3().fromArray(steps, node * 3).multiplyScalar(field.unit_mm);
    pairs.push({ scan: shift.add(template), template });
  }
  const mean = (of: 'scan' | 'template') =>
    pairs.reduce((sum, pair) => sum.add(pair[of]), new Vector3()).divideScalar(pairs.length);
  const [scan, template] = [mean('scan'), mean('template')];
  const spread = new Matrix3().multiplyScalar(0);
  for (const pair of pairs) {
    const from = pair.scan.clone().sub(scan).toArray();
    const to = pair.template.clone().sub(template).toArray();
    // Column by column, as Matrix3 keeps its elements.
    for (let i = 0; i < 9; i++) {
      spread.elements[i]! += (to[i % 3]! * from[Math.floor(i / 3)]!) / pairs.length;
    }
  }
  // The rotation in a matrix is its polar factor, which this average with its own inverse
  // transpose settles on (Higham 1986).
  const turn = spread;
  for (let round = 0; round < 60; round++) {
    const other = turn.clone().invert().transpose();
    turn.elements.forEach((value, i) => (turn.elements[i] = (value + other.elements[i]!) / 2));
  }
  if (Math.abs(turn.determinant() - 1) > 1e-6) throw new Error('The head could not be levelled.');
  const move = template.sub(scan.applyMatrix3(turn)).toArray();
  return [0, 1, 2].map((row) =>
    [0, 3, 6]
      .map((column) => turn.elements[row + column]!)
      .concat(move[row]!)
      .map((value) => Number(value.toFixed(5))),
  );
}

const measures: Measures = {
  level: level(),
  scan: { from, size },
  meshes: measured,
  tracts: crossings,
};
writeFileSync(new URL('sections.json', DIST), JSON.stringify(measures));
const bytes = writePlanes(new URL('assets/planes/', DIST), measures.scan, scan, named, solids);
console.log(`scan ${size.join(' × ')} mm; sections ${(bytes / 1e6).toFixed(1)} MB`);

const unmet = REWORDED.filter(([from]) => !met.has(from));
if (unmet.length)
  throw new Error(`The site no longer says: ${unmet.map(([from]) => from).join(', ')}`);
