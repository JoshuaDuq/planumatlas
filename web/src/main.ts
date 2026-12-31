import './styles/index.css'; // First: its @layer statement must lead the bundled CSS, ahead of every component's styles.
import { mount, unmount } from 'svelte';
import App from './app/App.svelte';
import { createApp } from './app/application.svelte.ts';
import { shellOptions, startApp } from './app/boot.ts';
import { showDescription } from './app/description.ts';
import { missingWebgl } from './app/webgl-check.ts';
import { offerReloadAfterDeploy } from './boot/new-deploy.ts';
import { localAnatomy } from './lib/core/assets/local-anatomy.ts';
import { attachAnnouncer } from './lib/ui/announcer.svelte.ts';

// The live region is in index.html, so it exists before anything can be said.
attachAnnouncer(document.getElementById('announcer')!);

const missing = missingWebgl();

/**
 * Opens the anatomy the address names. A reload, except while the page holds the reader's scan,
 * which a reload would lose: the app is then disposed and started again in place.
 */
function reopen() {
  if (!localAnatomy()) return location.reload();
  app.dispose();
  void unmount(shell);
  open();
}

function open() {
  app = createApp(reopen);
  shell = mount(App, { target: document.getElementById('app')!, ...shellOptions(app) });
  void startApp(app, undefined, missing);
}

let app: ReturnType<typeof createApp>;
let shell: ReturnType<typeof mount>;
const description = document.getElementById('static-description')!;
if (missing && document.documentElement.dataset.embed === undefined) {
  showDescription(description, missing);
} else {
  // A rendered page has no hidden copy of the description.
  description.remove();
  open();
  // Bound once, to whichever app is open.
  offerReloadAfterDeploy({
    get session() {
      return app.session;
    },
    get language() {
      return app.language;
    },
  });
}
