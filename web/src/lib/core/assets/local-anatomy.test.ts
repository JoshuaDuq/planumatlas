import { expect, test } from 'vitest';
import { publishedRecord } from './published-assets.ts';
import { publish } from './published-test-support.ts';
import {
  completeLocalFiles,
  failLocalFiles,
  localFile,
  measuredLocalFile,
  measuredLocalFiles,
  measuringLocalFiles,
  serveLocalAnatomy,
} from './local-anatomy.ts';

const BASE = new URL('https://planum.test/models/your-scan/');
const ANATOMY = {
  id: 'your-scan',
  display_name: 'Your scan',
  label: 'Your scan',
  individual: true,
};
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
const manifest = (spaces: string[]) =>
  bytes({ anatomy: ANATOMY, coordinate_spaces: { spaces }, regions: [] });
const url = (name: string) => new URL(name, BASE);

test('a measured file is served once the measures join the files, which keep the rest', async () => {
  const mesh = bytes('mesh');
  serveLocalAnatomy(
    ANATOMY,
    BASE,
    new Map([
      ['manifest.json', manifest(['scanner'])],
      ['a.glb', mesh],
    ]),
    false,
  );
  expect(measuringLocalFiles()).toBe(true);
  // A file opened on, and a URL elsewhere, are not waited for.
  expect(measuredLocalFile(url('a.glb'))).toBeUndefined();
  expect(measuredLocalFile('https://planum.test/models/cdmd/statistics.json')).toBeUndefined();
  const statistics = measuredLocalFile(url('statistics.json'))!;
  // Nor is it a published file the build must list.
  publish({});
  expect(publishedRecord(url('statistics.json'))).toBeNull();
  const whole = measuredLocalFiles();
  expect(() => serveLocalAnatomy(ANATOMY, BASE, new Map(), true)).toThrow('still being measured');
  const sheet = bytes({ quality: {} });
  completeLocalFiles(
    new Map([
      ['statistics.json', sheet],
      ['manifest.json', manifest(['scanner', 'mni'])],
    ]),
  );
  expect(measuringLocalFiles()).toBe(false);
  expect(await statistics).toBe(sheet);
  expect([...(await whole).keys()]).toEqual(['manifest.json', 'a.glb', 'statistics.json']);
  expect(localFile(url('a.glb'))).toBe(mesh);
  expect(JSON.parse(new TextDecoder().decode(localFile(url('manifest.json'))))).toMatchObject({
    coordinate_spaces: { spaces: ['scanner', 'mni'] },
  });
  // Served whole, nothing is waited for.
  serveLocalAnatomy(ANATOMY, BASE, new Map([['manifest.json', manifest(['scanner'])]]));
  expect(measuredLocalFile(url('statistics.json'))).toBeUndefined();
});

test('the measures give no file of the first view again, and change the manifest only in its spaces', async () => {
  serveLocalAnatomy(
    ANATOMY,
    BASE,
    new Map([
      ['manifest.json', manifest(['scanner'])],
      ['a.glb', bytes('mesh')],
    ]),
    false,
  );
  expect(() => completeLocalFiles(new Map([['a.glb', bytes('other')]]))).toThrow(
    'The measures give a.glb again',
  );
  const changed = bytes({
    anatomy: { ...ANATOMY, label: 'Another' },
    coordinate_spaces: {},
    regions: [],
  });
  expect(() => completeLocalFiles(new Map([['manifest.json', changed]]))).toThrow(
    'The measures change the manifest beyond its coordinate spaces',
  );
  const statistics = measuredLocalFile(url('statistics.json'))!;
  const reason = new Error('Measuring failed');
  failLocalFiles(reason);
  await expect(statistics).rejects.toBe(reason);
  expect(measuringLocalFiles()).toBe(false);
  expect(() => completeLocalFiles(new Map())).toThrow('No local anatomy is being measured');
  // Asked for later, a file the measures were to give is refused with their reason; those opened on
  // stay, and another anatomy served forgets it.
  await expect(measuredLocalFile(url('statistics.json'))).rejects.toBe(reason);
  expect(measuredLocalFile(url('a.glb'))).toBeUndefined();
  expect(measuredLocalFile('https://planum.test/models/cdmd/statistics.json')).toBeUndefined();
  await expect(measuredLocalFiles()).rejects.toBe(reason);
  serveLocalAnatomy(ANATOMY, BASE, new Map([['manifest.json', manifest(['scanner'])]]));
  expect(measuredLocalFile(url('statistics.json'))).toBeUndefined();
});
