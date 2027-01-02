---
search_title: MNI152 template brain in 3D
---

# MNI template

The MNI152NLin2009cAsym template of the Montreal Neurological Institute (MNI), an average of the magnetic resonance imaging (MRI) scans of 152 young adults, is the second brain shown in Planum (Fig. 1). Coordinates and maps in this space can be shown on it without registration. We scaled the template by 0.90, to the mean brain size of the adults in the MGH Connectome Diffusion Microstructure Dataset (CDMD), then reconstructed and segmented it as we did CDMD `sub_013`. We corrected one cortical label and the position of the subthalamic nucleus. All group maps registered to the template met the criteria set for CDMD except the visual field map and the stroke cases, which are not published on it. Averaging smooths the folds and blurs small structures, so the anatomy is that of no individual.

```{figure} figures/mni-template-1-light.webp
:alt: Two rows of three panels on black. Top row, the individual brain: a brain coloured by Destrieux regions with deep, narrow folds, seen from the left; a coronal cut seen from the front with every structure capped in colour; the same plane on its T1-weighted MRI, with sharp grey and white matter. Bottom row, the MNI template in the same three views: a brain of about the same size with broader, smoother folds and a cerebellum divided into smooth coloured lobules; a coronal cut with the same structures capped; its MRI plane, smooth and blurred, with a faint band of skull and no neck.
:name: fig-mni-template-1

**An individual brain and the MNI template.** **a**–**c**, CDMD `sub_013`. **d**–**f**, The template at 0.9 of its size. **a**, **d**, Left view, coloured by Destrieux region ([CDMD](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left), [template](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&view=left)). **b**, **e**, Coronal cut through the centre of the left thalamus, seen from the front ([y = −12 mm on CDMD](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=-12&view=anterior), in FreeSurfer surface coordinates; [y = −18.6 mm MNI on the template](https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=-1&view=anterior)). Structures have their teaching-set or Destrieux colours, and each cerebellum is drawn as 25 CerebNet lobules. **c**, **f**, The same plane in **Linked MRI**, in the radiological convention, on each brain's T1-weighted image (intensity window 6.9–188 for CDMD and 0–256 for the template). Panels **a**, **b**, **d** and **e** share one scale. Their scale bars are valid at the depth of the camera's target.
```

## Data

The template is the 1 mm T1-weighted volume of TemplateFlow (`tpl-MNI152NLin2009cAsym_res-01_T1w`; [Fonov et al.](../reference/references.md#group-data-and-templates); MNI template licence). Its tracts are 23 bundles of the HCP1065 population-averaged atlas (Yeh, 2022; CC BY-SA 4.0). The cortical atlases, segmentation tools and group maps are those used for CDMD, and their sources and licences are given on the page of each. The results are published in `public/models/mni152/` and `public/diffusion/mni152-hcp1065/`.

## Method

### Size

The template's brain has a volume of 1,548 cm³, against a mean of 1,133 cm³ over the 26 CDMD adults. We multiplied its voxel size by 0.90, the cube root of the ratio of these volumes (0.901) to two decimal places, and left the voxel values unchanged. `scripts/reconstruct_subject.py` makes this image from the TemplateFlow file. On the template, lengths, areas and volumes are therefore given at the reduced size, which is 0.9, 0.81 and 0.73 of the original. Exported tables with lengths, areas or volumes state this in a `drawn_scale` column (0.9 on the template, 1 on a person's brain) or in a `size_note`.

### Reconstruction and segmentation

We processed the scaled template with the procedures used for CDMD, with FreeSurfer 8.2's Linux build in place of the macOS build. The Destrieux and Desikan-Killiany atlases come from its `recon-all` run. HCP-MMP1.0, Julich-Brain 3.1 and Schaefer-400 were projected from `fsaverage` ([cortical atlases](cortical-atlases.md)). The deep structures are those of FreeSurfer's automatic subcortical segmentation (aseg; 32 structures), NextBrain (258 solids) and the teaching set (110 structures, of which 25 are CerebNet's cerebellar lobules), with the changes listed in [internal anatomy](internal-anatomy.md#changes-to-the-source-segmentations).

Four layers are published for CDMD only. The template's image ends 1.8 mm below aseg's brainstem and contains no spinal cord to segment. Cortical thickness is omitted because that of an averaged image describes no individual. The visual field map and the stroke cases failed registration criteria (Table 1).

### Right superior frontal sulcus

FreeSurfer labelled an exposed gyral crown near the template's right frontal pole as superior frontal sulcus. The crown covers 590 mm² of pial surface, 35% of the label, and has a mean average convexity (FreeSurfer's `sulc`) of −4.1 mm. Destrieux et al. (2010; [references](../reference/references.md#cortical-and-subcortical-atlases)) divide sulcus from gyrus on the lateral surface at a convexity of 0.

We relabelled the largest connected patch of this sulcus with a convexity below 0 (386 vertices) as middle frontal gyrus, and regenerated the volume labels with the command that `recon-all` uses. The change concerns 1,390 voxels of 1 mm³. The right middle frontal gyrus increased from 4,637 to 5,228 mm² and the right superior frontal sulcus decreased from 1,708 to 1,118 mm². All other vertices and voxels keep FreeSurfer's label.

Three observations support the middle frontal gyrus. The sulcus itself runs along the medial side of the crown, between it and the superior frontal gyrus. The Desikan-Killiany atlas of the same reconstruction places 85% of the crown in the rostral middle frontal gyrus. CDMD has a crown at the corresponding registered position, and FreeSurfer labels 78% of it middle frontal gyrus.

### Subthalamic nucleus

NextBrain misplaced the subthalamic nucleus by about 2.4 mm, and we replaced its labels with those of a second run. The segmentation uses the T1-weighted template, on which this nucleus has little contrast. On the T2-weighted template distributed with FreeSurfer 8.2 (`mni_icbm152_t2_tal_nlin_asym_09c`) the nucleus is dark, and we used that image to test its position. We moved the segmented nucleus, together with a shell 1–3 mm outside it, by up to 3 mm in steps of 0.5 mm. The displacement that gave the highest contrast between the two was taken as the error.

The error was 2.5 mm (left) and 2.3 mm (right) with NextBrain's default registration, and 1.1 and 0.9 mm with a stiffer one (`--smooth_grad_sigma 3 --smooth_warp_sigma 1`; defaults, 1 and 0.25). For the CIT168 atlas ([Pauli et al., 2018](../reference/references.md#cortical-and-subcortical-atlases)), used as a control, it was 0.7 mm on both sides.

Wherever either run has one of the nucleus's three labels, the published label and its posterior probabilities are therefore those of the stiffer run. This changed 149 mm³ on the left and 169 mm³ on the right. The centre of the nucleus moved by 1.1 and 1.0 mm at the reduced size, mostly laterally. In the label map, the medial part increased from 18 and 17 mm³ to 34 mm³ on both sides, and the lateroventral part from 47 and 42 mm³ to 57 and 58 mm³. The laterodorsal part decreased from 54 and 61 mm³ to 45 mm³ on both sides. On the right this is a loss of 27%, above the limit of 25% that we had set before the test. We adopted the change nevertheless, because the whole nucleus lay closer to its position on the T2-weighted image on both sides.

The same test gave no clear result for the red nucleus and the substantia nigra, because CIT168 itself was more than 1 mm off. Both keep the labels of the first run. We did not apply the test to CDMD.

(its-own-coordinate-space)=
### Coordinate space

A point $\mathbf{p}$ in MNI152NLin2009cAsym millimetres is placed on the scaled template, in surface RAS (right, anterior, superior) coordinates, at

$$\mathbf{p}' = 0.9\,\mathbf{p} + (-0.45,\ +15.75,\ -16.65)\ \text{mm}.$$

The same transform, inverted, reads a user's map in this space and gives every position shown on the template, including cut planes, centroids and **Linked MRI** coordinates. Positions are therefore in the template's original millimetres, whereas lengths, areas, volumes and the scale bar are at the reduced size.

SPM12's space differs from the template's, and we registered its tissue probability maps to the template as we did to CDMD ([published coordinates](published-coordinates.md)). At the cortex, a coordinate read in SPM12's space lies a median of 2.53 mm (95th percentile, 4.54 mm; in the template's original millimetres) from the same numbers read in the template's space. An MNI coordinate or map whose template is not stated is read as MNI152NLin2009cAsym.

### Registered group maps

Choi's striatal networks, Nettekoven's functional cerebellar regions, Liu et al.'s arterial territories, the mean brain of the stroke cohort and SPM12's tissue maps were registered to the template by the steps used for CDMD ([striatal networks](striatal-networks.md), [cerebellar functions](cerebellar-functions.md), [arterial territories](arterial-territories.md), [stroke cases](stroke-cases.md)). We applied the acceptance criteria set for CDMD without change (Table 1).

### Arousal nuclei

We placed the ten [arousal nuclei](arousal-nuclei.md) by both methods tested on CDMD. Registration of the Harvard atlas with SynthMorph (Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)) failed again. The centroids of the ventral tegmental area and the dorsal raphe lay 4.90 and 3.67 mm from NextBrain's (limit, 3 mm), and 87.9% of the periaqueductal grey lay inside the brainstem and ventral diencephalon. The minimum for this nucleus is 90% on both brains, an [exception](arousal-nuclei.md#changes-made-after-the-results-were-seen) made after the results on CDMD were known. FreeSurfer's SegmentAAN met the criteria, and its nuclei are published. It ran with the macOS build, because no Linux build of FreeSurfer 8.2 contains its program.

### Tracts

The template has no diffusion scan. Its HCP1065 bundles are in ICBM 2009a coordinates, which we took as shared with ICBM 2009c, and were placed by the 0.9 scale alone. We kept one streamline in four. Of the published streamline length, 93.4% lies in the template's white matter ({ref}`tracts <tracts-template>`).

## Display

**Subject** switches between CDMD and the template. A [simulated lesion](lesion-report.md) is removed on a switch, because its position is given in the coordinates of one brain. Four of the 43 circuits are missing on the template because they have a landmark in the spinal cord: corticospinal descent, the spinothalamic pathway, ventral spinocerebellar input and rubrospinal descent. The tracts have no fractional anisotropy map and no tract profile.

As on CDMD, structures under 100 mm³ take no values from registered maps. The sheets of these structures do not list the labels near them, because the [registration accuracy](registration-landing.md) at this scale was not measured on the template.

## Validation

**Table 1 | Acceptance criteria for maps registered to the template.** Dice is the Dice overlap coefficient.

| Map | Measurement | Criterion | Template | CDMD |
| :--- | :--- | ---: | ---: | ---: |
| Striatal networks | Striatum, mean Dice (n = 6 structures) | ≥ 0.80 | 0.841 | 0.876 |
| | Smallest share of a striatal structure covered | ≥ 75% | 88.8% | 82.8% |
| Cerebellar functions | Lobules, mean Dice (n = 25) | ≥ 0.60 | 0.766 | 0.651 |
| | Cerebellar cortex covered | ≥ 95% | 95.09% | 98.5% |
| Arterial territories | Ventricles, Dice, left and right | ≥ 0.60 | 0.679, 0.705 | 0.682, 0.735 |
| | Cerebellar cortex in cerebellar territories | ≥ 95% | 98.3% | 97.3% |
| | Cerebral tissue without a territory | ≤ 2% | 1.1% | 1.2% |
| SPM12 space | Subcortical structures, lowest Dice | ≥ 0.70 | 0.752 | 0.804 |
| | Subcortical structures, median Dice | ≥ 0.80 | 0.856 | 0.868 |
| | Cortex, Dice | ≥ 0.65 | 0.752 | 0.717 |
| Arousal nuclei (SegmentAAN) | Largest centroid distance to NextBrain (n = 3 nuclei) | ≤ 3 mm | 1.49 mm | 1.23 mm |
| | Periaqueductal grey inside the brainstem and ventral diencephalon | ≥ 90% | 90.9% | 90.7% |
| Visual field map, not published | Right V1 of Wang et al. against that of Benson et al., Dice | ≥ 0.70 | 0.687 | 0.720 |
| Stroke cases, not published | Left pallidum, Dice | ≥ 0.70 | 0.645 | 0.739 |

Agreement between the template's own segmentations is reported beside that of CDMD in [internal anatomy](internal-anatomy.md#validation). To examine the cerebellar lobules, we compared CerebNet's with the lobules of the spatially unbiased infratentorial template (SUIT; Diedrichsen et al., 2009) registered to the template. Their mean Dice was 0.766 over 25 lobules, from 0.590 (left lobule X) to 0.845 (right crus II); on CDMD it was 0.651, from 0.485 to 0.812. SUIT is itself a group average. This agreement shows that the borders lie where a group atlas places them and does not show that they follow fissures.

## Limitations

The template is an average, and its shape and proportions belong to no person. The 0.9 scale matches brain volume only.

FreeSurfer, NextBrain and CerebNet were designed for the scan of one person. On the blurred template, the atlas prior places more of NextBrain's boundaries, and the labels were not compared with a manual reference. Two errors were corrected, but others may remain. Smaller parts of other sulcal labels still lie on gyral crowns, as they do on CDMD. Of the deep nuclei, only three were tested against the T2-weighted image. The averaged scan does not show the fissures of the cerebellar hemispheres, and CerebNet's lobule borders there rest on the main white-matter branches and on the shapes that it learned from individual brains.

At the midline, aseg's corpus callosum wrongly includes part of the fornix, which the T1-weighted image shows separately below it. In the central and mid-anterior segments, 311 of 861 and 304 of 808 voxels lie below a gap in the label (CDMD, 55 of 493 and 0 of 443). As a result, 56.2% of NextBrain's fornix label and 42.2% of the medial septal structure lie inside aseg's corpus callosum. Inside all aseg structures the shares are 58.2% and 57.4% (CDMD, 16.5% and 15.8%). We exempted these two structures from our 50% limit and draw the callosum as aseg labels it. The fornix is drawn from SuperSynth's segmentation, which encloses 2.7 times the volume of NextBrain's label and extends up to 16.2 mm from it. Part of its course therefore rests on SuperSynth alone.

Fourteen of the 258 NextBrain solids are broken, with under 80% of their surface area in the largest piece. Ten are the anterior olfactory nucleus, mammillary peduncle, stria medullaris, supraoptic nucleus and inferior thalamic peduncle of both sides. The others are, on the left, the lateral part of the medial mammillary nucleus and the central part of the medial division of the mediodorsal nucleus, and on the right, the perireticular and centromedian nuclei.

Only MNI152NLin2009cAsym and SPM12's space are supported. A map in another space, such as FSL's MNI152NLin6Asym, is misplaced if it is opened as an unstated MNI map; on CDMD the two readings differ by a median of 1.56 mm at the cortex. The functional cerebellar atlas leaves about 5% of the template's cerebellar cortex without a region. Accuracy figures on other pages apply to CDMD unless they name the template.

## Code availability

Code
: [`scripts/reconstruct_subject.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/reconstruct_subject.py), [`scripts/correct_destrieux.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/correct_destrieux.py) (right superior frontal sulcus), [`scripts/segment_nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_nextbrain.py) (subthalamic nucleus), [`brain_model/layers/coordinate_spaces.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/coordinate_spaces.py), [`scripts/prepare_diffusion_mni152.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_diffusion_mni152.py)

Configuration
: `anatomies.mni152` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml); [`data/diffusion-mni152.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/diffusion-mni152.yaml); the `recon-all` commands and checksums in `data/mni152/reconstruction.json`; registration records in `data/mni152/*-registration.json`

Tests
: `tests/test_correct_destrieux.py`, `tests/test_coordinate_spaces.py`, `tests/test_prepare_diffusion_mni152.py`

```bash
# FreeSurfer 8.2, Linux build with 8 threads; SegmentAAN needs the macOS build
uv run python scripts/reconstruct_subject.py --anatomy mni152
uv run python scripts/prepare_subject.py --anatomy mni152
uv run python scripts/correct_destrieux.py --anatomy mni152
uv run python scripts/segment_nextbrain.py --anatomy mni152
uv run python scripts/fit_whole_shapes.py --anatomy mni152 --record
uv run python scripts/segment_cerebellum.py --anatomy mni152 --record
uv run python scripts/register_striatal_networks.py --anatomy mni152 --record
uv run python scripts/register_cerebellar_functions.py --anatomy mni152 --record
uv run python scripts/register_arterial_territories.py --anatomy mni152 --record
uv run python scripts/register_coordinate_spaces.py --anatomy mni152 --record
uv run python scripts/register_arousal_nuclei.py synthmorph --anatomy mni152
uv run python scripts/register_arousal_nuclei.py segment-aan --anatomy mni152
uv run python scripts/register_arousal_nuclei.py publish --anatomy mni152 --record
uv run python -m brain_model.build --anatomy mni152
uv run python scripts/prepare_diffusion_mni152.py
uv run python scripts/prepare_diffusion_space.py --anatomy mni152
uv run python scripts/prepare_diffusion_outline.py --anatomy mni152
uv run python -m brain_model.validate --anatomy mni152
```
