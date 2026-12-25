import type { PublishedRecord } from './published-files.ts';

/**
 * The published files of every anatomy but the index default, every tract dataset, every
 * anatomy's atlas borders and overlaps, and the Julich-Brain probabilities. The build (build/published-files.ts)
 * writes them here rather than into the entry's map, and `loadOtherAnatomyFiles` adds them before
 * such a brain is opened, a tract file is read, a border or an overlap is drawn or a probability is read. Empty
 * without the build.
 */
const ELSEWHERE: Record<string, PublishedRecord> = {};

export default ELSEWHERE;
