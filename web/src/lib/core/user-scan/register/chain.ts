// FreeSurfer 8.2's sphere registration of one hemisphere's white surface, in WebAssembly, with
// recon-all's commands but for the remeshing and mris_register's options (STEPS): remeshed, smoothed
// and inflated, its curvatures measured, mapped to a sphere, then registered to the folding atlas.
// Each tool gets a fresh instance (FreeSurfer keeps global state); files pass between them in memory.
// Each tool runs FreeSurfer's licence check on the reader's licence.
import { RegistrationError, type RegistrationFailure } from '../scan-error.ts';
import type { Hemisphere } from '../topofit/preprocess.ts';
import { writeSurface } from './surface-file.ts';

interface FreeSurferModule {
  ENV: Record<string, string>;
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    readdir(path: string): string[];
    chdir(path: string): void;
  };
  callMain(args: string[]): number;
}

type Factory = (options: Record<string, unknown>) => Promise<FreeSurferModule>;

const atlas = (hemi: Hemisphere) => `${hemi}.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif`;

/**
 * The chain's command lines, with mris_register's `-nsurfaces 2 -tol 2`, which halve its time.
 * `-nsurfaces 2` ends the registration after its sulcal-depth stage, so the stage on the smoothwm
 * curvature that `-curv` asks for does not run. `-tol 2` ends each stage at a tolerance of 2, where
 * recon-all keeps the default 0.5. `seconds`: each step's rough time in a browser, for the progress bar.
 */
export const STEPS: readonly {
  tool: string;
  seconds: number;
  /** A step of the sulcal depth drawn, on files of its own. */
  depth?: true;
  command(h: Hemisphere): string;
}[] = [
  // The inflation and the registration expect the edges of FreeSurfer's own surfaces, about 0.9 mm.
  // TopoFit's mesh is finer (0.68 mm). A target of 0.9 mm gives a mean edge of 1.05 mm, the setting
  // at which both test scans reach the fine atlases (docs: Registration to fsaverage).
  {
    tool: 'mris_remesh',
    seconds: 9,
    command: (h) => `--edge-len 0.9 -i ${h}.fitted -o ${h}.white`,
  },
  {
    tool: 'mris_smooth',
    seconds: 1,
    command: (h) => `-n 3 -nw -seed 1234 ${h}.white ${h}.smoothwm`,
  },
  { tool: 'mris_inflate', seconds: 6, command: (h) => `${h}.smoothwm ${h}.inflated` },
  { tool: 'mris_curvature', seconds: 1, command: (h) => `-w -seed 1234 ${h}.white` },
  {
    tool: 'mris_curvature',
    seconds: 16,
    command: (h) => `-seed 1234 -thresh .999 -n -a 5 -w -distances 10 10 ${h}.inflated`,
  },
  {
    tool: 'mris_place_surface',
    seconds: 1,
    command: (h) => `--curv-map ${h}.white 2 10 ${h}.curv`,
  },
  {
    tool: 'mris_sphere',
    seconds: 80,
    command: (h) => `-threads 1 -seed 1234 ${h}.inflated ${h}.sphere`,
  },
  {
    tool: 'mris_register',
    seconds: 185,
    command: (h) =>
      `-curv -threads 1 -nsurfaces 2 -tol 2 /work/${h}.sphere /work/${atlas(h)} /work/${h}.sphere.reg`,
  },
  // The sulcal depth drawn. Its scale follows the mesh that is inflated: against FreeSurfer's own
  // surfaces it is 7 to 9% too deep on the registration's mesh, and 1 to 2% too shallow at a target of 0.75 mm.
  {
    tool: 'mris_remesh',
    seconds: 12,
    depth: true,
    command: (h) => `--edge-len 0.75 -i ${h}.fitted -o ${h}.white`,
  },
  {
    tool: 'mris_smooth',
    seconds: 2,
    depth: true,
    command: (h) => `-n 3 -nw -seed 1234 ${h}.white ${h}.smoothwm`,
  },
  {
    tool: 'mris_inflate',
    seconds: 10,
    depth: true,
    command: (h) => `${h}.smoothwm ${h}.inflated`,
  },
];

/** mris_sphere's final distance error (%), from the lines it printed. */
export function finalDistanceError(log: readonly string[]): number {
  const found = log.join('\n').match(/^final distance error %([\d.]+)$/m);
  if (!found) throw new Error('mris_sphere gave no final distance error');
  return Number(found[1]);
}

const fileOf = (url: URL) => url.pathname.slice(url.pathname.lastIndexOf('/') + 1);

/** A file of the tools or of fsaverage; one that cannot be fetched is a `download` failure. */
export async function download(url: URL): Promise<Uint8Array> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (cause) {
    throw new RegistrationError({ cause: 'download', file: fileOf(url) }, { cause });
  }
}

type Tool = { factory: Factory; wasm: WebAssembly.Module };

const loadTool = (tool: string, tools: URL): Promise<Tool> => {
  const script = new URL(`${tool}.js`, tools);
  return Promise.all([
    (import(/* @vite-ignore */ script.href) as Promise<{ default: Factory }>).catch(
      (cause: unknown) => {
        throw new RegistrationError({ cause: 'download', file: fileOf(script) }, { cause });
      },
    ),
    download(new URL(`${tool}.wasm`, tools)).then((bytes) =>
      WebAssembly.compile(bytes as BufferSource),
    ),
  ]).then(([{ default: factory }, wasm]) => ({ factory, wasm }));
};

// Where each instance finds the reader's licence, as FreeSurfer looks for it.
const FREESURFER_HOME = '/freesurfer';

/** One run of a tool in /work on `files`, under `licence`: its exit status, its log and the files left. */
async function runTool(
  { factory, wasm }: Tool,
  tool: string,
  args: string[],
  files: ReadonlyMap<string, Uint8Array>,
  licence: string,
): Promise<{ status: number; log: string[]; files: Map<string, Uint8Array> }> {
  const log: string[] = [];
  // Emscripten's factory never settles when a supplied instantiateWasm fails, so the failure races it.
  let failed!: (error: unknown) => void;
  const failure = new Promise<never>((_, reject) => (failed = reject));
  const started = factory({
    thisProgram: tool,
    instantiateWasm(
      imports: WebAssembly.Imports,
      done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
    ) {
      WebAssembly.instantiate(wasm, imports).then((instance) => done(instance, wasm), failed);
      return {};
    },
    preRun: [
      ({ ENV, FS }: FreeSurferModule) => {
        ENV.FREESURFER_HOME = FREESURFER_HOME;
        FS.mkdirTree(FREESURFER_HOME);
        FS.writeFile(`${FREESURFER_HOME}/license.txt`, new TextEncoder().encode(licence));
        FS.mkdirTree('/work');
        for (const [name, data] of files) FS.writeFile(`/work/${name}`, data);
        FS.chdir('/work');
      },
    ],
    print: (line: string) => log.push(line),
    printErr: (line: string) => log.push(line),
  });
  const module = await Promise.race([started, failure]);
  const status = module.callMain(args);
  const left = new Map<string, Uint8Array>();
  for (const name of module.FS.readdir('/work')) {
    if (name !== '.' && name !== '..') left.set(name, module.FS.readFile(`/work/${name}`));
  }
  return { status, log, files: left };
}

// An octahedron: the smallest closed surface a tool reads.
const CHECK_SURFACE = writeSurface(
  Float32Array.of(1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1),
  Uint32Array.of(0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5),
);

/**
 * Whether FreeSurfer's licence check accepts `licence`, the text of a license.txt: mris_curvature
 * reads a surface under it, and every surface read begins with the check. A file with fewer than
 * the four values the registration form has issued since FreeSurfer 6 is refused unread.
 */
export async function licenceAccepted(licence: string, tools: URL): Promise<boolean> {
  if (licence.trim().split(/\s+/).length < 4) return false;
  const tool = 'mris_curvature';
  const { status, log } = await runTool(
    await loadTool(tool, tools),
    tool,
    ['-w', 'lh.check'],
    new Map([['lh.check', CHECK_SURFACE]]),
    licence,
  );
  if (status === 0) return true;
  if (log.some((line) => line.includes('FreeSurfer license'))) return false;
  throw new Error(`${tool} exited with ${status}: ${log.slice(-4).join(' | ')}`);
}

// Emscripten aborts so when memory cannot grow; a RangeError is a buffer or a memory not allocated.
const OUT_OF_MEMORY = /\bOOM\b|enlarge memory|out of memory|could not allocate/i;

const outOfMemory = (error: unknown) =>
  error instanceof RangeError ||
  (error instanceof WebAssembly.RuntimeError && OUT_OF_MEMORY.test(error.message));

/**
 * Why a tool exited without success on `side`: FreeSurfer refused the licence, it could not
 * allocate memory, or another status.
 */
function exitFailure(
  tool: string,
  side: 'left' | 'right',
  { status, log }: { status: number; log: readonly string[] },
): RegistrationFailure {
  if (log.some((line) => line.includes('FreeSurfer license'))) return { cause: 'licence' };
  if (log.some((line) => OUT_OF_MEMORY.test(line))) return { cause: 'memory', tool, side };
  return { cause: 'exit', tool, status, side };
}

/**
 * The remeshed `?h.white` and its `?h.sphere.reg` from the fitted white surface (a surface file),
 * with the tools and atlases at `tools` under the reader's `licence`, and mris_sphere's final
 * distance error (%); then the finer `?h.white` of the sulcal depth and its `?h.sulc`. `onStep`
 * hears each step's index as it ends.
 */
export async function runChain(
  hemi: Hemisphere,
  fitted: Uint8Array,
  tools: URL,
  licence: string,
  onStep: (step: number) => void,
): Promise<{
  white: Uint8Array;
  sphereReg: Uint8Array;
  distanceError: number;
  depth: { white: Uint8Array; sulc: Uint8Array };
}> {
  const side = hemi === 'lh' ? 'left' : 'right';
  const registration = new Map([
    [`${hemi}.fitted`, fitted],
    [atlas(hemi), await download(new URL(atlas(hemi), tools))],
  ]);
  const depth = new Map([[`${hemi}.fitted`, fitted]]);
  const loaded = new Map<string, Promise<Tool>>();
  let distanceError: number | undefined;
  for (const [step, { tool, command, depth: ofDepth }] of STEPS.entries()) {
    const files = ofDepth ? depth : registration;
    if (!loaded.has(tool)) loaded.set(tool, loadTool(tool, tools));
    const loadedTool = await loaded.get(tool)!;
    const run = await runTool(loadedTool, tool, command(hemi).split(' '), files, licence).catch(
      (error: unknown) => {
        if (!outOfMemory(error)) throw error;
        throw new RegistrationError({ cause: 'memory', tool, side }, { cause: error });
      },
    );
    if (run.status !== 0) {
      throw new RegistrationError(exitFailure(tool, side, run), {
        cause: new Error(`${tool} exited with ${run.status}: ${run.log.slice(-4).join(' | ')}`),
      });
    }
    if (tool === 'mris_sphere') distanceError = finalDistanceError(run.log);
    for (const [name, data] of run.files) files.set(name, data);
    onStep(step);
  }
  return {
    white: registration.get(`${hemi}.white`)!,
    sphereReg: registration.get(`${hemi}.sphere.reg`)!,
    distanceError: distanceError!,
    depth: { white: depth.get(`${hemi}.white`)!, sulc: depth.get(`${hemi}.sulc`)! },
  };
}
