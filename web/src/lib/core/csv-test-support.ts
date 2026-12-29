/** A table without the two cells of the build that end each row, which csv.test.ts checks. */
export const withoutBuild = (csv: string): string => csv.replace(/,[^,\r]*,[^,\r]*(?=\r\n)/g, '');
