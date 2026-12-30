// What a link may ask of the published brainstem sections, over the files the site serves.
import { expect, test } from 'vitest';
import type { Region } from '../types/index.ts';
import { sectionRequest } from './section-request.svelte.ts';

test('a link opens a published level, on a structure it outlines, under a region that shows sections', async () => {
  const published = (id: string, level: string, structure: string | null = null) =>
    sectionRequest.published({ id, atlas: id.split(':')[0] } as Region, { level, structure });
  expect(await published('learning:left:medulla', 'open-medulla')).toBe(true);
  // The arrows step a region through every level, not its own alone.
  expect(await published('learning:left:medulla', 'trigeminal', 'motor_trigeminal')).toBe(true);
  expect(await published('learning:left:medulla', 'open-medulla', 'motor_trigeminal')).toBe(false);
  expect(await published('learning:left:medulla', 'index')).toBe(false);
  expect(await published('learning:left:putamen', 'open-medulla')).toBe(false);
});
