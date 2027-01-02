import { expect, test } from 'vitest';
import { entity, holdsPValues, otherSpace, templateSpace } from './file-name.ts';

test('a BIDS entity is read as an entity, never from part of another word', () => {
  const name = 'sub-01_task-rest_space-MNI152NLin2009cAsym_res-2_stat-z_statmap.nii.gz';
  expect(entity(name, 'space')).toBe('MNI152NLin2009cAsym');
  expect(entity(name, 'stat')).toBe('z');
  expect(entity('space-T1w.nii', 'space')).toBe('T1w');
  // BIDS labels hold letters, digits and plus signs.
  expect(entity('space-MNIInfant+1_T1w.nii.gz', 'space')).toBe('MNIInfant+1');
  for (const other of [
    'zstat1.nii.gz',
    'myspace-T1w_bold.nii.gz',
    'desc-space_T1w.nii.gz',
    'space-_bold.nii.gz',
    'space-MNI-lin_bold.nii.gz',
    'zstat1.space-T1w.nii.gz',
  ]) {
    expect(entity(other, 'space'), other).toBeNull();
  }
});

test('a name gives another space only where it is not the one the file is read in', () => {
  const mni = { id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym' };
  const spm = { id: 'spm12', label: 'SPM12 (TPM)' };
  const named = (space: string) => `sub-01_space-${space}_stat-z.nii.gz`;
  expect(otherSpace('zstat1.nii.gz', mni)).toBeNull();
  expect(otherSpace(named('MNI152NLin2009cAsym'), mni)).toBeNull();
  expect(otherSpace(named('MNI152NLin2009cAsym'), spm)).toBe('MNI152NLin2009cAsym');
  expect(otherSpace(named('MNI152NLin6Asym'), mni)).toBe('MNI152NLin6Asym');
  // BIDS's name for the space of SPM12's templates.
  expect(otherSpace(named('IXI549Space'), spm)).toBeNull();
  expect(otherSpace(named('IXI549Space'), mni)).toBe('IXI549Space');
});

test('a group template in a file’s name is told from a person’s own space', () => {
  const named = (space: string) => templateSpace(`sub-01_space-${space}_stat-z.nii.gz`);
  for (const template of [
    'MNI152NLin2009cAsym',
    'MNI305',
    'ICBM152Lin',
    'IXI549Space',
    'NIHPD',
    'OASIS30Atropos',
    'UNCInfant1V22',
    'Talairach',
    'fsaverage',
  ])
    expect(named(template), template).toBe(template);
  for (const own of ['T1w', 'individual', 'orig', 'scanner', 'fsnative'])
    expect(named(own), own).toBeNull();
  expect(templateSpace('zstat1.nii.gz')).toBeNull();
});

test('p values are told by the NIfTI-1 intent code or the stat entity; log p and 1 − p are not p values', () => {
  expect(holdsPValues(22, 'map.nii.gz')).toBe(true);
  expect(holdsPValues(0, 'sub-01_stat-p_statmap.nii.gz')).toBe(true);
  // NIFTI_INTENT_NONE, _ZSCORE, _LOGPVAL and _LOG10PVAL.
  for (const intent of [0, 5, 23, 24]) expect(holdsPValues(intent, 'map.nii.gz')).toBe(false);
  // The names of FSL randomise, and of a GingerALE map fslmaths turned into 1 − p under code 22.
  for (const name of [
    'randomise_tfce_corrp_tstat1.nii.gz',
    'randomise_vox_corrp_tstat1.nii.gz',
    'attention_1minusP.nii.gz',
  ]) {
    expect(holdsPValues(0, name), name).toBe(false);
    expect(holdsPValues(22, name), name).toBe(false);
  }
  for (const name of ['sub-01_stat-z_statmap.nii.gz', 'stat-pearson.nii', 'step-p_map.nii']) {
    expect(holdsPValues(0, name), name).toBe(false);
  }
});
