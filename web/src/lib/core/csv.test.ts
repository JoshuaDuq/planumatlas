import { expect, test } from 'vitest';
import { csvCell, encodeCsv } from './csv.ts';

test('refuses a table without rows, which would have no header', () => {
  expect(() => encodeCsv([])).toThrow('No rows to export');
});

test('quotes a formula a spreadsheet would run, but not a peak label or a negative number', () => {
  expect(['=SUM(A1)', '+x', '@x', '- L V1', -2.5, '=a,b'].map(csvCell)).toEqual([
    "'=SUM(A1)",
    "'+x",
    "'@x",
    '- L V1',
    '-2.5',
    '"\'=a,b"',
  ]);
});
