// FreeSurfer 8.2's sphere registration of one hemisphere's white surface, in WebAssembly, with
// recon-all's commands: smoothed and inflated, its curvatures measured, mapped to a sphere, then
// registered to the folding atlas. Each tool gets a fresh instance (FreeSurfer keeps global state);
// files pass between them in memory.
import type { Hemisphere } from '../topofit/preprocess.ts';

interface FreeSurferModule {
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
 * The chain's command lines, with mris_register's `-nsurfaces 2 -tol 2`, which halves its time.
 * `seconds`: each step's rough time in a browser, for the progress bar.
 */
export const STEPS: readonly { tool: string; seconds: number; command(h: Hemisphere): string }[] = [
  {
    tool: 'mris_smooth',
    seconds: 1,
    command: (h) => `-n 3 -nw -seed 1234 ${h}.white ${h}.smoothwm`,
  },
  { tool: 'mris_inflate', seconds: 4, command: (h) => `${h}.smoothwm ${h}.inflated` },
  { tool: 'mris_curvature', seconds: 1, command: (h) => `-w -seed 1234 ${h}.white` },
  {
    tool: 'mris_curvature',
    seconds: 11,
    command: (h) => `-seed 1234 -thresh .999 -n -a 5 -w -distances 10 10 ${h}.inflated`,
  },
  {
    tool: 'mris_place_surface',
    seconds: 1,
    command: (h) => `--curv-map ${h}.white 2 10 ${h}.curv`,
  },
  {
    tool: 'mris_sphere',
    seconds: 43,
    command: (h) => `-threads 1 -seed 1234 ${h}.inflated ${h}.sphere`,
  },
  {
    tool: 'mris_register',
    seconds: 60,
    command: (h) =>
      `-curv -threads 1 -nsurfaces 2 -tol 2 /work/${h}.sphere /work/${atlas(h)} /work/${h}.sphere.reg`,
  },
];

/** mris_sphere's final distance error (%), from the lines it printed. */
export function finalDistanceError(log: readonly string[]): number {
  const found = log.join('\n').match(/^final distance error %([\d.]+)$/m);
  if (!found) throw new Error('mris_sphere gave no final distance error');
  return Number(found[1]);
}

async function download(url: URL): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * `?h.sphere.reg` from `?h.white` (a surface file), with the tools and atlases at `tools`, and
 * mris_sphere's final distance error (%). `onStep` hears each step's index as it ends.
 */
export async function runChain(
  hemi: Hemisphere,
  white: Uint8Array,
  tools: URL,
  onStep: (step: number) => void,
): Promise<{ sphereReg: Uint8Array; distanceError: number }> {
  const files = new Map([
    [`${hemi}.white`, white],
    [atlas(hemi), await download(new URL(atlas(hemi), tools))],
  ]);
  const loaded = new Map<string, Promise<{ factory: Factory; wasm: WebAssembly.Module }>>();
  let distanceError: number | undefined;
  const load = (tool: string) =>
    Promise.all([
      import(/* @vite-ignore */ new URL(`${tool}.js`, tools).href) as Promise<{ default: Factory }>,
      download(new URL(`${tool}.wasm`, tools)).then((bytes) =>
        WebAssembly.compile(bytes as BufferSource),
      ),
    ]).then(([{ default: factory }, wasm]) => ({ factory, wasm }));
  for (const [step, { tool, command }] of STEPS.entries()) {
    if (!loaded.has(tool)) loaded.set(tool, load(tool));
    const { factory, wasm } = await loaded.get(tool)!;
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
        ({ FS }: FreeSurferModule) => {
          FS.mkdirTree('/work');
          for (const [name, data] of files) FS.writeFile(`/work/${name}`, data);
          FS.chdir('/work');
        },
      ],
      print: (line: string) => log.push(line),
      printErr: (line: string) => log.push(line),
    });
    const module = await Promise.race([started, failure]);
    const status = module.callMain(command(hemi).split(' '));
    if (status !== 0)
      throw new Error(`${tool} exited with ${status}: ${log.slice(-4).join(' | ')}`);
    if (tool === 'mris_sphere') distanceError = finalDistanceError(log);
    for (const name of module.FS.readdir('/work')) {
      if (name !== '.' && name !== '..') files.set(name, module.FS.readFile(`/work/${name}`));
    }
    onStep(step);
  }
  return { sphereReg: files.get(`${hemi}.sphere.reg`)!, distanceError: distanceError! };
}
