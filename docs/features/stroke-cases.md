---
search_title: Stroke lesions and aphasia severity
---

# Stroke cases

We transformed the stroke lesions of 228 people from the Aphasia Recovery Cohort (ARC) onto one brain, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). For each region, the lesions that reach it can be compared with each person's Aphasia Quotient of the Western Aphasia Battery (WAB-AQ; Fig. 1). In the registration, 12 subcortical structures and both lateral ventricles had a median Dice overlap coefficient (Dice) of 0.868 and a minimum of 0.739. The cohort was recruited for aphasia studies, larger lesions go with lower scores, and 78 people were tested more than 90 days from their scan. The cases show how outcomes differ between people. They test no association between a region and aphasia, and none is a prognosis for a patient.

```{figure} figures/stroke-cases-1-light.webp
:alt: Two panels. a, the Stroke cases section for the left subcentral gyrus and sulci, with a scatter of lesion volume on a log axis against WAB-AQ, 93 dots, one of them blue and one pink. b, a brain seen from the left at low cortex opacity with one lesion in blue, the other in pink and their overlap in green, the subcentral region outlined in white, above a key of the three colours.
:name: fig-stroke-cases-1

**Two lesions of similar volume in one region, with opposite language outcomes.** **a**, Lesion volume in Montreal Neurological Institute (MNI) space (log axis) against WAB-AQ for the 93 people tested within 90 days of their scan whose lesion covers at least 5% of the left subcentral gyrus and sulci. Each dot is one person, and the dashed line marks 93.8, from which scores are within normal limits. Blue, M2295 (Broca's aphasia, WAB-AQ 15.5, 110.0 cm³, 80% of the region); pink, M2272 (no aphasia, WAB-AQ 93.9, 112.2 cm³, 26% of the region). **b**, [The two lesions](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&region=destrieux:left:4&cases=M2295,M2272) on CDMD `sub_013`, seen from the left inside a see-through cortex, with the region outlined. Blue, voxels of M2295 alone; pink, M2272 alone; green, both. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.**

| Input | Content | Source and licence |
| :--- | :--- | :--- |
| Scores | One Western Aphasia Battery–Revised (WAB-R) assessment per person, with its Aphasia Quotient, aphasia type and day after stroke | ARC ([Gibson et al., 2024](../reference/references.md#group-data-and-templates)), OpenNeuro ds004884 v1.0.2, commit `0885e59`; CC0 |
| Lesions | 228 binary maps, drawn by the cohort's authors on each person's T2-weighted image and normalised by them to SPM12's template on a 1 mm grid (unified segmentation with enantiomorphic healing) | [AphasiaRecoveryCohortDemo](https://github.com/neurolabusc/AphasiaRecoveryCohortDemo) commit `1d24ad4`; BSD-2-Clause |
| Mean brain | Mean of the 228 healed, brain-extracted T1-weighted images, on the same grid | As the lesions |
| Target | T1-weighted image and FreeSurfer segmentation (aseg) of CDMD `sub_013`, 1 mm | |

The cohort comprises 230 chronic stroke survivors, and we used the 228 with a normalised lesion map. The lesions are in the left hemisphere. The recorded types are Broca's (n = 85), anomic (61), conduction (26), global (14), Wernicke's (7) and transcortical motor aphasia (3) and no aphasia (31). The type of one person is not recorded.

## Method

### Registration and lesion transfer

We registered the cohort's mean brain to the subject with SynthMorph (joint affine and deformable registration, FreeSurfer 8.2; Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). The mean brain lies in the space of the lesions and keeps the enlarged (ex vacuo) left ventricle of the cohort, which SPM12's template lacks. The Dice of the left caudate was 0.85 with the mean brain and 0.66 through SPM12's template.

Each lesion was sampled through this transform at every voxel of the subject's 1 mm grid by linear interpolation, and voxels with a value of at least 0.5 were kept. We accepted the registration only if it met the limits of Table 2, which we fixed before the measurement.

### Regional shares

For each person and region, we computed the share of the region's voxels, in the subject's 1 mm label volumes, that the lesion covers. The regions are the parcels of the five cortical atlases and FreeSurfer's deep structures. A lesion reaches a region if it covers at least 5% of it, the threshold used by the authors of the lesion maps. Under this rule the 228 lesions reach 642 regions. Lesion volumes are those of the authors' normalised maps, in MNI space.

### Selection of cases

Cases can be limited to people tested within 90 days (default) or 365 days of the scan on which their lesion was drawn, before or after it, or shown for any interval. Two kinds of case are selected among those that reach the region within this window.

- **Similar size, different score** lists pairs whose volumes differ by a ratio of at most 1.25 and whose WAB-AQ differs by at least 25 points, the largest difference first. Each person appears in one pair only.
- **Much of it damaged, mild or no aphasia** lists up to three people with at least 40% of the region covered and a WAB-AQ of at least 76, the highest score first.

For each aphasia type, we also count the people whose lesion covers at least half of the region, out of all those of that type tested within the window.

The severity bands start at a WAB-AQ of 0 (very severe), 26 (severe), 51 (moderate), 76 (mild) and 93.8 (within normal limits). We attribute them to the WAB-R manual (Kertesz, 2007) but have not checked them against it.

## Display

The sheet of a region plots lesion volume against WAB-AQ for the people whose lesion reaches it, followed by the lists and counts above. One or two lesions can be drawn inside the see-through cortex, with their shared voxels in a third colour, and **Where they differ** lists the regions in which the shares of two lesions differ most. The lesion surfaces are smoothed for display (σ ≈ 0.98 voxel), and the shares and volumes are computed from the unsmoothed voxels.

The cases are shown on CDMD only, because the registration to the [MNI template](mni-template.md) did not meet the limit for the left pallidum.

## Validation

**Table 2 | Registration of the cohort's mean brain and placement of the lesions.** Structures of the mean brain were segmented with SynthSeg, transformed and compared with the subject's aseg.

| Measurement | Limit | Result |
| :--- | :--- | :--- |
| Share of lateralised voxels on the same side in both segmentations | ≥ 0.98 | 0.998 |
| Dice, subcortical structures and lateral ventricles (n = 14), minimum | ≥ 0.70 | 0.739 (left pallidum) |
| Dice, same structures, median | ≥ 0.80 | 0.868 |
| Dice, cerebral cortex | ≥ 0.65 | 0.721 |
| Distance after transforming forward and back, median | ≤ 0.5 mm | 0.045 mm |
| Same distance, 95th percentile | ≤ 1.0 mm | 0.181 mm |
| Share of a lesion inside the brain, median over 228 lesions | ≥ 0.90 | 0.973 (minimum, 0.850) |
| Share of a lesion's lateralised voxels in the right hemisphere, median | ≤ 0.02 | 0.0 (maximum, 0.019) |

Normalisation to SPM12's template enlarged the lesions, and registration to the subject reduced them. In 39 people drawn from the cohort, the normalised volume was a median of 1.30 times the volume on the person's own scan (interquartile range, 1.18–1.39; range, 0.94–1.68). The volume on the subject was a median of 0.66 times the normalised volume (n = 228). These ratios are not stored in a published file.

## Limitations

The cohort is a selected sample of adults with chronic left-hemisphere stroke. Lesions without aphasia are under-sampled, and only 31 of the 228 people had no aphasia when tested. The aphasia types are unequally represented: within 90 days, 48 people have Broca's aphasia and 5 have Wernicke's, so a proportion of the latter group is imprecise.

Lesion volume confounds every comparison. It correlates with WAB-AQ at Spearman ρ = −0.75 within the 90-day window, where the median volume is 209 cm³ in global, 157 cm³ in Broca's and 60 cm³ in anomic aphasia and 4.5 cm³ in people without aphasia. A large lesion covers half of many regions, and a severe type can therefore have a high count in a region that has no part in it. The counts are descriptive and, unlike lesion–symptom mapping, do not control for volume ([DeMarco & Turkeltaub, 2018](https://pubmed.ncbi.nlm.nih.gov/29972618/)).

Each person has one score, and it was not always obtained near the time of the scan. The interval exceeds 90 days for 78 people and 365 days for 56, with a maximum of 5,528 days, and 46 people were tested before their scan. WAB-AQ measures the overall severity of aphasia and is not a score of the function of one region.

Each lesion is shown on the brain of another person. It passed through two registrations, the authors' to SPM12's template and ours to the subject. Table 2 tests only the second, on the structures of a mean brain and not on the lesions themselves. The share of a region is therefore an estimate for the subject's anatomy, and it does not establish which part of that region was damaged in the person. Lesion volumes in MNI space should not be compared with volumes measured on a person's own scan.

## Code availability

Code
: [`scripts/register_stroke_cases.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_stroke_cases.py) (registration and lesion transfer), [`brain_model/layers/stroke_cases.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/stroke_cases.py) (regional shares), [`web/src/lib/core/catalog/stroke-cases.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/stroke-cases.ts) (selection of cases)

Configuration
: [`config/stroke-cases.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/stroke-cases.yaml) (sources and thresholds), `data/cdmd/stroke-registration.json` (registration record)

Tests
: [`tests/test_stroke_cases.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_stroke_cases.py), `web/src/lib/core/catalog/stroke-cases.test.ts`

```bash
# needs FreeSurfer 8.2
uv run python scripts/register_stroke_cases.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
