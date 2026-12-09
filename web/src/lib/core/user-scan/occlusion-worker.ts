import { castOpenness, type OcclusionJob, type OcclusionReply } from './occlusion.ts';

interface WorkerScope {
  onmessage: ((event: MessageEvent<OcclusionJob>) => void) | null;
  postMessage(message: OcclusionReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = ({ data: { surfaces, occlusion, first, stride } }) => {
  scope.postMessage({ started: true }, []);
  try {
    const openness = surfaces.map((surface) => castOpenness(surface, occlusion, first, stride));
    scope.postMessage(
      { openness },
      openness.map(({ buffer }) => buffer),
    );
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }, []);
  }
};
