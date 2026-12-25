/**
 * French names the tabs use for one structure, without accents: the anatomy, the deficits and the circuits
 * each follow their own sources. A form may stop short of its ending, to hold for the plural and adjective.
 */
const FRENCH_EQUIVALENTS: readonly (readonly string[])[] = [
  ['ganglions de la base', 'noyaux gris centraux'],
  ['sous-thalam', 'subthalam'],
  ['mammillaire', 'mamillaire'],
  ['corps mammillaire', 'corps mamillaire', 'noyaux mammillaire', 'noyaux mamillaire'],
  ['noyau dentele', 'noyau dente'],
  ['noyaux denteles', 'noyaux dentes'],
  ['corps genicule', 'noyau genicule'],
  ['moelle allongee', 'bulbe rachidien'],
  ['lcr', 'lcs', 'liquide cephalo-rachidien', 'liquide cerebrospinal'],
  ['substance noire', 'substantia nigra'],
  ['orbito-front', 'orbitofront'],
  ['cortico-spin', 'corticospin'],
  ['temporo-pari', 'temporopari'],
];

const fold = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'");

/** An abbreviation is a word of its own; a longer form need only start one. */
const formIn = (form: string) =>
  new RegExp(
    String.raw`(?<![\p{L}\p{N}])${form}${form.length < 4 ? String.raw`(?![\p{L}\p{N}])` : ''}`,
    'u',
  );

const EQUIVALENTS = FRENCH_EQUIVALENTS.map((forms) => ({ forms, written: forms.map(formIn) }));

/** What was typed, then the same words with a structure's other French names, without accents. */
export function spellings(query: string): string[] {
  const typed = fold(query);
  const others = EQUIVALENTS.flatMap(({ forms, written }) => {
    const found = written.find((form) => form.test(typed));
    if (!found) return [];
    return forms.map((form) => typed.replace(found, form)).filter((text) => text !== typed);
  });
  return [query, ...others];
}
