import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { readRepoJson } from '../../../test/repo.ts';
import type { StimulationResponses } from '../../lib/core/catalog/stimulation-responses.ts';
import type { Language, Region } from '../../lib/types/index.ts';
import StimulationSection from './StimulationSection.svelte';

const stimulation = readRepoJson<StimulationResponses>(
  'public/models/cdmd/stimulation-responses.json',
);

function section(id: string, lang: Language) {
  return render(StimulationSection, {
    props: { region: { id, atlas: id.split(':')[0] } as Region, lang, stimulation },
  }).body.replace(/<[^>]*>/g, '');
}

test('a NextBrain constituent inherits the teaching label without a direct name match', () => {
  // The head of the caudate inherits BG through the teaching caudate.
  const head = section('nextbrain:left:48', 'en');
  expect(head).toContain('inherits the stimulation data for Basal ganglia');
  expect(head).not.toContain('Matched by name');
  expect(section('nextbrain:left:48', 'fr')).toContain('son groupe dans l’ensemble pédagogique');
  expect(section('learning:left:caudate', 'en')).toContain('Matched by name');
});
