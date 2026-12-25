import { beforeEach, describe, expect, it, vi } from 'vitest';

describe.each([
  { records: 'clinical', data: 'neuropsychology.yaml?index', load: '../clinical/load.ts' },
  { records: 'circuit', data: 'circuits.yaml', load: '../learning/load.ts' },
])('BOOT-37 the $records records', ({ data, load }) => {
  const requested = vi.fn(() => ({ default: {} }));

  beforeEach(() => {
    vi.resetModules();
    requested.mockClear();
    vi.doMock(`../../../../../data/${data}`, requested);
    return () => {
      vi.doUnmock(`../../../../../data/${data}`);
      vi.resetModules();
    };
  });

  it('are requested once the cortex has arrived or failed, not before', async () => {
    let settle!: () => void;
    vi.stubGlobal('__planumCortex', new Promise<void>((resolve) => (settle = resolve)));
    await import(load);
    await new Promise((resolve) => setImmediate(resolve));
    expect(requested).not.toHaveBeenCalled();
    settle();
    await vi.waitFor(() => expect(requested).toHaveBeenCalledOnce());
  });

  it('are requested at once where the page fetches no cortex ahead', async () => {
    await import(load);
    await vi.waitFor(() => expect(requested).toHaveBeenCalledOnce());
  });
});
