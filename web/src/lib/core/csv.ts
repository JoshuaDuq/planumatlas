import { version } from '../../../package.json';

/**
 * The last columns of every table: published values can change between builds. The commit is
 * vite.config.ts's, which ends in `-dirty` or starts with `no-git-` where no commit is the build.
 */
export const planumBuild = () => ({
  planum_version: version,
  planum_commit: import.meta.env.PLANUM_COMMIT as string,
});

/** A cell; text a spreadsheet would run as a formula is quoted with `'`, but not a peak label's leading `-`. */
export function csvCell(value: unknown): string {
  const text = String(value).replace(/^[=+@]/, "'$&");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC 4180 text: the first record's keys and the build's as the header, CRLF line ends, numbers as JavaScript writes them. */
export function encodeCsv(records: readonly Record<string, unknown>[]) {
  if (!records.length) throw new RangeError('No rows to export');
  const build = planumBuild();
  const columns = Object.keys(records[0]);
  const lines = [
    [...columns, ...Object.keys(build)],
    ...records.map((record) => [
      ...columns.map((column) => record[column]),
      ...Object.values(build),
    ]),
  ];
  return `${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
