import type {
  AssociationProse,
  AuthoredClinicalData,
  ClinicalData,
  ClinicalProse,
  ReferenceProse,
} from './types.ts';
import { DOI, isText, localized, requireValue } from './validate.ts';

/** The authored records as the index the start reads and the prose downloaded after it. */
export function splitClinicalData(data: AuthoredClinicalData): {
  index: ClinicalData;
  prose: ClinicalProse;
} {
  const associations: Record<string, AssociationProse> = {};
  const references: Record<string, ReferenceProse> = {};
  const index = {
    ...data,
    associations: data.associations.map(({ finding, limitation, mapping_note, ...record }) => {
      associations[record.id] = { finding, limitation, mapping_note };
      return record;
    }),
    references: data.references.map(
      ({ title, authors, journal, population, corrections, ...record }) => {
        references[record.id] = {
          title,
          authors,
          journal,
          population,
          ...(corrections !== undefined && { corrections }),
        };
        return record;
      },
    ),
  };
  return { index, prose: { associations, references } };
}

function validateReferenceProse(id: string, prose: ReferenceProse) {
  for (const field of ['title', 'authors', 'journal'] as const) {
    requireValue(isText(prose[field]), `${id}: ${field} is required`);
  }
  localized(prose, id, 'population');
  // Published errata and corrections, each with what it changes.
  requireValue(
    prose.corrections === undefined || Array.isArray(prose.corrections),
    `${id}: corrections must be a list`,
  );
  for (const correction of prose.corrections ?? []) {
    requireValue(DOI.test(correction.doi), `${id}: invalid correction doi`);
    for (const lang of ['en', 'fr'] as const) {
      requireValue(
        isText(correction.summary?.[lang]),
        `${id}: correction summary.${lang} is required`,
      );
    }
  }
}

/** Checks that every record of the index has its prose, and that no prose is without its record. */
export function validateClinicalProse(prose: ClinicalProse, index: ClinicalData): void {
  for (const kind of ['associations', 'references'] as const) {
    const ids = new Set(index[kind].map(({ id }) => id));
    for (const id of ids) requireValue(Object.hasOwn(prose[kind], id), `${id}: no text`);
    const stray = Object.keys(prose[kind]).filter((id) => !ids.has(id));
    requireValue(!stray.length, `text of unknown ${kind}: ${stray}`);
  }
  for (const [id, association] of Object.entries(prose.associations)) {
    for (const field of ['finding', 'limitation', 'mapping_note']) {
      localized(association, id, field);
    }
  }
  for (const [id, reference] of Object.entries(prose.references)) {
    validateReferenceProse(id, reference);
  }
}
