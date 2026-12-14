import type { Plugin } from 'vite';

// Emscripten's pthread glue, as brainchop ships it, ends by asking Node whether the module is running
// as one of its threads. In a browser `isNode` is false and the statement does nothing, but its
// `await` is at the top of the module, and rolldown does not merge shared modules into the entry
// chunk once any module in the graph awaits there: the entry's own modules then split into some
// fifty chunks, each preloaded, which put the first visit about 12 kB over its ceiling (BUILD-15).
const NODE_THREAD_CHECK =
  'if(isNode)isPthread=(await(import("node:worker_threads"))).workerData==="em-pthread";';

/** brainchop's Emscripten glue: `brainchop-<model>.js` and `brainchop-<model>-gl.js`. */
const GLUE = /@brainchop[\\/]core[\\/]dist[\\/]brainchop-[\w-]+\.js$/;

/** The glue without its Node-only thread check, or null where it has none (the WebGL glue). */
export function withoutNodeThreadCheck(code: string): string | null {
  return code.includes(NODE_THREAD_CHECK) ? code.replace(NODE_THREAD_CHECK, '') : null;
}

/**
 * Removes the Node-only top-level await from brainchop's pthread glue in the page's bundle. The
 * build stops if no glue held it: a brainchop release that words it differently needs this file
 * read again. Workers are bundled apart and keep brainchop's glue as published.
 */
export function brainchopGlue(): Plugin {
  let removed = 0;
  return {
    name: 'brainchop-glue',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!GLUE.test(id.split('?')[0]!)) return null;
      const browser = withoutNodeThreadCheck(code);
      if (browser === null) return null;
      removed++;
      return { code: browser, map: null };
    },
    buildEnd() {
      if (!removed)
        this.error(
          'brainchop-glue: no brainchop glue held the Node-only thread check this build removes',
        );
    },
  };
}
