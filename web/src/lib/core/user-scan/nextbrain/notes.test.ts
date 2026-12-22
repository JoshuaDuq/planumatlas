import { expect, test } from 'vitest';
import { readRepoJson } from '../../../../../test/repo.ts';
import type { Manifest } from '../../../types/index.ts';
import { regionNotes } from './notes.ts';

test('a scan’s regions carry the published template’s notes after their own', () => {
  // The template has no note of its own brain, so its notes are those of the atlas alone.
  const { regions } = readRepoJson<Manifest>('public/models/mni152/manifest.json');
  const published = regions.filter(({ atlas }) => atlas === 'nextbrain');
  const noted = published.filter(({ notes }) => notes);
  expect(noted.length).toBeGreaterThan(50);
  expect(noted.length).toBeLessThan(published.length);
  for (const { source_label_id, notes } of published) {
    const { en, fr } = regionNotes(source_label_id! % 10_000);
    const own = 'Estimated by fitting an atlas to your scan. Not for diagnosis or targeting.';
    expect(en).toBe(notes ? `${own} ${notes.en}` : own);
    if (notes) expect(fr.endsWith(` ${notes.fr}`)).toBe(true);
  }
});
