import type { Language, Region } from '../../types/index.ts';
import definitionOf, { fullText } from './region-definitions.ts';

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

/** Whether a text calls the words primary, as “the primary visual cortex” does “visual cortex”. */
const callsPrimary = (text: string, words: string, lang: Language): boolean =>
  lang === 'fr'
    ? wordsAt(text, `${words} primaire`) >= 0 || wordsAt(text, `${words} primaires`) >= 0
    : wordsAt(text.replaceAll('non-primary', ''), `primary ${words}`) >= 0;

/**
 * The structures whose definition names what was searched for, with the sentence that does. A search
 * for a cortex lists the cortical regions before the structures connected with it, and the primary
 * area before the others; then come those whose sentence names it earliest. A definition also names a
 * region's neighbours, so the sentence is shown.
 */
export default function namedInDefinitions<R extends { region: Region }>(
  structures: readonly R[][],
  query: string,
  lang: Language,
): { sides: R[]; sentence: string }[] {
  const words = fold(query.trim());
  if (words.length < 2) return [];
  const ofCortex = wordsAt(words, 'cortex') >= 0;
  const sentencesOf = new Intl.Segmenter(lang, { granularity: 'sentence' });
  return structures
    .flatMap((sides) => {
      const definition = definitionOf(sides[0]!.region.id);
      if (!definition) return [];
      for (const { segment } of sentencesOf.segment(fullText(definition, lang))) {
        const folded = fold(segment);
        const at = wordsAt(folded, words);
        if (at < 0) continue;
        const cortical = ofCortex && sides[0]!.region.kind === 'cortex';
        const rank = !cortical ? 2 : callsPrimary(folded, words, lang) ? 0 : 1;
        return [{ sides, sentence: segment.trim(), at, rank }];
      }
      return [];
    })
    .toSorted((a, b) => a.rank - b.rank || a.at - b.at)
    .map(({ sides, sentence }) => ({ sides, sentence }));
}
