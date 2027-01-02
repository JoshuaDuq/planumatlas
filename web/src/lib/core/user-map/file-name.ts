import type { CoordinateSpace } from '../../types/index.ts';

/** NIFTI_INTENT_PVAL; under the codes for −log p, 23 and 24, the largest values are the strongest. */
const P_VALUES = 22;

/** The label of a BIDS entity in a file's name (`sub-01_space-T1w_stat-z_statmap.nii.gz`), or null. */
export function entity(name: string, key: string): string | null {
  const pair = name
    .split('.')[0]!
    .split('_')
    .find((part) => part.startsWith(`${key}-`));
  const label = pair?.slice(key.length + 1);
  return label && /^[0-9a-z+]+$/i.test(label) ? label : null;
}

/** The space a file's name gives, where it is another than the published one the file is read in; or null. */
export function otherSpace(
  name: string,
  { id, label }: Pick<CoordinateSpace, 'id' | 'label'>,
): string | null {
  const named = entity(name, 'space');
  // BIDS calls the space of SPM12's templates IXI549Space.
  return named === label || (named === 'IXI549Space' && id === 'spm12') ? null : named;
}

/** The group template a file's name gives as its space, by BIDS's labels; null for a person's own space. */
export function templateSpace(name: string): string | null {
  const named = entity(name, 'space');
  return named &&
    /^(MNI|ICBM|IXI549Space$|NIHPD|OASIS30|UNCInfant|Talairach$|fsaverage)/i.test(named)
    ? named
    : null;
}

/**
 * Whether a file holds p values, by its intent code or its name. FSL's 1 − p maps are not among them:
 * they carry no code from randomise, but fslmaths keeps that of the p map they were made from.
 */
export function holdsPValues(intent: number, name: string): boolean {
  if (/corrp|1[-_]?minus[-_]?p/i.test(name)) return false;
  return intent === P_VALUES || entity(name, 'stat') === 'p';
}
