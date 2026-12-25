// What the stage key and the sheet both say of a case; the rest of the section's wording is in `strokeCasesPanel`.
import type { WabType } from '../../catalog/stroke-cases.ts';

export const en = {
  heading: 'Stroke cases',
  title: (type: string, aq: string) => `${type} · WAB-AQ ${aq}`,
  caseId: (id: string) => `ARC ${id}`,
  only: (title: string) => `${title} only`,
  both: 'Both',
  types: {
    Global: 'Global aphasia',
    Broca: 'Broca’s aphasia',
    TranscorticalMotor: 'Transcortical motor aphasia',
    Wernicke: 'Wernicke’s aphasia',
    Conduction: 'Conduction aphasia',
    Anomic: 'Anomic aphasia',
    None: 'No aphasia',
  } satisfies Record<WabType, string>,
  unrecorded: 'Type not recorded',
};

export const fr: typeof en = {
  heading: 'Cas d’AVC',
  title: (type: string, aq: string) => `${type} · QA-WAB ${aq}`,
  caseId: (id: string) => `ARC ${id}`,
  only: (title: string) => `${title}, uniquement`,
  both: 'Les deux',
  types: {
    Global: 'Aphasie globale',
    Broca: 'Aphasie de Broca',
    TranscorticalMotor: 'Aphasie transcorticale motrice',
    Wernicke: 'Aphasie de Wernicke',
    Conduction: 'Aphasie de conduction',
    Anomic: 'Aphasie anomique',
    None: 'Sans aphasie',
  },
  unrecorded: 'Type non noté',
};
