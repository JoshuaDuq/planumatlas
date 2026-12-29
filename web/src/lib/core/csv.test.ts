import { expect, onTestFinished, test, vi } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import { csvCell, encodeCsv } from './csv.ts';

test('refuses a table without rows, which would have no header', () => {
  expect(() => encodeCsv([])).toThrow('No rows to export');
});

test('every row ends with the version and commit of the Planum that exported it', () => {
  const { version } = readRepoJson<{ version: string }>('web/package.json');
  const commit = '0123456789abcdef0123456789abcdef01234567';
  vi.stubEnv('PLANUM_COMMIT', commit);
  onTestFinished(() => void vi.unstubAllEnvs());
  expect(encodeCsv([{ area: 1.5 }, { area: 2 }]).split('\r\n')).toEqual([
    'area,planum_version,planum_commit',
    `1.5,${version},${commit}`,
    `2,${version},${commit}`,
    '',
  ]);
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
