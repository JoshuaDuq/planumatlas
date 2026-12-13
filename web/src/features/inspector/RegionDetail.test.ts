import { render } from 'svelte/server';
import { expect, test, vi } from 'vitest';
import Fixture from './inspector-test-support.svelte';

// The fixture also mounts the global browser tooltip outside the region sheet.
vi.mock('../../lib/ui/Tooltip.svelte', () => ({ default: () => undefined }));

test.each([
  ['en', 'a millimetre or two across', '90.7%', 'exception'],
  ['fr', 'un ou deux millimètres', '90,7 %', 'exception'],
] as const)(
  'arousal nuclei have no single width and keep the PAG exception in %s',
  (lang, size, share, caveat) => {
    // CDMD label 7203 occupies 16 consecutive 0.375 mm voxels through its anchor.
    const { body } = render(Fixture, {
      props: { lang, regionId: 'aan:midline:periaqueductal-grey' },
    });
    const note = body.match(/class="selected-hint"[^>]*>(.*?)<\/p>/s)?.[1]?.replace(/\s+/g, ' ');
    expect(note).toContain(share);
    expect(note).toContain(caveat);
    expect(note).not.toContain(size);
  },
);
