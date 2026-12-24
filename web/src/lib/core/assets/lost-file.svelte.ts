import { serverAnswers, type AssetErrorCode } from './published-assets.ts';

const verdicts = new WeakMap<object, Promise<void>>();

/**
 * A lazy chunk or worker script that did not load is a failed download (`asset-fetch`), and an
 * update (`asset-updated`) once the server has answered without it. The code is reactive, so a panel
 * that shows the error corrects its words.
 */
export function judgeLostFile(error: object): Promise<void> {
  let code = $state<AssetErrorCode>('asset-fetch');
  Object.defineProperty(error, 'code', { configurable: true, enumerable: true, get: () => code });
  const verdict = serverAnswers().then((answers) => {
    if (answers) code = 'asset-updated';
  });
  verdicts.set(error, verdict);
  return verdict;
}

/** Runs `then` once the error's code is settled: at once, but for a lost file still being judged. */
export function onceJudged(error: unknown, then: () => void): void {
  const verdict = typeof error === 'object' && error !== null ? verdicts.get(error) : undefined;
  if (verdict) void verdict.then(then);
  else then();
}
