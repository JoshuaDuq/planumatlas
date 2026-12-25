import records from '../../../../../data/region-definitions.yaml';
import type { Language, Localised, Region } from '../../types/index.ts';

export interface RegionDefinition {
  text: Localised;
  /** What it connects with. `{side}` in the partner's id stands for the region's own side. */
  connection: { partner: string; text: Record<Language, ConnectionText> } | null;
  sources: { label: string; href: string }[];
  /** The region's own note has a row of its own, instead of moving into Parts. */
  keepNote: boolean;
}

/** A sentence around the partner's name. */
interface ConnectionText {
  before: string;
  name: string;
  after: string;
}

export interface DefinitionData {
  references: { id: string; short: string; pmid: string; doi: string }[];
  definitions: {
    /** The region id without its side. */
    id: string;
    /** Other region ids, sides included, that name the same structure. */
    also?: string[];
    source_name: string;
    sources: string[];
    keep_note?: boolean;
    text: Localised;
    /** The partner's name stands in brackets. */
    connection?: { partner: string; sources: string[]; text: Localised };
  }[];
  /** What a sheet says of where its atlas puts a region, under Segmentation limits. */
  notes: {
    regions: string[];
    /** The one brain it is true of. */
    anatomy?: string;
    text: Localised;
  }[];
  /** What anatomical studies say against the territory the arterial atlas puts first. */
  supply: {
    /** Region ids, without their side where both sides are meant. */
    regions: string[];
    /** The territory disputed: said only where it leads. */
    territory: string;
    text: Localised;
  }[];
}

function aroundPartner(sentence: string): ConnectionText {
  const [before, name, after] = sentence.split(/[[\]]/) as [string, string, string];
  return { before, name, after };
}

const data = records as DefinitionData;
const references = new Map(data.references.map((reference) => [reference.id, reference]));
const definitions = new Map<string, RegionDefinition>();
for (const { id, also = [], text, sources, keep_note = false, connection } of data.definitions) {
  const definition = {
    text,
    connection: connection
      ? {
          partner: connection.partner,
          text: { en: aroundPartner(connection.text.en), fr: aroundPartner(connection.text.fr) },
        }
      : null,
    sources: [...new Set([...sources, ...(connection?.sources ?? [])])].map((source) => {
      const { short, doi } = references.get(source)!;
      return { label: short, href: `https://doi.org/${doi}` };
    }),
    keepNote: keep_note,
  };
  definitions.set(id, definition);
  // A source region has no Parts section to move its note to.
  for (const same of also) definitions.set(same, { ...definition, keepNote: true });
}

// Some teaching units carry their side at the end of the id: `learning:crus-i-left`.
const sideless = (regionId: string) =>
  regionId.replace(/:(left|right|midline):/, ':').replace(/-(left|right)$/, '');

/** What a region is and where it sits, or null for one without a definition. */
export default function definitionOf(regionId: string): RegionDefinition | null {
  return definitions.get(regionId) ?? definitions.get(sideless(regionId)) ?? null;
}

/** The region this one's connection names, on the same side or the midline. */
export const partnerOf = (
  { connection }: RegionDefinition,
  { hemisphere }: Pick<Region, 'hemisphere'>,
): string | null => connection?.partner.replace('{side}', hemisphere) ?? null;

/** The definition as a reader sees it, its connection included. */
export function fullText({ text, connection }: RegionDefinition, lang: Language): string {
  if (!connection) return text[lang];
  const { before, name, after } = connection.text[lang];
  return `${text[lang]} ${before}${name}${after}`;
}

/** Where an atlas draws this region away from the anatomy it names on this brain, or null. */
export function noteOf(regionId: string, anatomy: string | undefined): Localised | null {
  const said = data.notes.filter(
    (note) => note.regions.includes(regionId) && (!note.anatomy || note.anatomy === anatomy),
  );
  if (!said.length) return null;
  const joined = (lang: Language) => said.map(({ text }) => text[lang]).join(' ');
  return { en: joined('en'), fr: joined('fr') };
}

const supply = new Map(
  data.supply.flatMap(({ regions, ...entry }) => regions.map((id) => [id, entry] as const)),
);

/** What anatomical studies say of a region's arterial supply where the atlas differs, or null. */
export function supplyOf(region: Region): Localised | null {
  const entry = supply.get(region.id) ?? supply.get(sideless(region.id));
  const leading = region.territories?.[0]?.territory ?? region.territories_near?.[0];
  return entry && entry.territory === leading ? entry.text : null;
}
