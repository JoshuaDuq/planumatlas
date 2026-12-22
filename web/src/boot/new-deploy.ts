import { onUnreachable, serverAnswers } from '../lib/core/assets/published-assets.ts';
import { failureNotice } from '../lib/core/i18n/errors.ts';
import { t } from '../lib/core/i18n/index.ts';
import type { Notice } from '../lib/types/index.ts';

/**
 * A file of this build that no longer loads means a newer deploy replaced the site under the open
 * page, or that the connection is lost. Vite raises `vite:preloadError` for a lazy chunk, the worker
 * sites for a worker script. The error still reaches its caller, now coded so the panel words it: as
 * a failed download where the browser is offline, else `asset-updated`. The notice says the update
 * only once the server has answered. Not prevented: Vite would then resolve the import to undefined.
 */
export function offerReloadAfterDeploy(
  app: { session: { notify(notice: Notice): void }; language: { readonly current: string } },
  events: Pick<EventTarget, 'addEventListener'> = globalThis,
): void {
  const sayConnection = () =>
    app.session.notify({
      kind: 'error',
      key: 'start',
      text: t(app.language.current, 'errors').download,
      action: 'reload',
    });
  onUnreachable(sayConnection);
  events.addEventListener('vite:preloadError', (event) => {
    const error = (event as VitePreloadErrorEvent).payload;
    if (navigator.onLine === false) {
      Object.assign(error, { code: 'asset-fetch' });
      sayConnection();
      return;
    }
    Object.assign(error, { code: 'asset-updated' });
    void serverAnswers().then((answers) => {
      if (answers) app.session.notify(failureNotice(error, app.language.current, 'start'));
      else sayConnection();
    });
  });
}
