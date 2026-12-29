/** A structure asked for on a donor section, until its region's sheet has been left. */
export interface SectionRequest {
  /** The region whose Donor tissue shows the section. */
  region: string;
  level: string;
  structure: string;
}

let current = $state.raw<SectionRequest | null>(null);
/** The same, for `done`: an effect's teardown reads the state as it was before the change. */
let latest: SectionRequest | null = null;

export const sectionRequest = {
  for: (region: string | undefined) => (current && current.region === region ? current : null),
  ask(request: SectionRequest) {
    current = latest = request;
  },
  done(request: SectionRequest) {
    if (latest === request) current = latest = null;
  },
};
