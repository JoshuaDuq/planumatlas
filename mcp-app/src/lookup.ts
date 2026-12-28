import type { Catalogue, Region, Side } from './regions.ts';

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
const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Both hippocampi are the hippocampus. */
const singular = (word: string) =>
  word.length < 4
    ? word
    : word
        .replace(/ices$/, 'ix')
        .replace(/ae$/, 'a')
        .replace(/i$/, 'us')
        .replace(/aux$/, 'au')
        .replace(/(?<![ui])s$/, '');

/** Case, accents, punctuation, number, side and a leading article do not tell two structures apart. */
const plain = (text: string) =>
  words(text)
    .filter((word) => !SIDES[word])
    .map(singular)
    .join(' ')
    .replace(/^(the|le|la|les|l) /, '');

/** The side that a name gives, as "left hippocampus" does. */
export const sideIn = (name: string): Side | undefined =>
  words(name)
    .map((word) => SIDES[word])
    .find(Boolean);

/** The smallest region a mesh belongs to. */
export function regionOf({ regions }: Catalogue, id: string): Region | undefined {
  const size = ({ members }: Region) => members.left.length + members.midline.length;
  return regions
    .filter(({ members }) => Object.values(members).some((ids) => ids.includes(id)))
    .toSorted((a, b) => size(a) - size(b))[0];
}

/** The region a name belongs to, or undefined. A near match is not an answer. */
export function findRegion({ regions }: Catalogue, name: string): Region | undefined {
  const wanted = plain(name);
  return regions.find((region) =>
    [region.id, region.name.en, region.name.fr, ...region.aliases].some(
      (candidate) => plain(candidate) === wanted,
    ),
  );
}
