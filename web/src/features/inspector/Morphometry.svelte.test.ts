// The left and right comparison: the whole label set on one person's brain, the selected pair alone
// on the template.
import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import cdmd from '../../../../public/models/cdmd/manifest.json';
import mni from '../../../../public/models/mni152/manifest.json';
import type { Manifest, Region } from '../../lib/types/index.ts';
import '../../styles/index.css';
import Morphometry from './Morphometry.svelte';

afterEach(cleanup);

const mount = (manifest: Manifest) =>
  render(Morphometry, {
    manifest,
    region: manifest.regions.find((r) => r.id === 'destrieux:left:14') as Region & {
      atlas: string;
    },
    lang: 'en',
    thickness: null,
    onregion: () => {},
    open: true,
  });
const pairs = () => document.querySelectorAll('dialog[open] .entry').length;
const labels = () =>
  [...document.querySelectorAll('dialog[open] label')].map((label) => label.textContent.trim());

describe('the left and right comparison', () => {
  test('lists every pair of the label set on an individual brain, with its filters', async () => {
    await mount(cdmd as unknown as Manifest);
    await expect.poll(pairs).toBeGreaterThan(1);
    expect(labels()).toContain('Label set');
  });

  test('shows the selected pair alone on the template, without the set’s filters', async () => {
    await mount(mni as unknown as Manifest);
    await expect.poll(pairs).toBe(1);
    expect(document.querySelector('dialog[open] .entry')!.textContent).toContain(
      'Triangular part of the inferior frontal gyrus',
    );
    expect(labels()).toEqual(['Measurement']);
    expect(document.querySelector<HTMLElement>('dialog[open] .toolbar')!.checkVisibility()).toBe(
      false,
    );
  });
});
