import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { CoordinateSpaces } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { loadTemplateCopy, scanCopy } from '../i18n/index.ts';
import { coordinateOptions, spaceOptions } from './space-wording.ts';

const scanner = {
  id: 'scanner',
  label: 'This scan’s space',
  description: '',
  native: { scanner: true },
};
const mni = { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym', description: 'fMRIPrep' };
const folder = (spaces: object[]) =>
  ({ spaces, unstated: { reads_as: 'scanner', alternatives: [] } }) as unknown as CoordinateSpaces;

test('a FreeSurfer folder’s template is offered to Coordinate after the scan’s own space, and not to Overlay', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const values = (options: { value: string }[]) => options.map(({ value }) => value);
  const registered = folder([scanner, mni]);
  assert.deepEqual(values(coordinateOptions(registered, 'en')), [
    'unstated',
    'mni152nlin2009casym',
  ]);
  assert.equal(coordinateOptions(registered, 'fr')[0]!.label, scanCopy('fr').space);
  // Overlay cannot invert every folder's field, so it keeps the scan's own space alone.
  assert.deepEqual(values(spaceOptions(registered, 'en')), ['unstated']);
  assert.deepEqual(values(coordinateOptions(folder([scanner]), 'en')), ['unstated']);
});
