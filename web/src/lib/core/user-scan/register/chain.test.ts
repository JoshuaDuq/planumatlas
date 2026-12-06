import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { finalDistanceError, runChain } from './chain.ts';

describe('finalDistanceError', () => {
  it('reads mris_sphere’s last report, not its passes', () => {
    const log = [
      'pass 1: epoch 2 of 3 starting distance error %19.31',
      'starting distance error %19.27',
      'final distance error %19.27',
      'writing spherical brain to lh.sphere',
    ];
    expect(finalDistanceError(log)).toBe(19.27);
    expect(() => finalDistanceError(log.slice(0, 2))).toThrow('no final distance error');
  });
});

describe('runChain', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fails when a tool’s WebAssembly cannot be instantiated, as Emscripten’s factory never does', async () => {
    // A tool whose factory, like Emscripten's, settles only through instantiateWasm's callback.
    const tools = mkdtempSync(join(tmpdir(), 'chain-'));
    writeFileSync(
      join(tools, 'mris_smooth.js'),
      'export default (options) => new Promise((resolve) => options.instantiateWasm({}, () => resolve({})));',
    );
    // A module importing env.f, which the empty imports lack.
    const wasm = Buffer.from('0061736d0100000001040160000002090103656e7601660000', 'hex');
    vi.stubGlobal(
      'fetch',
      async (url: URL) => new Response(url.pathname.endsWith('.wasm') ? wasm : new Uint8Array(0)),
    );
    await expect(
      runChain('lh', new Uint8Array(0), pathToFileURL(`${tools}/`), () => {}),
    ).rejects.toThrow('WebAssembly.instantiate()');
  }, 2000);
});
