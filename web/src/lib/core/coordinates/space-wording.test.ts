import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { CoordinateSpaces } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { loadTemplateCopy, scanCopy } from '../i18n/index.ts';
import { overlayWording } from './overlay-wording.ts';
import { spaceOptions, warpRefusal } from './space-wording.ts';

const scanner = {
  id: 'scanner',
  label: 'This scan’s space',
  description: '',
  native: { scanner: true },
};
const mni = { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym', description: 'fMRIPrep' };
const folder = (spaces: object[]) =>
  ({ spaces, unstated: { reads_as: 'scanner', alternatives: [] } }) as unknown as CoordinateSpaces;

test('a FreeSurfer folder’s template is offered after the scan’s own space', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const values = (options: { value: string }[]) => options.map(({ value }) => value);
  const registered = folder([scanner, mni]);
  assert.deepEqual(values(spaceOptions(registered, 'en')), ['unstated', 'mni152nlin2009casym']);
  assert.equal(spaceOptions(registered, 'fr')[0]!.label, scanCopy('fr').space);
  assert.deepEqual(values(spaceOptions(folder([scanner]), 'en')), ['unstated']);
});

test('Overlay on a folder says its template in its intro, and a refused warp after the scan’s own intro', async () => {
  await loadTemplateCopy(SCAN_ANATOMY);
  const scan = scanCopy('fr');
  const registered = overlayWording('fr', folder([scanner, mni]), 'mni152nlin2009casym');
  assert.equal(registered.intro, scan.template.overlayIntro);
  assert.equal(registered.caveat, scan.template.overlayCaveat);
  const refusal = { reason: 'gzip' } as const;
  const refused = { ...folder([scanner]), warp_refused: refusal } as CoordinateSpaces;
  assert.equal(
    overlayWording('fr', refused, 'unstated').intro,
    `${scan.overlay.intro} ${warpRefusal('fr', refusal)}`,
  );
});
