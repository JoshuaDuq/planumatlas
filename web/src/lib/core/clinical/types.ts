import type { Language } from '../../types/index.ts';

export type Translated = Readonly<Record<Language, string>>;

export interface ClinicalGroup {
  id: string;
  name: Translated;
}

export interface ClinicalDeficit {
  id: string;
  name: Translated;
  group: string;
  domain: Translated;
  summary: Translated;
  aliases: Readonly<Record<Language, readonly string[]>>;
}

export interface ClinicalCorrection {
  doi: string;
  summary: Translated;
}

export interface ClinicalReference {
  id: string;
  year: number;
  doi: string;
  pmid: string;
  method: 'lesion-mapping' | 'meta-analysis' | 'case-report' | 'case-series';
  scope: 'abstract' | 'full-text';
  /**
   * Patients in a group study's analysis behind the findings, its lesion comparison group included,
   * or the cases of a series that they describe.
   */
  patients?: number;
}

/** What only an opened publication shows of a reference. */
export interface ReferenceProse {
  title: string;
  authors: string;
  journal: string;
  population: Translated;
  corrections?: readonly ClinicalCorrection[];
}

export interface ClinicalMapping {
  region: string;
  source_name: string;
}

export interface ClinicalEvidence {
  reference: string;
  role: 'supporting' | 'qualifying';
  /** The study's patients behind this finding, where its findings rest on different samples. */
  patients?: number;
}

export interface ClinicalAssociation {
  id: string;
  deficit: string;
  title: Translated;
  network: Translated;
  /** The finding's main site, when no region draws it and others are coloured. */
  undrawn?: Translated;
  /** `either`: each patient's injury is on one side, left in some and right in others. */
  laterality: 'left' | 'right' | 'bilateral' | 'either';
  /** With `bilateral` only: every supporting patient had both sides injured, or one injured and the other underperfused. */
  both_sides_injured?: true;
  evidence: readonly ClinicalEvidence[];
  mappings: readonly ClinicalMapping[];
}

/** What only an opened finding, or a simulated lesion's list of findings, shows of an association. */
export interface AssociationProse {
  finding: Translated;
  limitation: Translated;
  mapping_note: Translated;
}

/** The records the start reads: `data/neuropsychology.yaml` without its prose (prose.ts). */
export interface ClinicalData {
  revised: string;
  groups: readonly ClinicalGroup[];
  deficits: readonly ClinicalDeficit[];
  references: readonly ClinicalReference[];
  associations: readonly ClinicalAssociation[];
}

/** The prose, by record: downloaded once the brain is on screen. */
export interface ClinicalProse {
  associations: Readonly<Record<string, AssociationProse>>;
  references: Readonly<Record<string, ReferenceProse>>;
}

/** `data/neuropsychology.yaml`, as authored. */
export interface AuthoredClinicalData extends ClinicalData {
  references: readonly (ClinicalReference & ReferenceProse)[];
  associations: readonly (ClinicalAssociation & AssociationProse)[];
}
