import { expect, test } from 'vitest';
import { encodeCsv } from './csv.ts';

test('refuses a table without rows, which would have no header', () => {
  expect(() => encodeCsv([])).toThrow('No rows to export');
});
