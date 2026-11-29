// The copier's feedback belongs to the latest write: a new copy clears the last outcome, and an
// earlier write that ends late says nothing.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { attachAnnouncer } from './announcer.svelte.ts';
import { createCopier } from './clipboard.svelte.ts';

const WORDS = { copied: 'Copied', failed: 'Could not copy' };

let spoken: string[];
let release: () => void;
let pending: { resolve: () => void; reject: (error: unknown) => void }[];

beforeEach(() => {
  vi.useFakeTimers();
  spoken = [];
  const region = {
    set textContent(value: string) {
      spoken.push(value);
    },
    get textContent() {
      return spoken.at(-1) ?? '';
    },
  };
  release = attachAnnouncer(region as unknown as HTMLElement);
  pending = [];
  const writeText = () => new Promise<void>((resolve, reject) => pending.push({ resolve, reject }));
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  release();
  vi.useRealTimers();
});

test('a copy answers with its outcome', async () => {
  const copier = createCopier(() => WORDS);
  const copied = copier.copy('a');
  pending[0]!.resolve();
  expect(await copied).toBe('copied');
  const failed = copier.copy('b');
  pending[1]!.reject(new DOMException('Denied', 'NotAllowedError'));
  expect(await failed).toBe('failed');
  copier.dispose();
});

test('a new copy clears the last outcome while its write is pending', async () => {
  const copier = createCopier(() => WORDS);
  const first = copier.copy('a');
  pending[0]!.resolve();
  await first;
  expect(copier.state).toBe('copied');
  void copier.copy('b');
  expect(copier.state).toBe('idle');
  copier.dispose();
});

test('only the latest write settles and is said; an earlier one ending late is dropped', async () => {
  const copier = createCopier(() => WORDS);
  const earlier = copier.copy('a');
  const latest = copier.copy('b');
  pending[1]!.resolve();
  expect(await latest).toBe('copied');
  pending[0]!.reject(new DOMException('Denied', 'NotAllowedError'));
  expect(await earlier).toBeUndefined();
  expect(copier.state).toBe('copied');
  expect(spoken).toEqual(['Copied']);
  copier.dispose();
});
