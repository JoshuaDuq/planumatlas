// The findings' text as the page downloads it (load.ts), from the address the build gives it.
import { afterEach, expect, test, vi } from 'vitest';
import authored from '../../../../../data/neuropsychology.yaml';
import index from '../../../../../data/neuropsychology.yaml?index';
import { loadClinicalProse } from './load.ts';
import { splitClinicalData } from './prose.ts';
import type { AuthoredClinicalData } from './types.ts';

const parts = splitClinicalData(authored as AuthoredClinicalData);
afterEach(() => void vi.restoreAllMocks());

const answer = (body: string, status = 200) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status }));

test('the index and the text served are the authored records’ two parts', async () => {
  expect(index).toEqual(parts.index);
  expect(await loadClinicalProse()).toEqual(parts.prose);
});

test('a refused, cut-off or replaced file is a failed download, and is asked for again', async () => {
  answer('', 503);
  await expect(loadClinicalProse()).rejects.toMatchObject({ code: 'asset-fetch' });
  answer(JSON.stringify(parts.prose).slice(0, 5000));
  await expect(loadClinicalProse()).rejects.toMatchObject({ code: 'asset-fetch' });
  answer('', 404);
  await expect(loadClinicalProse()).rejects.toMatchObject({ code: 'asset-updated' });
  vi.restoreAllMocks();
  await expect(loadClinicalProse()).resolves.toEqual(parts.prose);
});

test('text that is not the index’s own is refused', async () => {
  const { [parts.index.references[0]!.id]: _, ...references } = parts.prose.references;
  answer(JSON.stringify({ ...parts.prose, references }));
  await expect(loadClinicalProse()).rejects.toThrow('Invalid clinical catalog');
});
