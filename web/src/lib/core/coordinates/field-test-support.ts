import { vi } from 'vitest';
import type { FieldReply } from './field-worker.ts';

let handler: ((event: { data: ArrayBuffer }) => void) | undefined;

/** Every `Worker` runs `field-worker.ts`'s own `onmessage` in this thread, one job after another. */
export async function installFieldWorker() {
  // Kept from the first import: a module reset would part the code under test from its test's modules.
  if (!handler) {
    await import('./field-worker.ts');
    handler = (globalThis as unknown as { onmessage: typeof handler }).onmessage;
  }
  const workers = { started: 0, stopped: 0 };
  let reply!: (data: FieldReply) => void;
  let idle: Promise<void> = Promise.resolve();
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: ((event: { data: FieldReply }) => void) | null = null;
      onerror = null;
      constructor() {
        workers.started += 1;
      }
      postMessage(file: ArrayBuffer, transfer: Transferable[] = []) {
        const data = structuredClone(file, { transfer });
        idle = idle.then(
          () =>
            new Promise((done) => {
              reply = (answer) => {
                this.onmessage!({ data: answer });
                done();
              };
              handler!({ data });
            }),
        );
      }
      terminate() {
        workers.stopped += 1;
      }
    },
  );
  vi.stubGlobal('postMessage', (message: FieldReply, transfer: Transferable[]) =>
    reply(structuredClone(message, { transfer })),
  );
  return workers;
}
