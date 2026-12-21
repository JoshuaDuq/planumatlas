import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTFLoaderPlugin, GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { BufferAttribute } from 'three';
import { MESH_NORMALS, normalsFrom } from '../../core/assets/mesh-normals.ts';
import type { MeshNormalsView } from '../../core/assets/mesh-normals.ts';

/** Vertices whose normals are restored in one task: about 4 ms on an M5. */
const SLICE = 100_000;

/** The next task, so a frame can be drawn first. A message, unlike a timer, is not held back in a hidden tab. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** Gives each mesh back the normals the site serves as corrections to its own, one mesh after another. */
function meshNormalsPlugin(parser: GLTFParser): GLTFLoaderPlugin {
  let queue: Promise<unknown> = Promise.resolve();
  let restored = 0;
  return {
    name: MESH_NORMALS,
    loadBufferView(index) {
      const view: MeshNormalsView | undefined =
        parser.json.bufferViews[index].extensions?.[MESH_NORMALS];
      if (!view) return null;
      const normals = Promise.all([
        parser.getDependency('buffer', view.buffer) as Promise<ArrayBuffer>,
        parser.getDependency('accessor', view.position) as Promise<BufferAttribute>,
        parser.getDependency('accessor', view.indices) as Promise<BufferAttribute>,
        queue,
      ]).then(async ([buffer, position, indices]) => {
        restored += position.count;
        if (restored > SLICE) {
          restored = position.count;
          await nextTask();
        }
        return normalsFrom(
          new Int16Array(buffer, view.byteOffset, view.byteLength / 2),
          position.array as Float32Array,
          indices.array as Uint16Array | Uint32Array,
        ).buffer as ArrayBuffer;
      });
      // A failure is the load's to report; the queue only orders the meshes.
      queue = normals.catch(() => undefined);
      return normals;
    },
  };
}

/** Reads the model layers: those of `public/`, and as the site serves them (web/build/meshopt-glb.ts). */
export const createLayerLoader = (): GLTFLoader =>
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(meshNormalsPlugin);
