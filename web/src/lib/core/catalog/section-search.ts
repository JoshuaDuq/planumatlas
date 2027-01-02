/**
 * The brainstem structures outlined on the donor sections, and the levels of the sections, found by
 * name. Most have no region of their own: a result is the section, and the region whose Donor tissue
 * shows it.
 */
import type { Language, Region } from '../../types/index.ts';
import * as copy from '../i18n/areas/brainstem-sections.ts';
import { brainstemKey } from './brainstem-sections.ts';

/** The level each structure opens on: of those that outline it, the one where it is largest. */
export const STRUCTURE_LEVELS: Readonly<Record<string, string>> = {
  oculomotor: 'superior-colliculus',
  red_nucleus: 'superior-colliculus',
  superior_colliculus: 'superior-colliculus',
  periaqueductal_gray: 'superior-colliculus',
  substantia_nigra: 'superior-colliculus',
  crus_cerebri: 'superior-colliculus',
  inferior_colliculus: 'rostral-pons',
  scp_decussation: 'rostral-pons',
  mlf: 'rostral-pons',
  mesencephalic_trigeminal: 'rostral-pons',
  lateral_lemniscus: 'rostral-pons',
  superior_cerebellar_peduncle: 'trigeminal',
  pontine_nuclei: 'trigeminal',
  motor_trigeminal: 'trigeminal',
  principal_trigeminal: 'trigeminal',
  abducens: 'abducens-facial',
  facial: 'abducens-facial',
  superior_olive: 'abducens-facial',
  spinal_trigeminal: 'abducens-facial',
  lateral_vestibular: 'abducens-facial',
  medial_lemniscus: 'pontomedullary',
  central_tegmental_tract: 'pontomedullary',
  inferior_vestibular: 'pontomedullary',
  medial_vestibular: 'pontomedullary',
  ventral_cochlear: 'pontomedullary',
  inferior_cerebellar_peduncle: 'pontomedullary',
  inferior_olive: 'open-medulla',
  hypoglossal: 'open-medulla',
  dorsal_vagal: 'open-medulla',
  solitary: 'open-medulla',
  ambiguus: 'open-medulla',
  gracile: 'dorsal-column-nuclei',
  cuneate: 'dorsal-column-nuclei',
  external_cuneate: 'dorsal-column-nuclei',
};

const MIDBRAIN = ['learning:midbrain', 'nextbrain:384', 'aseg:midline:16'];
const PONS = ['learning:pons', 'nextbrain:580', 'aseg:midline:16'];
const MEDULLA = ['learning:medulla', 'nextbrain:662', 'aseg:midline:16'];
/** The part of the brainstem each level crosses, as each internal anatomy has it. */
export const LEVEL_REGIONS: Readonly<Record<string, readonly string[]>> = {
  'superior-colliculus': MIDBRAIN,
  'rostral-pons': PONS,
  trigeminal: PONS,
  'abducens-facial': PONS,
  pontomedullary: MEDULLA,
  'open-medulla': MEDULLA,
  'dorsal-column-nuclei': ['learning:caudal-medulla', 'nextbrain:662', 'aseg:midline:16'],
};

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\bnuclei\b/g, 'nucleus')
    .replace(/\bnoyaux\b/g, 'noyau')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !/^(of|the|du|de|des|la|le|les|l)$/.test(word));

/** The words asked for: “nucleus of the hypoglossal nerve” is the hypoglossal nucleus, the nerve is not. */
function asked(query: string): string[] {
  const all = words(query);
  return all.includes('nucleus') || all.includes('noyau')
    ? all.filter((word) => word !== 'nerve' && word !== 'nerf')
    : all;
}

export interface SectionResult<R> {
  /** Null for a level found by its own name. */
  structure: string | null;
  level: string;
  label: string;
  /** The words are the whole label, not a part of it or another name. */
  exact: boolean;
  /** Where a structure is outlined, in words; for a level, that it is one. */
  place: string;
  /** The region whose Donor tissue shows the section. */
  row: R;
}

/**
 * The outlined structures whose label has the words asked for, in any order, or whose other name
 * begins with them; then the levels so named that none of those structures opens.
 */
export default function sectionsNamed<R extends { region: Region; visible: boolean }>(
  rows: readonly R[],
  query: string,
  lang: Language,
): { heading: string; results: SectionResult<R>[] } {
  const {
    structures,
    levels,
    level: levelWord,
    otherNames,
    inSearch,
  } = lang === 'fr' ? copy.fr : copy.en;
  const needles = asked(query);
  if (!needles.length) return { heading: inSearch, results: [] };
  const phrase = needles.join(' ');
  const result = (structure: string | null, level: string): SectionResult<R>[] => {
    const label = structure ? structures[structure]! : levels[level]!;
    const own = words(label);
    const other = structure ? otherNames[structure] : undefined;
    if (
      !needles.every((needle) => own.some((word) => word.startsWith(needle))) &&
      !other?.some((name) => words(name).join(' ').startsWith(phrase))
    ) {
      return [];
    }
    const held = LEVEL_REGIONS[level]!.flatMap((key) =>
      rows.filter(({ region }) => brainstemKey(region) === key),
    );
    const row = held.find(({ visible }) => visible) ?? held[0];
    const exact = own.join(' ') === phrase;
    const place = structure ? levels[level]! : levelWord;
    return row ? [{ structure, level, label, exact, place, row }] : [];
  };
  const outlined = Object.entries(STRUCTURE_LEVELS).flatMap(([id, level]) => result(id, level));
  const named = Object.keys(LEVEL_REGIONS)
    .filter((level) => !outlined.some((found) => found.level === level))
    .flatMap((level) => result(null, level));
  return { heading: inSearch, results: [...outlined, ...named] };
}
