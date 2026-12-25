import { isFieldLayout, restoreField } from './field-layout.ts';

/** A published field's contents, given its file as the site serves it or as the pipeline wrote it. */
export type FieldReply = { field: ArrayBuffer } | { error: string };

/** The slice of a dedicated worker's global scope this module uses (the app's tsconfig is DOM). */
interface WorkerScope {
  onmessage: ((event: MessageEvent<ArrayBuffer>) => void) | null;
  postMessage(message: FieldReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = async ({ data }) => {
  try {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    const contents = await new Response(stream).arrayBuffer();
    const bytes = new Uint8Array(contents);
    const field = isFieldLayout(bytes) ? restoreField(bytes).buffer : contents;
    scope.postMessage({ field }, [field]);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }, []);
  }
};
