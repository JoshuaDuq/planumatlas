import { vi } from 'vitest';
import type { OcclusionJob, OcclusionReply, OcclusionSurface } from './occlusion.ts';

/**
 * Stands in for `Worker` with one that answers each occlusion job on this thread; returns its record,
 * which counts the workers terminated.
 */
export function stubOcclusionWorkers(answer: (job: OcclusionJob) => OcclusionReply) {
  const record = { jobs: [] as OcclusionJob[], terminated: 0 };
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: ((event: { data: OcclusionReply }) => void) | null = null;
      onerror: ((event: { message: string }) => void) | null = null;
      ended = false;
      postMessage(job: OcclusionJob) {
        record.jobs.push(job);
        queueMicrotask(() => {
          this.onmessage?.({ data: { started: true } });
          this.onmessage?.({ data: answer(job) });
        });
      }
      terminate() {
        // A worker ends once, however often it is told to.
        if (!this.ended) record.terminated += 1;
        this.ended = true;
      }
    },
  );
  return record;
}

/**
 * A 40 mm floor with a vertex at its middle, facing up, under a ceiling `gap` metres above that
 * covers every ray of 10 mm from the middle. The ceiling faces up too unless `ceilingDown`.
 */
export function roofedFloor(gap: number, ceilingDown = false): OcclusionSurface {
  const positions = Float32Array.from(
    [
      [0, 0, 0],
      [0.02, -0.02, 0],
      [0.02, 0.02, 0],
      [-0.02, 0.02, 0],
      [-0.02, -0.02, 0],
      [-0.03, -0.03, gap],
      [0.03, -0.03, gap],
      [0, 0.05, gap],
    ].flat(),
  );
  const ceiling = ceilingDown ? [5, 7, 6] : [5, 6, 7];
  return { positions, index: Uint32Array.from([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, ...ceiling]) };
}

/** A closed octahedron of 10 mm, outward wound. */
export function octahedron(): OcclusionSurface {
  const r = 0.01;
  return {
    positions: Float32Array.from([r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r]),
    index: Uint32Array.from(
      [
        [0, 2, 4],
        [2, 1, 4],
        [1, 3, 4],
        [3, 0, 4],
        [2, 0, 5],
        [1, 2, 5],
        [3, 1, 5],
        [0, 3, 5],
      ].flat(),
    ),
  };
}
