import type { LinkState, Region } from '../types/index.ts';

/** A donor section, or a structure on it, asked for until its region's sheet has been left. */
export interface SectionRequest {
  /** The region whose Donor tissue shows the section. */
  region: string;
  level: string;
  structure: string | null;
}

let current = $state.raw<SectionRequest | null>(null);
/** The same, for `done`: an effect's teardown reads the state as it was before the change. */
let latest: SectionRequest | null = null;
let shown = $state.raw<SectionRequest | null>(null);

export const sectionRequest = {
  for: (region: string | undefined) => (current && current.region === region ? current : null),
  ask(request: SectionRequest) {
    current = latest = request;
  },
  done(request: SectionRequest) {
    if (latest === request) current = latest = null;
  },
  /** The brainstem section on screen, which the link carries. */
  get shown() {
    return shown;
  },
  show(section: SectionRequest | null) {
    shown = section;
  },
  published: async (region: Region, section: NonNullable<LinkState['brainstemSection']>) =>
    (await import('../core/catalog/brainstem-sections.ts')).publishesSection(region, section),
};
