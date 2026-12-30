import { ASSET_BASE } from '../../../build/site.ts';

/** The methods page, `docs/features/<page>.md`, that documents each tool and feature. */
export const METHODS_PAGES = {
  section: 'sections-and-cuts',
  lesion: 'lesion-report',
  coordinate: 'published-coordinates',
  territory: 'arterial-territories',
  cerebellar: 'cerebellar-functions',
  receptors: 'receptor-fingerprints',
  overlay: 'overlays',
  functions: 'functions',
  deficits: 'deficits',
  tracts: 'tracts',
  anatomy: 'cortical-atlases',
  circuits: 'circuits',
  visualField: 'visual-field-map',
  donor: 'donor-tissue',
  disorders: 'disorder-effects',
  display: 'dissection-and-display',
  scan: 'your-scan',
  scanLesion: 'lesions-in-a-scan',
} as const;

export type MethodsPage = keyof typeof METHODS_PAGES;

/** The methods site, which deploy.yml builds from docs/ into the published site's docs/. */
export function methodsHref(page?: MethodsPage): string {
  return page ? `${ASSET_BASE}docs/features/${METHODS_PAGES[page]}.html` : `${ASSET_BASE}docs/`;
}

/** docs/reference/privacy.md: what the viewer keeps in the browser and which servers it contacts. */
export const privacyHref = (): string => `${ASSET_BASE}docs/reference/privacy.html`;

/** The source repository, linked from the masthead and, on phones, the ⋯ panel. */
export const SOURCE_HREF = 'https://github.com/JoshuaDuq/planumatlas';

/** GitHub's REST record of the repository, read for the masthead's star count. */
export const REPOSITORY_API = 'https://api.github.com/repos/JoshuaDuq/planumatlas';

/** The repository of published maps the Overlay tool and links open images from. */
export const NEUROVAULT = 'https://neurovault.org';

/** NOTICE's copyright line and the licence text, shown at the foot of the ⋯ panel (AGPL §5(d)). */
export const COPYRIGHT = '© 2026 Joshua Duquette';
export const LICENCE_HREF = `${SOURCE_HREF}/blob/main/LICENSE`;

/** The maintainer's address, offered by the masthead's Contact and when a feedback send fails. */
export const CONTACT_ADDRESS = 'joshua.duquette.1@ulaval.ca';

/** The methods index's section on why Planum shows one brain; docs/index.md labels it. */
export const ONE_BRAIN_ANCHOR = 'why-one-brain';
export const oneBrainHref = (): string => `${methodsHref()}#${ONE_BRAIN_ANCHOR}`;
