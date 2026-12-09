import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RegistrationError, type RegistrationFailure } from '../scan-error.ts';
import { finalDistanceError, licenceAccepted, runChain, STEPS } from './chain.ts';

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

describe('licenceAccepted', () => {
  it('refuses a file with fewer than four values without running a tool', async () => {
    // FreeSurfer's check takes a three-line file as an old-format licence; none is issued now.
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    const tools = new URL('file:///nowhere/');
    expect(await licenceAccepted('', tools)).toBe(false);
    expect(await licenceAccepted('reader@example.org\n12345\n *Cabcdefghijk\n', tools)).toBe(false);
    expect(fetched).not.toHaveBeenCalled();
  });
});

/**
 * A tool as Emscripten builds it, over a map of files: each writes what its command names, as text
 * that says what it read, so a result tells which files it was made from.
 */
const FAKE_TOOL = `
export default async (options) => {
  const files = new Map();
  const text = (name) => new TextDecoder().decode(files.get('/work/' + name));
  const write = (name, value) => files.set('/work/' + name.replace('/work/', ''), new TextEncoder().encode(value));
  const module = {
    ENV: {},
    FS: {
      mkdirTree() {},
      chdir() {},
      writeFile: (path, data) => files.set(path, data),
      readFile: (path) => files.get(path),
      readdir: (folder) => ['.', '..', ...[...files.keys()].filter((path) => path.startsWith(folder + '/')).map((path) => path.slice(folder.length + 1))],
    },
    callMain(args) {
      const tool = options.thisProgram;
      if (tool === 'mris_remesh') write(args[5], 'remeshed at ' + args[1] + ' from ' + text(args[3]));
      if (tool === 'mris_smooth') write(args[6], 'smoothed ' + text(args[5]));
      if (tool === 'mris_inflate') {
        write(args[1], 'inflated ' + text(args[0]));
        write(args[0].slice(0, 2) + '.sulc', 'depth of ' + text(args[0]));
      }
      if (tool === 'mris_sphere') {
        options.print('final distance error %1.5');
        write(args.at(-1), 'sphere');
      }
      if (tool === 'mris_register') write(args.at(-1), 'registered by ' + text('lh.sulc'));
      return 0;
    },
  };
  await new Promise((resolve) => options.instantiateWasm({}, resolve));
  for (const run of options.preRun) run(module);
  return module;
};`;

describe('runChain', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('measures the sulcal depth on a finer mesh of its own, apart from the registration’s files', async () => {
    const tools = mkdtempSync(join(tmpdir(), 'chain-'));
    for (const tool of new Set(STEPS.map((step) => step.tool))) {
      writeFileSync(join(tools, `${tool}.js`), FAKE_TOOL);
    }
    // The smallest module: no import, nothing run.
    const wasm = Buffer.from('0061736d01000000', 'hex');
    vi.stubGlobal(
      'fetch',
      async (url: URL) => new Response(url.pathname.endsWith('.wasm') ? wasm : new Uint8Array(0)),
    );
    const steps: number[] = [];
    const { white, sphereReg, distanceError, depth } = await runChain(
      'lh',
      new TextEncoder().encode('fitted'),
      pathToFileURL(`${tools}/`),
      'licence',
      (step) => steps.push(step),
    );
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    expect(steps).toEqual(STEPS.map((_, step) => step));
    expect(distanceError).toBe(1.5);
    // The registration keeps its own mesh and reads the depth of that mesh.
    expect(text(white)).toBe('remeshed at 0.9 from fitted');
    expect(text(sphereReg)).toBe('registered by depth of smoothed remeshed at 0.9 from fitted');
    expect(text(depth.white)).toBe('remeshed at 0.75 from fitted');
    expect(text(depth.sulc)).toBe('depth of smoothed remeshed at 0.75 from fitted');
  });

  it('fails when a tool’s WebAssembly cannot be instantiated, as Emscripten’s factory never does', async () => {
    // A tool whose factory, like Emscripten's, settles only through instantiateWasm's callback.
    const tools = mkdtempSync(join(tmpdir(), 'chain-'));
    writeFileSync(
      join(tools, `${STEPS[0]!.tool}.js`),
      'export default (options) => new Promise((resolve) => options.instantiateWasm({}, () => resolve({})));',
    );
    // A module importing env.f, which the empty imports lack.
    const wasm = Buffer.from('0061736d0100000001040160000002090103656e7601660000', 'hex');
    vi.stubGlobal(
      'fetch',
      async (url: URL) => new Response(url.pathname.endsWith('.wasm') ? wasm : new Uint8Array(0)),
    );
    await expect(
      runChain('lh', new Uint8Array(0), pathToFileURL(`${tools}/`), 'licence', () => {}),
    ).rejects.toThrow('WebAssembly.instantiate()');
  }, 2000);

  /** How the chain on the fake tools fails with `tool` replaced by `failing`, served as `fetched` says. */
  const chainError = async (
    tool: string,
    failing: string,
    fetched: (url: URL) => Response = () => new Response(new Uint8Array(0)),
  ) => {
    const tools = mkdtempSync(join(tmpdir(), 'chain-'));
    for (const each of new Set(STEPS.map((step) => step.tool))) {
      if (each !== tool) writeFileSync(join(tools, `${each}.js`), FAKE_TOOL);
    }
    if (failing) writeFileSync(join(tools, `${tool}.js`), failing);
    const wasm = Buffer.from('0061736d01000000', 'hex');
    vi.stubGlobal('fetch', async (url: URL) =>
      url.pathname.endsWith('.wasm') ? new Response(wasm) : fetched(url),
    );
    return runChain(
      'rh',
      new TextEncoder().encode('fitted'),
      pathToFileURL(`${tools}/`),
      'licence',
      () => {},
    ).then(
      () => null,
      (error: unknown) => error,
    );
  };
  const failureOf = async (error: Promise<unknown>) => {
    const thrown = await error;
    expect(thrown).toBeInstanceOf(RegistrationError);
    return (thrown as RegistrationError).failure;
  };
  /** A tool that prints `lines`, then exits with `status`, or throws `thrown`. */
  const ending = (lines: string[], status: number, thrown?: string) => `
export default async (options) => {
  const module = {
    ENV: {},
    FS: { mkdirTree() {}, chdir() {}, writeFile() {}, readFile() {}, readdir: () => [] },
    callMain() {
      for (const line of ${JSON.stringify(lines)}) options.printErr(line);
      ${thrown ? `throw ${thrown};` : ''}
      return ${status};
    },
  };
  await new Promise((resolve) => options.instantiateWasm({}, resolve));
  for (const run of options.preRun) run(module);
  return module;
};`;

  it('names a tool that exits, its status and its hemisphere', async () => {
    const exited = chainError('mris_inflate', ending(['mris_inflate: bad surface'], 3));
    expect(await failureOf(exited)).toEqual({
      cause: 'exit',
      tool: 'mris_inflate',
      status: 3,
      side: 'right',
    } satisfies RegistrationFailure);
  });

  it('tells the licence FreeSurfer refused from another exit', async () => {
    const refused = ['ERROR: FreeSurfer license file /freesurfer/license.txt not valid'];
    expect(await failureOf(chainError('mris_remesh', ending(refused, 1)))).toEqual({
      cause: 'licence',
    });
  });

  it('tells memory that ran out, reported by the tool or as Emscripten aborts', async () => {
    const memory = { cause: 'memory', tool: 'mris_sphere', side: 'right' };
    const allocated = ['MRISalloc(163842, 327680): could not allocate faces'];
    expect(await failureOf(chainError('mris_sphere', ending(allocated, 1)))).toEqual(memory);
    for (const thrown of [
      `new WebAssembly.RuntimeError('Aborted(OOM). Build with -sASSERTIONS for more info.')`,
      `new RangeError('Array buffer allocation failed')`,
    ]) {
      expect(await failureOf(chainError('mris_sphere', ending([], 0, thrown)))).toEqual(memory);
    }
    // Another abort is Planum's to explain, not the reader's.
    const other = `new WebAssembly.RuntimeError('Aborted(native code called abort())')`;
    expect(await chainError('mris_sphere', ending([], 0, other))).toBeInstanceOf(
      WebAssembly.RuntimeError,
    );
  });

  it('names a file of the tools that could not be downloaded', async () => {
    const atlas = chainError(
      'mris_remesh',
      FAKE_TOOL,
      (url) => new Response('', { status: url.pathname.endsWith('.tif') ? 503 : 200 }),
    );
    expect(await failureOf(atlas)).toEqual({
      cause: 'download',
      file: 'rh.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif',
    });
    // A tool's script that cannot be imported, as one the server no longer has.
    expect(await failureOf(chainError('mris_smooth', ''))).toEqual({
      cause: 'download',
      file: 'mris_smooth.js',
    });
  });
});
