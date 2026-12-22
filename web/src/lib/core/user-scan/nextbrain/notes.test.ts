import { expect, test } from 'vitest';
import { readRepoJson } from '../../../../../test/repo.ts';
import type { Manifest } from '../../../types/index.ts';
import { regionNotes } from './notes.ts';

test('a scan’s regions carry the published template’s notes after their own', () => {
  // The template has no note of its own brain, so its notes are those of the atlas alone. A surface
  // made another way than the segmentation has a note on that, which a scan's folder does not share.
  const { regions } = readRepoJson<Manifest>('public/models/mni152/manifest.json');
  const published = regions.filter(
    ({ atlas, whole_shape }) => atlas === 'nextbrain' && !whole_shape,
  );
  const noted = published.filter(({ notes }) => notes);
  expect(noted.length).toBeGreaterThan(50);
  expect(noted.length).toBeLessThan(published.length);
  for (const { id, notes } of published) {
    const { en, fr } = regionNotes(Number(id.split(':')[2]) % 10_000);
    const own = 'Estimated by fitting an atlas to your scan. Not for diagnosis or targeting.';
    expect(en).toBe(notes ? `${own} ${notes.en}` : own);
    if (notes) expect(fr.endsWith(` ${notes.fr}`)).toBe(true);
  }
});
