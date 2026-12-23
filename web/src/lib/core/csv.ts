/** A cell; text a spreadsheet would run as a formula is quoted with `'`, but not a peak label's leading `-`. */
export function csvCell(value: unknown): string {
  const text = String(value).replace(/^[=+@]/, "'$&");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC 4180 text: the first record's keys as the header, CRLF line ends, numbers as JavaScript writes them. */
export function encodeCsv(records: readonly Record<string, unknown>[]) {
  if (!records.length) throw new RangeError('No rows to export');
  const columns = Object.keys(records[0]);
  const lines = [columns, ...records.map((record) => columns.map((column) => record[column]))];
  return `${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
