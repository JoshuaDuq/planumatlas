import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { z } from 'zod';
import published from '../dist/regions.json' with { type: 'json' };
import { bySize, COLORS, planumLink, isSulcus } from './link.ts';
import { byName, findRegion, regionOf, sidesIn } from './lookup.ts';
import {
  bestPlane,
  levelCenterOf,
  NOSE_UP,
  type Read,
  reachOf,
  sectionAt,
  shareOn,
} from './scan.ts';
import { FORMAT, type Plane, PLANES } from './section.ts';
import { LEAST_MM, offsetInWords, sceneInWords, sectionInWords } from './words.ts';
import {
  type Catalogue,
  IN_BRAINSTEM,
  INSIDE,
  type Language,
  MOST_REGIONS,
  NUMEROUS,
  type Region,
  type Side,
  UNPAIRED,
} from './regions.ts';

const VIEW = 'ui://planum/region';

const catalogue = published as unknown as Catalogue;
const named = byName(catalogue);

export interface ShownRegion {
  name: string;
  /** Null where it is the structure's own name, as for the insula. */
  system: string | null;
  /** The structure has no left and right of its own. */
  midline: boolean;
  notes: string[];
  /** Kept in view: the key of the directions, and where the shape is not what its name says. */
  limits: string[];
  /** The meshes in this structure's colour. */
  members: string[];
  /** Drawn see-through, as it would hide another of them. */
  open: boolean;
}

/** What the view draws and writes. */
export interface Shown {
  format: number;
  language: Language;
  subject: string;
  /** How far the head lay tipped back in the scanner, in degrees. */
  noseUp: number;
  /** Whose labels, and whose choice of streamlines, the picture is from. */
  sources: { labels: string[]; streamlines: string[] };
  sides: Side[];
  view: Region['view'];
  /** Drawn through a see-through cortex, not on it. */
  seeThrough: boolean;
  /** One of them lies in the brainstem, which is drawn around it. */
  inBrainstem: boolean;
  regions: ShownRegion[];
  /** Notes, and limits, that hold for several of them. */
  common: string[];
  commonLimits: string[];
  /** One tract alone, whose streamlines take the colour of the way they run. */
  byDirection: boolean;
  /** Names asked for that this atlas does not draw. */
  missing: string[];
  /** Parts that two of the regions have in common; they take the second one's colour. */
  shared: { parts: string[]; regions: [string, string] }[];
  /** The section that comes with the picture, and the planes the slider covers. */
  section: { plane: Plane; surfaceRasMm: number; reach: [number, number] };
  link: string;
}

/** What a model cannot guess from the atlas's name: the groups and the internal structures. */
const NAMED = catalogue.regions
  .filter(
    (region) =>
      !region.tract &&
      !NUMEROUS.has(region.id) &&
      !isSulcus(region) &&
      (!region.cortical || region.members.left.length > 1),
  )
  .map(({ name }) => name.en)
  .join(', ');

/** The callosal segments apart, whose names the refusal lists. */
export const TRACT_NAMES = [
  'Arcuate fasciculus',
  'Uncinate fasciculus',
  'Cingulum',
  'SLF',
  'SLF I',
  'SLF II',
  'SLF III',
  'MdLF',
  'ILF',
  'IFOF',
  'Corticospinal tract',
  'Anterior thalamic radiation',
  'Middle cerebellar peduncle',
  'Corpus callosum streamlines',
];

const DESCRIPTION = `Shows up to ${MOST_REGIONS} brain structures or tracts in interactive 3D and on an MRI section of one person (Planum atlas). Use it whenever the answer depends on where a brain structure lies, what it looks like or how structures relate in space, even if no picture was asked for. Do not use it for a structure only mentioned in passing, as in a question about a drug, a cell or a person. Ask for the exact structure when listed, not a larger one around it, and for all of them in one call. For functional or Brodmann areas, networks, lesions and tracts not listed, show the anatomical structure they lie in and say so. Not for diagnosis. It draws the lobes, the Desikan-Killiany gyri, the main sulci (such as Central sulcus), the ventricles, each cerebellar lobule (Lobules I–IV to Lobule X, Crus I, Crus II), Vermis VI to X, the corpus callosum in fifths (such as Corpus callosum, mid-anterior), the tracts ${TRACT_NAMES.join(', ')}, and: ${NAMED}.`;

const DIRECTIONS = {
  en: 'Colour is direction: red left–right, green front–back, blue up–down.',
  fr: 'La couleur est la direction : rouge gauche–droite, vert avant–arrière, bleu haut–bas.',
};
const names = (language: Language) =>
  catalogue.regions.map(({ name }) => name[language]).join('; ');
/** Whether one of the two is part of the other, so that a distance between them says nothing. */
const nested = (one: Region, other: Region) => {
  const ids = ({ members }: Region) => Object.values(members).flat();
  return (
    INSIDE[one.id]?.includes(other.id) ||
    INSIDE[other.id]?.includes(one.id) ||
    ids(one).some((id) => ids(other).includes(id))
  );
};
/** Under this share of its widest section, a structure is a speck there. */
const BARELY = 0.05;
const refuse = (...texts: string[]) => ({
  isError: true,
  content: texts.map((text) => ({ type: 'text' as const, text })),
});

// Built once: the Worker makes a server for every request, in little CPU time.
const SHOW_INPUT = z.object({
  regions: z
    .array(z.string().max(200))
    .min(1)
    .max(MOST_REGIONS)
    .describe(
      'Anatomical names without their side, for example ["hippocampus", "amygdala"] or ["precentral gyrus"]',
    ),
  hemisphere: z
    .enum(['left', 'right', 'both'])
    .optional()
    .describe('Omit unless the question is about one side'),
  language: z
    .string()
    .default('en')
    .describe(
      'Language code of the conversation, for example "es". The picture is written in French for "fr" and in English for any other',
    ),
});
const SECTION_INPUT = z.object({
  plane: z.enum(Object.keys(PLANES) as [Plane, ...Plane[]]),
  at: z.int().describe('Millimetres along the plane’s axis'),
  members: z.array(z.string()).max(200).describe('Meshes to outline'),
});
const jsonSchemaValidator = new AjvJsonSchemaValidator();

export function createServer(read: Read) {
  // The view tells a protocol error from a refusal, whose words are for the reader.
  const readPlane: Read = (path) =>
    read(path).catch(({ message }: Error) => {
      throw new McpError(ErrorCode.InternalError, message);
    });
  const server = new McpServer({ name: 'planum', version: '0.0.0' }, { jsonSchemaValidator });

  registerAppTool(
    server,
    'show_brain_regions',
    {
      title: 'Show brain regions',
      description: DESCRIPTION,
      inputSchema: SHOW_INPUT,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      _meta: { ui: { resourceUri: VIEW } },
    },
    async ({ regions: asked, hemisphere, language: spoken }) => {
      const french = /^fr(a|e|ench|ançais)?(?!\p{L})/iu.test(spoken);
      const language: Language = french ? 'fr' : 'en';
      const found = asked.map((name) => findRegion(named, name));
      const unknown = [...new Set(asked.filter((_, index) => !found[index]))];
      if (!found.some(Boolean)) {
        // The view shows the first text alone; the list is for the model.
        return french
          ? refuse(
              `Cette vue n’a pas de région nommée ${unknown.map((name) => `« ${name} »`).join(', ')}.`,
              `Régions disponibles : ${names('fr')}. Si l’une d’elles contient la structure demandée, refaire l’appel avec elle et dire laquelle est montrée.`,
            )
          : refuse(
              `This view has no region named ${unknown.map((name) => `“${name}”`).join(', ')}.`,
              `Available regions: ${names('en')}. If one of these contains the structure asked for, call again with it and say which one is shown.`,
            );
      }
      const regions = [...new Set(found.filter((region) => region !== undefined))];
      const cortical = regions.every((region) => region.cortical);
      // Cortex and long tracts show best on one hemisphere, from its side; the left stands for both.
      const lateral = regions.every(
        (region) => region.cortical || (region.tract && region.view === 'lateral'),
      );
      const given = new Set(
        [hemisphere, ...asked.flatMap((name, index) => (found[index] ? sidesIn(name) : []))].filter(
          (each) => each !== undefined,
        ),
      );
      const side = given.size > 1 ? 'both' : ([...given][0] ?? (lateral ? 'left' : 'both'));
      const sides: Side[] = side === 'both' ? ['left', 'right'] : [side];
      const views = new Set(regions.map(({ view }) => view));
      // Views from outside that show each other's regions too, the most particular last.
      const outer = (['lateral', 'raised', 'oblique'] as const).filter((view) => views.has(view));
      const only =
        views.size === 1 ? [...views][0]! : outer.length === views.size ? outer.at(-1)! : null;

      const own = ({ members }: Region) => [
        ...sides.flatMap((each) => members[each]),
        ...members.midline,
      ];
      const owner = new Map(
        bySize(regions).flatMap((region) => own(region).map((id) => [id, region] as const)),
      );
      const byDirection = regions.length === 1 && regions[0]!.tract;
      const general = Map.groupBy(
        regions.flatMap(({ general = [] }) => general),
        ({ en }) => en,
      );
      const common = [...general.values()]
        .filter(({ length }) => length > 1)
        .map(([note]) => note!);
      const notesOf = ({ notes, general: own = [] }: Region) => [
        ...(byDirection ? [{ ...DIRECTIONS, limit: true }] : []),
        ...notes,
        ...own.filter(({ en }) => general.get(en)!.length === 1),
      ];
      const drawn = regions.map((region): ShownRegion => ({
        name: region.name[language],
        system: region.system[language] === region.name[language] ? null : region.system[language],
        midline: !region.members.left.length,
        notes: notesOf(region).flatMap((note) => (note.limit ? [] : note[language])),
        limits: notesOf(region).flatMap((note) => (note.limit ? note[language] : [])),
        members: [...owner].filter(([, of]) => of === region).map(([id]) => id),
        open: regions.some(({ id }) => region.encloses.includes(id)),
      }));
      const covered = drawn.find(({ members }) => !members.length);
      if (covered) {
        return refuse(
          french
            ? `${covered.name} : les autres régions demandées couvrent toute cette région.`
            : `${covered.name}: the other regions asked for cover all of it.`,
        );
      }

      const shared = regions.flatMap((of) =>
        regions.flatMap((by) => {
          const parts = own(of).filter((id) => owner.get(id) === by);
          // A part asked for beside its whole is plain from the names.
          const inside = own(by).every((id) => own(of).includes(id));
          if (of === by || inside || !parts.length) return [];
          return [{ parts: [...new Set(parts.map((id) => regionOf(catalogue, id)!))], of, by }];
        }),
      );

      const standpoint: Region['view'] =
        sides.length === 1 || (cortical && only === 'inferior')
          ? (only ?? 'lateral')
          : cortical && (only === 'lateral' || only === 'raised')
            ? 'raised'
            : 'oblique';
      const best = bestPlane(
        regions.map(({ members }, index) =>
          (members.left.length ? sides.map((each) => members[each]) : [[]])
            .map((each) =>
              [...each, ...members.midline].filter((id) => drawn[index]!.members.includes(id)),
            )
            .filter((ids) => ids.length),
        ),
        // Seen from the side, a sagittal section has no edge to mark on the brain.
        ['lateral', 'raised'].includes(standpoint) ? 'sagittal' : null,
      );
      const crossed = regions.map(({ name }, index) => ({
        name: name.en,
        share: shareOn(drawn[index]!.members, best.plane, best.at),
      }));

      const sources = (tract: boolean) => [
        ...new Set(
          regions.filter((region) => region.tract === tract).flatMap((region) => region.sources),
        ),
      ];
      const seeThrough =
        !cortical ||
        !only ||
        // The other hemisphere hides a medial surface.
        (sides.length === 2 && only === 'medial') ||
        regions.some(({ buried }) => buried);
      const deep = regions.filter((region) => !region.cortical && !region.tract);
      const link = planumLink(regions, sides, language);
      const shown: Shown = {
        format: FORMAT,
        language,
        subject: catalogue.subject,
        noseUp: NOSE_UP,
        sources: { labels: sources(false), streamlines: sources(true) },
        sides,
        view: standpoint === 'oblique' && deep.length > 1 ? 'low' : standpoint,
        seeThrough,
        inBrainstem:
          regions.some(({ id }) => IN_BRAINSTEM.has(id)) &&
          !regions.some(({ id }) => ['brainstem', 'midbrain', 'pons', 'medulla'].includes(id)),
        regions: drawn,
        common: common.flatMap((note) => (note.limit ? [] : note[language])),
        commonLimits: common.flatMap((note) => (note.limit ? note[language] : [])),
        byDirection,
        missing: unknown,
        shared: shared.map(({ parts, of, by }) => ({
          parts: parts.map(({ name }) => name[language]),
          regions: [of.name[language], by.name[language]],
        })),
        section: {
          plane: best.plane,
          surfaceRasMm: best.at,
          reach: reachOf(
            drawn.flatMap(({ members }) => members),
            best.plane,
          ),
        },
        link: link.url,
      };
      const section = await sectionAt(
        readPlane,
        best.plane,
        best.at,
        drawn.flatMap(({ members }) => members),
      );
      const middles = (region: Region) =>
        sides.map((each) => levelCenterOf([...region.members[each], ...region.members.midline]));
      const paired = ({ id, members }: Region) => members.left.length > 0 && !UNPAIRED.has(id);
      // The centre of a curved bundle can lie outside it.
      const [first, ...others] = regions.filter(({ tract }) => !tract);
      const offsets = others
        .filter((region) => !nested(first!, region))
        .map((region) => ({
          name: region.name.en,
          offset: offsetInWords(middles(first!), middles(region), paired(first!) && paired(region)),
        }))
        .filter(({ offset }) => offset);
      const text = [
        `Drawn in a card, where the client shows cards: ${side === 'both' ? 'both hemispheres' : `the ${side} hemisphere`}.`,
        ...regions.map((region, index) =>
          [
            byDirection ? `- ${region.name.en}.` : `- ${region.name.en}, in ${COLORS[index]}.`,
            ...notesOf(region).map((note) => note.en),
          ].join(' '),
        ),
        ...common.map(({ en }) => en),
        ...shared.map(
          ({ parts, of, by }) =>
            `Common to ${of.name.en} and ${by.name.en}, and drawn in ${COLORS[regions.indexOf(by)]}: ${parts.map(({ name }) => name.en).join('; ')}.`,
        ),
        ...(unknown.length
          ? [
              `Not drawn, because this view has no region of that name: ${unknown.join('; ')}. The card says so.`,
            ]
          : []),
        sceneInWords(shown),
        ...regions.flatMap((region) => {
          const inside = regions.filter(({ id }) => region.encloses.includes(id));
          return inside.length
            ? `${region.name.en} is see-through too, as it would hide ${inside.map(({ name }) => name.en).join(' and ')}.`
            : [];
        }),
        sectionInWords(
          section,
          // The line is hidden where the section faces the reader.
          !(standpoint === 'medial' && best.plane === 'sagittal'),
          crossed.filter(({ share }) => !share).map(({ name }) => name),
          crossed.filter(({ share }) => share && share < BARELY).map(({ name }) => name),
        ),
        ...(offsets.length
          ? [
              `Centre to centre of these labels${sides.length > 1 ? ', on the left side' : ''}, any misplacement or missing part noted above included, with the head level as in the MNI template, from ${first!.name.en}: ${offsets.map(({ name, offset }) => `${name}, ${offset}`).join('; ')}. Differences under ${LEAST_MM} mm are left out. Both pictures keep the head as it lay in the scanner, about ${NOSE_UP}° nose-up, so heights can look different there.`,
            ]
          : []),
        `Source: ${(['labels', 'streamlines'] as const)
          .filter((kind) => shown.sources[kind].length)
          .map((kind) => `${shown.sources[kind].join(', ')} ${kind}`)
          .join(' and ')} from one person's MRI (MGH CDMD ${catalogue.subject}).`,
        `In Planum${link.less.length ? ` (${link.less.join(', ')})` : ''}: ${link.url}`,
      ].join('\n');
      return {
        content: [{ type: 'text', text }],
        // Some clients give the model this in place of the content.
        structuredContent: { text, ...shown },
        // Kept from the model, which cannot read it.
        _meta: { section },
      };
    },
  );

  registerAppTool(
    server,
    'read_mri_section',
    {
      title: 'Read MRI section',
      description:
        'Returns one MRI section, with the outlines of the given meshes, as data for the slider of the Planum card.',
      inputSchema: SECTION_INPUT,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      _meta: { ui: { visibility: ['app'] } },
    },
    // Not in `_meta`, which some clients drop. No model calls this tool.
    async ({ plane, at, members }) => ({
      content: [],
      structuredContent: { format: FORMAT, section: await sectionAt(readPlane, plane, at, members) },
    }),
  );

  registerAppResource(server, 'Brain region view', VIEW, {}, async () => ({
    contents: [
      {
        uri: VIEW,
        mimeType: RESOURCE_MIME_TYPE,
        text: JSON.parse(await read('view.json')),
        _meta: { ui: { prefersBorder: true } },
      },
    ],
  }));
  return server;
}
