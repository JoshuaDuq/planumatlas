import { judgeLostFile } from '../lib/core/assets/lost-file.svelte.ts';
import { onUnreachable } from '../lib/core/assets/published-assets.ts';
import { codeOf, failureNotice } from '../lib/core/i18n/errors.ts';
import { t } from '../lib/core/i18n/index.ts';
import type { Notice } from '../lib/types/index.ts';

/**
 * A file of this build that no longer loads means a newer deploy replaced the site under the open
 * page, or that the connection is lost. Vite raises `vite:preloadError` for a lazy chunk, the worker
 * sites for a worker script. The error still reaches its caller, coded by `judgeLostFile`. The notice
 * waits for the server's answer, and a lost connection the failed command has reported is not reported
 * again. Not prevented: Vite would then resolve the import to undefined.
 */
export function offerReloadAfterDeploy(
  app: {
    session: { notify(notice: Notice): void; readonly state: { notice: Notice | null } };
    language: { readonly current: string };
  },
  events: Pick<EventTarget, 'addEventListener'> = globalThis,
): void {
  const connection = () => t(app.language.current, 'errors').download;
  const sayConnection = () =>
    app.session.notify({ kind: 'error', key: 'start', text: connection(), action: 'reload' });
  onUnreachable(sayConnection);
  events.addEventListener('vite:preloadError', (event) => {
    const error = (event as VitePreloadErrorEvent).payload;
    void judgeLostFile(error).then(() => {
      if (codeOf(error) === 'asset-updated') {
        app.session.notify(failureNotice(error, app.language.current, 'start'));
        return;
      }
      // A task later, after the failed command's own notice, whose Retry is the better way on.
      setTimeout(() => {
        if (!app.session.state.notice?.text.includes(connection())) sayConnection();
      });
    });
  });
}
