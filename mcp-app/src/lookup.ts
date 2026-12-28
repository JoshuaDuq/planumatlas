import { type Catalogue, type Region, type Side, sizeOf } from './regions.ts';

const SIDES: Record<string, Side> = {
  left: 'left',
  gauche: 'left',
  gauches: 'left',
  right: 'right',
  droit: 'right',
  droite: 'right',
  droits: 'right',
  droites: 'right',
};
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
const words = (text: string) =>
  text
    .replace(/['’]s\b/g, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Both hippocampi are the hippocampus, `lobes frontaux` the frontal lobe, and crus 1 crus I. */
const singular = (word: string) => {
  if (/^\d+$/.test(word)) return ROMAN[Number(word)] ?? word;
  if (word.length < 4) return word;
  return word
    .replace(/ices$/, 'ix')
    .replace(/ae$/, 'a')
    .replace(/i$/, 'us')
    .replace(/(aux|au|al)$/, 'a')
    .replace(/(?<![ui])s$/, '');
};

/** Case, accents, spaces, hyphens, number, side and a leading article tell no two structures apart. */
const plain = (text: string) =>
  words(text)
    .filter((word) => !SIDES[word])
    .map(singular)
    .join(' ')
    .replace(/^(the|le|la|les|l) /, '')
    .replaceAll(' ', '');

/** The sides that a name gives, as "left hippocampus" does. */
export const sidesIn = (name: string): Side[] => words(name).flatMap((word) => SIDES[word] ?? []);

/** The smallest region a mesh belongs to. */
export function regionOf({ regions }: Catalogue, id: string): Region | undefined {
  return regions
    .filter(({ members }) => Object.values(members).some((ids) => ids.includes(id)))
    .toSorted((a, b) => sizeOf(a) - sizeOf(b))[0];
}

/** Every region by each of its names, simplified. Where two share one, the first has it. */
export function byName({ regions }: Catalogue) {
  const found = new Map<string, Region>();
  for (const region of regions) {
    for (const name of [region.id, region.name.en, region.name.fr, ...region.aliases]) {
      const key = plain(name);
      if (!found.has(key)) found.set(key, region);
    }
  }
  return found;
}

/** The region a name belongs to, or undefined. A near match is not an answer. */
export const findRegion = (regions: Map<string, Region>, name: string) => regions.get(plain(name));
