import type { Language, Region } from '../../types/index.ts';
import definitionOf from './region-definitions.ts';

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    // “Wernicke's area” and “Wernicke area” are one name.
    .replace(/'s\b/g, '');

/** Where a text holds the words as whole words; -1 where it does not. */
function wordsAt(text: string, words: string): number {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  return text.search(new RegExp(String.raw`(?<![\p{L}\p{N}])${escaped}(?![\p{L}\p{N}])`, 'u'));
}

/**
 * The structures whose definition names what was searched for, with the sentence that does, those
 * whose sentence opens with it first. A definition also names a region's neighbours, so the sentence
 * is shown.
 */
export default function namedInDefinitions<R extends { region: Region }>(
  structures: readonly R[][],
  query: string,
  lang: Language,
): { sides: R[]; sentence: string }[] {
  const words = fold(query.trim());
  if (words.length < 2) return [];
  const sentencesOf = new Intl.Segmenter(lang, { granularity: 'sentence' });
  return structures
    .flatMap((sides) => {
      const text = definitionOf(sides[0]!.region.id)?.text[lang];
      if (!text) return [];
      for (const { segment } of sentencesOf.segment(text)) {
        const at = wordsAt(fold(segment), words);
        if (at >= 0) return [{ sides, sentence: segment.trim(), at }];
      }
      return [];
    })
    .toSorted((a, b) => a.at - b.at)
    .map(({ sides, sentence }) => ({ sides, sentence }));
}
