/** A coordinate as papers print it: three numbers in millimetres. */
export type Coordinate = [number, number, number];

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * A pasted coordinate, forgiving of how a paper or table writes it: "-42, 22, 6", "(-42 22 6)",
 * "[-42;22;6]", tab-separated, with a true minus sign. Null unless it holds exactly three numbers.
 */
export function parseCoordinate(text: string): Coordinate | null {
  const plain = text
    .replaceAll('−', '-')
    .replace(/[()[\]{}]/g, ' ')
    .trim()
    .replace(/\s*mm$/i, '');
  // The French report separates its three decimal-comma values with semicolons.
  const fields = plain.split(';').map((field) => field.trim().replace(',', '.'));
  // A row copied from a table can end in a semicolon; after two values it marks a missing third.
  if (fields.at(-1) === '' && fields.length !== 3) fields.pop();
  // A blank axis must not turn a decimal comma into another separator.
  if (fields.includes('')) return null;
  // With two fields, a decimal comma would be read as the separator of a third.
  if (fields.length !== 1 && fields.length !== 3) return null;
  const tokens = fields.length === 3 ? fields : plain.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length !== 3 || !tokens.every((token) => NUMBER.test(token))) return null;
  return tokens.map(Number) as Coordinate;
}

/** Whether a copied position names surface RAS (i18n `framed`): this brain's own millimetres, not MNI. */
export const isSurfaceRas = (text: string): boolean => {
  const position = text.replace(/,?\s*(?:surface\s+RAS|RAS\s+de\s+surface)\s*$/i, '');
  return position !== text && parseCoordinate(position) !== null;
};
