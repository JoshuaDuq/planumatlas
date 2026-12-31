import type { Paint, Vec3 } from '../types/index.ts';

/** What the stage and the keys read of a round in progress (`lib/controller/practice.svelte.ts`). */
export interface PracticeRound {
  /** The question's colours; null leaves the anatomy in its own. */
  readonly paint: Paint | null;
  /** The question waits for its answer, which no name on the stage may give. */
  readonly asking: boolean;
  /** A click on the brain. */
  pick(id: string, point: Vec3 | null): void;
  /** Gives the reader their scene back. */
  end(): Promise<void>;
  /** A link took the scene: there is none to give back. */
  drop(): void;
}

/** Practice as the page holds it: the panel is open, and the round its lazy chunk runs. */
export function createPracticeStore() {
  let open = $state(false);
  let round = $state.raw<PracticeRound | null>(null);
  return {
    get open() {
      return open;
    },
    get round() {
      return round;
    },
    show() {
      open = true;
    },
    begin(next: PracticeRound) {
      round = next;
    },
    async leave() {
      open = false;
      const ending = round;
      round = null;
      await ending?.end();
    },
    drop() {
      open = false;
      round?.drop();
      round = null;
    },
  };
}

export type PracticeStore = ReturnType<typeof createPracticeStore>;
