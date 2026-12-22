// Sections of the region sheet arrive as their own chunks (BUILD-15); inspector.svelte.test.ts loads them first.
import '../../styles/index.css';
import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Fixture from './inspector-test-support.svelte';

test.for([
  ['Boundary certainty', 'nextbrain:right:10394'],
  ['Segmentation agreement', 'aseg:left:18'],
  ['Stimulation responses', 'destrieux:left:14'],
  ['Functional connectivity (resting fMRI)', 'julich:left:1'],
] as const)('BUILD-15 · %s shows once its chunk arrives', async ([title, regionId]) => {
  await render(Fixture, { regionId });
  await expect
    .poll(
      () =>
        [...document.querySelectorAll('[data-index=research] details details > summary')].map(
          (summary) => summary.textContent!.trim(),
        ),
      { timeout: 10_000 },
    )
    .toContain(title);
});
