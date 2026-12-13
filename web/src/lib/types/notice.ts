/**
 * What a notice offers beside its text (ui/chrome/notice.js:36): a reload, the failed command again,
 * the view before a reveal, the lesion a placed coordinate replaced, the region a stage click
 * replaced, or the registered atlases, cerebellar lobules or placed tracts of the reader's scan.
 */
export type NoticeAction =
  | 'reload'
  | 'reload-page'
  | 'retry'
  | 'restore'
  | 'restore-lesion'
  | 'undo-pick'
  | 'focus-region'
  | 'show-atlases'
  | 'show-lobules'
  | 'show-tracts';

/**
 * One standing message (state/session.js:139). An error stands until the reader dismisses or
 * retries it, or the same command succeeds; information until the next action.
 */
export interface Notice {
  kind: 'error' | 'info';
  text: string;
  action?: NoticeAction | null;
  /** The failed command, as it was asked: what `retry` runs. */
  retry?: () => void;
  /** The selected region the Focus region action belongs to. */
  focusRegion?: string;
  /** The outcome this notice belongs to, so the same command can retire it once resolved. */
  key?: string;
}

/**
 * The notice the session shows: every standing notice joined, errors first. `parts` are those
 * notices, each numbered once when it arrived, so the announcer says each once, however the
 * joined text changes around it.
 */
export interface ShownNotice extends Notice {
  parts: readonly { id: number; text: string }[];
}
