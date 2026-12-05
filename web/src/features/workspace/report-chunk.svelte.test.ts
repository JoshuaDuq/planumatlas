// The lesion and coordinate reports arrive as their own chunk (BUILD-15); DetailView.svelte.test.ts refuses it.
import '../../styles/index.css';
import { afterEach, expect, test, vi } from 'vitest';
import { createShell } from '../../app/regions/shell-test-support.ts';

vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const shell = createShell();
afterEach(() => shell.close());

const detail = () => document.getElementById('inspector')!;
const report = () => detail().querySelector('.lesion-report');

test('BUILD-15 · a placed lesion’s report shows in the detail once its chunk arrives', async () => {
  await shell.open();
  const { lesion } = shell.app.world!;
  lesion.place([-40, 20, 10]);
  shell.app.ports.showDetail();
  await expect.poll(() => report()?.querySelector('h2')?.textContent).toBe('Lesion');
  expect(report()!.classList.contains('coordinate-report')).toBe(false);
  expect(detail().querySelector('[role="alert"]')).toBeNull();
});
