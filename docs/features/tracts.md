---
search_title: White matter tracts of the human brain in 3D
---

# Tracts

The **Tracts** tab shows white-matter bundles reconstructed from the diffusion magnetic resonance imaging (MRI) of a single subject, inside that subject's own cortical surface. We tracked 35 bundles in `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) (Fig. 1). RecoBundles recognised 17 of them in a whole-brain tractogram, and TractSeg segmented the other 18. The MNI152NLin2009cAsym template has no diffusion scan, so on the template we display 23 bundles of the HCP1065 population-averaged atlas instead (Fig. 2), with 93.4% of their length in the template's white matter. The number of streamlines is not a count of axons, and their length does not measure the strength of a connection.

```{figure} figures/tracts-1-light.webp
:alt: Four panels of coloured streamlines inside a translucent grey brain on black. a, side view with a green arched bundle over the hemisphere and a blue column descending into the brainstem. b, front view of the same two bundles, the blue column on the image's left and a fan of red and green streamlines on the right. c, top view with red streamlines crossing the midline and fanning blue and green into both hemispheres. d, side view of three stacked green arched bundles over the hemisphere.
:name: fig-tracts-1

**Bundles reconstructed from the subject's diffusion MRI, inside the subject's cortex.** **a**, **b**, The left arcuate fasciculus (RecoBundles; 3,639 streamlines, mean length 114.5 mm, range 58.5–179.3 mm) and the right corticospinal tract (963 streamlines, mean 131.3 mm), [from the left](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16) (**a**) and [from the front](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=anterior&opacity=0.16) (**b**). **c**, [TractSeg's callosal segments 1–7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=superior&opacity=0.16&tracts=callosum-1,callosum-2,callosum-3,callosum-4,callosum-5,callosum-6,callosum-7) (2,000 streamlines each), from above, anterior up. **d**, [TractSeg's left superior longitudinal fasciculus (SLF) I, II and III](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=slf1-left,slf2-left,slf3-left), from the left. Colour gives local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior). All panels show CDMD `sub_013` with the cortex at 16% opacity and share one scale. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.** Citations are given in the [references](../reference/references.md#reference-datasets-and-tools).

| Input | Content | Licence |
| :--- | :--- | :--- |
| CDMD `sub_013` (Tian et al., 2022; [figshare 5315474](https://doi.org/10.6084/m9.figshare.c.5315474.v1)) | T1-weighted image (T1), 1 mm, defaced. Diffusion-weighted images, 2 mm isotropic: 850 volumes, 16 non-zero shells at b = 50–17,800 s/mm², diffusion times Δ = 19 ms (b ≤ 6,000 s/mm²) and 49 ms. The dataset's brain mask, FreeSurfer segmentation and diffusion-to-T1 registration | CC0 1.0 |
| FreeSurfer 8.2 reconstruction of the same T1 | Brain volume for trimming, cortical labels and surfaces | |
| DIPY 1.12.1 (Garyfallidis et al., 2014) with RecoBundles ([Garyfallidis et al., 2018](https://doi.org/10.1016/j.neuroimage.2017.07.015)) | Fibre orientation model, tracking and bundle recognition | |
| HCP842 atlas of 80 bundles (Yeh et al., 2018; figshare 7375883) | Recognition model for RecoBundles, in ICBM 2009a space. We publish none of its streamlines | None stated |
| TractSeg 2.10 ([Wasserthal et al., 2018](https://doi.org/10.1016/j.neuroimage.2018.07.070)) | Bundle segmentation and tracking, with pretrained weights | Apache-2.0; weights CC BY 4.0 |
| MRtrix3 3.0.8 (Tournier et al., 2019) | Fibre orientations for TractSeg | MPL-2.0 |
| HCP1065 tract atlas (Yeh, 2022) | Population-averaged streamlines in ICBM 2009a space, described by their author as an update of the HCP842 atlas and distributed with the average template of 1,065 Human Connectome Project (HCP) young adults | CC BY-SA 4.0 |

We publish the bundles as gzip-compressed TrackVis (TRK) files: 99,738 streamlines for CDMD (`public/diffusion/cdmd-sub-013/`, with the T1 and a fractional anisotropy (FA) map, `fa.nii.gz`) and 63,366 for the template (`public/diffusion/mni152-hcp1065/`). The `provenance.json` of each directory records the counts, lengths, trimming and checksums of every bundle.

## Method

### Alignment of diffusion and anatomy

Streamlines and MRI share the scanner frame of the T1. The dataset includes a bbregister matrix from the diffusion scan to the T1. To find how to read it, we sampled the dataset's FreeSurfer subcortical segmentation (aseg) at every diffusion voxel and compared the labels with the dataset's own segmentation in diffusion space. Read in FSL's convention with the T1 as reference, the matrix gave 99.997% agreement, and we used it in this form. With `orig.mgz` as reference the agreement was 3.1%, and with no transform 76.1%.

The surfaces are in FreeSurfer's surface RAS (right, anterior, superior) coordinates. The transform from the scanner frame, $M = \text{vox2ras-tkr}(\text{orig}) \cdot A_\text{orig}^{-1}$, is on CDMD a translation of (−2.54, −2.62, +14.07) mm. It involves no registration or resampling.

### Whole-brain tractography

We used the magnitude diffusion volumes of the release, which its authors corrected for gradient nonlinearity, susceptibility and eddy-current distortion and head motion ([Tian et al., 2022](https://doi.org/10.1038/s41597-021-01092-6)). We applied no further preprocessing and tracked in five steps with DIPY.

1. We selected the b = 0 volumes and those with Δ = 19 ms (434 volumes, b = 0–6,000 s/mm²), so that all shells share one diffusion time and one response.
2. White-matter, grey-matter and cerebrospinal fluid (CSF) partial volumes were computed on the diffusion grid from the dataset's aseg, sampled at 4³ points per voxel. The ventral diencephalon, which contains the cerebral peduncle, counted as white matter. Deep nuclei counted as grey matter, where streamlines may end.
3. The voxels for the tissue response functions were selected on the shells with b < 1,200 s/mm² in a region of interest of radius 10 voxels, and the responses were estimated from all 434 volumes. FA thresholds were 0.7 for white matter, 0.3 for grey matter and 0.15 for CSF, and mean diffusivity thresholds were 0.001 mm²/s for grey matter and 0.0032 mm²/s for CSF. Restricting each tissue to voxels in which its partial volume was at least 0.5 left 416 white-matter, 670 grey-matter and 18 CSF voxels.
4. Multi-shell multi-tissue constrained spherical deconvolution was fitted in the brain mask (168,573 voxels) at spherical-harmonic order 8.
5. Particle-filtering tractography was seeded with 8 points per voxel in the 49,851 voxels with a white-matter fraction of at least 0.5 (398,808 seeds). Tracking was probabilistic (maximum angle 20°, probability threshold 0.1) with the continuous map stopping criterion, a step of 0.2 mm, lengths of 2–500 mm, back-tracking of 2 mm, front-tracking of 1 mm, 15 particles, at most 20 trials and random seed 1. It gave 363,819 streamlines.

### Bundle recognition

We registered the HCP842 atlas to the tractogram by progressive affine streamline-based registration (seed 1984) and recognised 17 bundles with RecoBundles (model clustering threshold 0.1, minimum average direct-flip distances, local registration on). They are the corpus callosum and, on each side, the arcuate fasciculus, corticospinal tract, cingulum, uncinate fasciculus, inferior fronto-occipital fasciculus (IFOF), inferior longitudinal fasciculus (ILF), middle longitudinal fasciculus (MdLF) and SLF. The corpus callosum is the union of the atlas bundles CC, CCMid, CC_ForcepsMajor and CC_ForcepsMinor. Every recognition started from the same random state (seed 2001).

We chose the reduction and pruning thresholds by repeating the recognition with five random seeds. Association bundles use 20 and 10 mm. At this setting their left/right ratios were closer to those of the whole tractogram than at 15 and 7 mm with refinement (median gap 0.12 against 0.49), and their counts varied less across seeds (coefficient of variation 5.6% against 8.9%). The corticospinal tract uses 15 and 7 mm followed by refinement at 15 and 6 mm, because 20 and 10 mm lowered the share of its streamlines that join pericentral cortex to the brainstem from 0.59 and 0.61 to 0.40 and 0.41. The corpus callosum uses the same setting as the corticospinal tract, which we did not test for it.

### TractSeg bundles

HCP842 has one SLF per side and divides the callosum differently from TractSeg. We therefore added TractSeg's SLF I–III on each side and callosal segments 1–7, followed by the middle cerebellar peduncle, the inferior cerebellar peduncles and the anterior thalamic radiations once these had met the [acceptance criteria](#acceptance-criteria-for-added-bundles).

1. We selected the b = 0 volumes and the Δ = 19 ms shells at b = 800, 1,500, 2,400 and 3,450 s/mm² (242 volumes), the closest to TractSeg's training range (b = 1,000–3,000 s/mm²).
2. Response functions and fibre orientation distributions were computed in the brain mask with MRtrix3 (`dwi2response dhollander`, `dwi2fod msmt_csd`).
3. The FA of a tensor fitted at b = 0, 800 and 1,500 s/mm² was registered rigidly to TractSeg's MNI FA template. This replaces the FSL `flirt` step of TractSeg's own preprocessing. The orientation distributions were transformed with reorientation, and their peaks extracted with `sh2peaks`.
4. From the peaks, TractSeg segmented each bundle and its end regions and estimated tract orientation maps. Probabilistic tracking on these maps drew 2,000 streamlines per bundle (NumPy seed 13).
5. Streamlines were mapped back to the T1 through the inverse transforms. FA was resampled trilinearly onto the T1 grid.

### Trimming and resampling

All CDMD bundles were trimmed, resampled and restricted to their hemisphere in this order.

1. The stopping criterion acts on 2 mm tissue maps, so RecoBundles streamlines can run past the pial surface. We removed the points of each streamline before its first and after its last point in the brain. The brain was defined as the voxels of `ribbon.mgz` together with every aseg label except volumetric cortex (3 and 42) and extracerebral CSF (24). Excursions between these two points were kept.
2. Each streamline was resampled by linear interpolation to equal steps as close to 0.5 mm as its length allows, with both ends kept.
3. RecoBundles does not test the midline. We removed from each left or right bundle the streamlines that run 10 mm or more in the white matter or cortex of the other cerebral hemisphere. This removed 268 of the right cingulum's 1,744 streamlines, 79 of the left cingulum's 2,167 and at most 10 from any other bundle (371 in all).

### Cortical endpoints

For each CDMD bundle we counted the streamline ends near each Destrieux region of the subject ([Destrieux et al., 2010](https://doi.org/10.1016/j.neuroimage.2010.06.010)). The first and last points of every streamline were rounded to the nearest voxel centre of `aparc.a2009s+aseg.mgz`. An end counts for a region if a voxel centre of that region lies within 3 mm of the rounded point, so one end can count for several regions. Shares under 5% are not reported. We also counted the streamlines that two bundles have in common, point for point. The results are in `tract-ends.json`.

(tracts-template)=
### Averaged tracts on the MNI template

The template's 23 bundles are those of the HCP1065 atlas that correspond to CDMD's, with the SLF in three parts and the corpus callosum whole. The atlas divides the cingulum into five parts, which we joined on each side. Its cerebellar peduncles did not meet the acceptance criteria and are not shown.

ICBM 2009a, the space of the atlas, and ICBM 2009c, that of the template, are releases of the same ICBM 152 nonlinear 2009 average. We treated their coordinates as identical and placed the streamlines by the template's scale of 0.9 alone, without registration. We changed the atlas in three ways.

1. The atlas's TRK files write a voxel's centre at its index, whereas the TrackVis format places it half a voxel further. We corrected each point by (−0.5, −0.5, +0.5) mm in RAS. For the four bundles we compared with the atlas's own volumes, the Dice coefficient of the occupied voxels rose from 0.75 to 0.96. With the correction, the atlas's quantitative anisotropy template met the white matter of our template within 0.25 mm on every axis.
2. We kept every fourth streamline of each atlas file, which reduced 253,421 streamlines to 63,366 and preserves each bundle's share of the total.
3. Streamlines were trimmed to the template's brain and resampled to 0.5 mm as for CDMD. The trim shortened 9,487 streamlines and removed none.

The site sends the trimmed vertices, which lie on the atlas's 1/32 mm grid (`data/mni152/tracts/`), and the viewer performs the resampling. The site build checks that this gives the published TRK files byte for byte.

We required at least 90% of the published length to lie in the template's white matter: the cerebral white matter of `ribbon.mgz` with the cerebellar white matter, brainstem, ventral diencephalon and corpus callosum of aseg.

```{figure} figures/tracts-2-light.webp
:alt: Four panels of coloured streamlines inside a translucent grey template brain on black. a, side view with a green arched bundle over the left hemisphere and a blue column descending into the brainstem. b, front view with a thin blue column on the image's left and a fan of red and green streamlines on the right. c, top view with red streamlines crossing the midline and fanning blue and green into both hemispheres. d, side view of three stacked bundles over the hemisphere.
:name: fig-tracts-2

**Bundles of the HCP1065 population-averaged atlas on the MNI template, in the views of Fig. 1.** **a**, **b**, The left arcuate fasciculus (8,539 streamlines, mean length 120.2 mm, range 58.7–162.3 mm) and the right corticospinal tract (600 streamlines, mean 118.6 mm), [from the left](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16) (**a**) and [from the front](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=anterior&opacity=0.16) (**b**). **c**, [The whole corpus callosum](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=superior&opacity=0.16&tracts=cc-1) (8,050 streamlines), from above, anterior up. **d**, [Left SLF I, II and III](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=slf1-left,slf2-left,slf3-left) (629, 3,172 and 660 streamlines), from the left. Colours and cortical opacity as in Fig. 1. Counts are those after thinning. The template is drawn at 0.9 of its size, and lengths are measured at that size. All panels share one scale, and scale bars are valid at the depth of the camera's target.
```

## Display

Streamlines are drawn inside a see-through cortex and coloured by their local orientation. Point $i$ of a streamline takes the colour

$$\mathbf{c}_i = \frac{\lvert \mathbf{p}_{i+1} - \mathbf{p}_{i-1} \rvert}{\lVert \mathbf{p}_{i+1} - \mathbf{p}_{i-1} \rVert},$$

with left–right in red, anterior–posterior in green and superior–inferior in blue. The absolute values discard the direction of travel, which diffusion MRI does not measure. Lengths, on screen and in the exported table, are those of the drawn streamlines, and on the template therefore 0.9 of the template's own. The exported table names the brain, the tract catalogue, its source and its licence, and the file is named after the catalogue.

The profile of a bundle gives its streamline count and lengths and, on CDMD, the cortical regions near its ends and the streamlines it shares with other bundles. **Find tracts by cortical region** compares the bundles by the share of their ends near up to three regions. These shares use every streamline of a bundle, whatever minimum length is set for the drawing. On a cut and in [linked MRI](linked-mri.md), the streamlines within 2 mm of the plane are drawn. On an anatomy without tracts of its own, CDMD's are shown in an outline of CDMD's brain and are not placed on that anatomy.

## Validation

### CDMD bundles

**Table 2 | Streamlines in the RecoBundles bundles.** Each of the 18 TractSeg bundles contains 2,000 streamlines, the number we set.

| Bundle | Left | Right |
| :--- | ---: | ---: |
| Arcuate fasciculus | 3,639 | 2,191 |
| Corticospinal tract | 731 | 963 |
| Cingulum | 2,088 | 1,476 |
| Uncinate fasciculus | 901 | 891 |
| IFOF | 440 | 220 |
| ILF | 3,736 | 1,704 |
| MdLF | 3,178 | 2,212 |
| SLF | 4,285 | 3,478 |
| Corpus callosum (whole) | 31,605 | |

Before trimming, the median fraction of points in white matter across the 17 RecoBundles bundles was 0.933. The share of corticospinal streamlines joining pericentral cortex to the brainstem, with both ends within 3 mm, was 0.63 on the left and 0.52 on the right. The diffusion grid covered the whole cortex, of which 0.0003% lay outside the brain mask. No published file stores these values.

The rigid alignment used for TractSeg placed the high-FA voxels of its template (FA > 0.6) on a mean FA of 0.505 in the subject (at least 0.45 required), against 0.366 without a transform and 0.307 with the transform inverted. Mean FA was 0.62 in the corpus callosum, 0.41 in cerebral white matter and 0.16 in the lateral ventricles.

Trimming shortened 6% (left IFOF) to 53% (left uncinate fasciculus) of the streamlines of the RecoBundles bundles, by at most 31.6 mm (left cingulum). Among the TractSeg bundles it shortened at most 6%, except in the inferior cerebellar peduncles (92% left, 84% right; at most 34.6 mm), whose medullary ends ran into the CSF around the caudal medulla. Resampling changed the length of no streamline by more than 2.16 mm, or by more than 1.21%. In the one streamline in 25 that we checked, no point lay more than 0.236 mm from the resampled path.

The ends of the left corticospinal tract lie most often near the precentral gyrus (18% of 1,462 ends) and those of the left arcuate fasciculus near the middle temporal (27%) and middle frontal (19%) gyri (7,278 ends). The most frequent region is the temporal pole for the left uncinate fasciculus (34% of 1,802 ends) and the middle frontal gyrus for the left anterior thalamic radiation (18% of 4,000). No cortical region reaches 5% of the ends of a cerebellar peduncle.

RecoBundles recognises each bundle independently, so a streamline can belong to two. The left ILF and MdLF share 1,154 streamlines and the right 195. The left arcuate fasciculus and SLF share 677 and the right 364.

### Acceptance criteria for added bundles

We set criteria for five further bundles before tracking them on CDMD or reading them from HCP1065. Every bundle needed at least 50 streamlines and at least 90% of its length in white matter, as defined for the template above, together with the criteria of Table 3. We scored the bundles against each brain's own aseg, Desikan-Killiany and NextBrain labels, and accepted a bundle on a brain only if it met every criterion on every side.

**Table 3 | Criteria for the ends and course of each bundle.** Shares are minima. The midline is the midpoint of the two hemispheres' mean pial $x$.

| Bundle | Required |
| :--- | :--- |
| Middle cerebellar peduncle | 80% of streamlines end within 3 mm of each cerebellar hemisphere and pass within 2 mm of NextBrain's pons |
| Inferior cerebellar peduncle | Half join the medulla (aseg's brainstem below NextBrain's pons) to the cerebellar hemisphere of the same side; 80% stay on their side of the midline |
| Anterior thalamic radiation | Half join the anterior and mediodorsal thalamic nuclei (NextBrain) to frontal cortex (Desikan-Killiany), with ends within 3 mm; 80% stay on their side of the midline |
| Anterior commissure | 80% cross the midline, with 80% of crossings within 3 mm of NextBrain's anterior commissure; half end in both temporal lobes |
| Fornix | Half join the hippocampus (within 3 mm) to the mammillary body (within 5 mm); half of the length lies within 2 mm of NextBrain's fornix and fimbria |

The peduncles were accepted on CDMD and the anterior thalamic radiations on both brains (Table 4). TractSeg's tracking is stochastic, and the CDMD streamlines we publish come from another run than the one first tested. Table 4 gives the scores of the published files, each within 0.011 of the first run's. Every streamline of the middle peduncle passed within 2 mm of the pons. No published file stores these scores. For the template's radiations, `provenance.json` gives white-matter shares of 0.933 and 0.950, from the packaging script's own count.

**Table 4 | Scores of the accepted bundles.** Values are shares of streamlines, except for white matter (share of length). L, left; R, right.

| Bundle | Brain | Streamlines | White matter | Ends | Same side |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Criterion | | ≥ 50 | ≥ 0.90 | ≥ 0.80 (middle peduncle), ≥ 0.50 | ≥ 0.80 |
| Middle cerebellar peduncle | CDMD | 2,000 | 0.920 | 0.992 | |
| Inferior cerebellar peduncle, L / R | CDMD | 2,000 / 2,000 | 0.934 / 0.913 | 0.955 / 0.995 | 1.000 / 0.869 |
| Anterior thalamic radiation, L / R | CDMD | 2,000 / 2,000 | 0.980 / 0.993 | 0.813 / 0.684 | 1.000 / 1.000 |
| Anterior thalamic radiation, L / R | Template | 151 / 104 | 0.935 / 0.951 | 0.881 / 0.692 | 1.000 / 1.000 |

We rejected the anterior commissure and the fornix on both brains and the peduncles on the template. On CDMD, TractSeg's mask of the anterior commissure had no voxel across the midline ($x = -11.2$ to $+7.5$ mm in its own frame), and tracking within it gave no streamline. No fornix streamline joined the hippocampus to the mammillary body. On the template, 11% of the anterior commissure's streamlines reached both temporal lobes, and the fornix failed on white matter (0.86 left, 0.83 right) and on its ends (0.47 and 0.05). The middle peduncle had 0.73 of its length in white matter and 9% of its streamlines ending near both cerebellar hemispheres, and the inferior peduncles had 0.72 and 0.74 of their length in white matter.

### Template bundles

Of the published length, 93.4% lies in the template's white matter, from 77.4% (right MdLF) to 99.0% (right corticospinal tract) by bundle. The same measure for CDMD's bundles in CDMD's white matter was 0.95.

## Limitations

The CDMD tracts come from one diffusion scan of one individual at 2 mm. Tractography also produces bundles that do not exist. In an international challenge with known ground truth, most algorithms recovered 90% of the true bundles together with many more invalid ones ([Maier-Hein et al., 2017](https://doi.org/10.1038/s41467-017-01285-x)). Our acceptance criteria tested where the peduncles and radiations end and pass. They did not test whether the streamlines follow the anatomy between those points.

Counts depend on the method. RecoBundles bundles follow the definitions of HCP842, its registration and the thresholds. Their left and right counts differ (Table 2) although the whole tractogram is nearly symmetric (76,652 left and 71,484 right intrahemispheric streamlines). RecoBundles and TractSeg also define bundles differently: 19% of the points of the left whole SLF and 11% of the right's lie more than 5 mm from any streamline of SLF I–III. TractSeg's tracking is stochastic, and a new run would give other streamlines. Endpoint shares do not pair the two ends of a streamline, so two regions reported for one bundle are not evidence of a connection between them.

On CDMD, the corticospinal bundles represent mostly the leg area. Of the ends that lie on the [body map](body-map.md), 91.0% are on the foot, 8.5% on the hand and 0.6% on the tongue for the left bundle (n = 354), and 85.8%, 13.5% and 0.7% for the right (n = 430). The foot is nevertheless the smallest of the three parts (27% of their area on the left and 26% on the right). On the template the shares are 56%, 44% and 0% on the left and 21%, 76% and 4% on the right. Lateral corticospinal fibres cross callosal and association fibres in the centrum semiovale, where tractography loses many of them. [Chenot et al. (2019)](https://doi.org/10.1007/s00429-018-1798-7) mapped the full cortical fan in 410 adults with tracking and dissection rules made for it. A simulated [lesion](lesion-report.md) of the hand or face area therefore understates its contact with the tract. The streamlines end near the caudal medulla, above the decussation.

In the pons, about a fifth of the corticospinal streamlines (167 of 731 on the left, 212 of 963 on the right) run behind the others, by a median of 10 mm at the centre of the pons. Between the front of the pons and the fourth ventricle, the others lie at a median of 39% and 40% of the distance, within the 36–46% that [Hong et al. (2010)](https://doi.org/10.1016/j.neuroimage.2010.02.063) found in 25 volunteers, and the posterior streamlines at 84% and 82%. The posterior course is that of the aberrant pyramidal tract, which [Kwon et al. (2011)](https://doi.org/10.1186/1471-2202-12-108) found by tractography in 34 of 186 hemispheres, but tractography alone cannot distinguish this variant from a tracking error. We kept these streamlines, and every count of the bundle includes them.

Two other CDMD bundles cover only part of the tract they are named after. The cingulum is almost only its dorsal part: 91 of 2,088 streamlines on the left and 17 of 1,476 on the right end within 3 mm of parahippocampal or entorhinal cortex, against 340 of 3,486 and 411 of 2,972 on the template. The streamlines of the middle cerebellar peduncle join the two cerebellar hemispheres through the pons. Pontocerebellar fibres start in the pontine nuclei, and most cross to the opposite hemisphere, so no streamline shows their origin.

The template's bundles are an average over other people, placed without registration, and are no individual's pathways.

## Code availability

Code
: [`scripts/cdmd_pilot.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/cdmd_pilot.py) (tractography, recognition), [`scripts/tractseg_cdmd.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/tractseg_cdmd.py) (TractSeg, FA), [`scripts/prepare_diffusion_cdmd.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_diffusion_cdmd.py) and [`scripts/prepare_diffusion_mni152.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_diffusion_mni152.py) (published bundles), [`scripts/prepare_diffusion_space.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_diffusion_space.py) (scanner to surface), [`scripts/prepare_diffusion_outline.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_diffusion_outline.py) (brain outline), `brain_model/layers/tract_ends.py` (cortical endpoints), `web/src/lib/engine/diffusion/` and `web/src/features/tracts/` (display)

Configuration
: [`data/diffusion-cdmd.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/diffusion-cdmd.yaml), [`data/diffusion-mni152.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/diffusion-mni152.yaml), `config/tract-ends.yaml`; checksums of the CDMD source files ([`data/diffusion-cdmd-source.sha256`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/diffusion-cdmd-source.sha256)) and packages used for tracking and recognition ([`data/diffusion-cdmd-requirements.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/diffusion-cdmd-requirements.txt)); `provenance.json` of [CDMD](https://github.com/JoshuaDuq/planumatlas/blob/main/public/diffusion/cdmd-sub-013/provenance.json) and [the template](https://github.com/JoshuaDuq/planumatlas/blob/main/public/diffusion/mni152-hcp1065/provenance.json)

Tests
: `tests/test_cdmd_pilot.py`, [`tests/test_prepare_diffusion_cdmd.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_prepare_diffusion_cdmd.py), [`tests/test_prepare_diffusion_mni152.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_prepare_diffusion_mni152.py), `tests/test_transforms.py`, `tests/test_tract_ends.py`, `web/src/lib/engine/diffusion/*.test.ts`

The CDMD tracts are made in a work directory, `CDMD_PILOT_WORK`, whose `source/` folder holds the files of `sub_013` as the dataset distributes them:

- `sub_013/anat/`: the T1 and its brain mask;
- `sub_013/dwi/`: the diffusion volumes, b-values, gradient directions, diffusion times, brain mask and segmentation;
- `derivatives/coregistration/sub_013/`: the transforms between the diffusion scan and the T1;
- `derivatives/freesurfer/sub_013/`: the dataset's FreeSurfer segmentation.

Each stage first compares these files with their recorded checksums and stops if one differs. We ran tracking and recognition on a cluster with the recorded packages, and the other stages on a workstation with the versions in the command below. DIPY downloads the HCP842 atlas to `dipy_home/` and verifies it.

```bash
export CDMD_PILOT_WORK=/path/to/cdmd-pilot
# stages in order: frames, tissue, response, fit, track, bundles
uv run --with dipy==1.12.1 --with cvxpy==1.9.3 --with joblib==1.6.0 python scripts/cdmd_pilot.py frames
uv run python scripts/tractseg_cdmd.py $CDMD_PILOT_WORK
uv run python scripts/prepare_diffusion_cdmd.py $CDMD_PILOT_WORK
uv run python scripts/prepare_diffusion_mni152.py
uv run python scripts/prepare_diffusion_space.py --anatomy cdmd      # and mni152
uv run python scripts/prepare_diffusion_outline.py --anatomy cdmd    # and mni152
uv run python -m brain_model.layers.tract_ends
```
