---
search_title: Deep brain structures and subcortical anatomy in 3D
---

# Internal anatomy

Planum shows the deep structures of one subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), at three levels of detail: a teaching set (110 structures), FreeSurfer's automatic subcortical segmentation (aseg; 32 structures) and the NextBrain histological atlas (512 labels and 245 solids; Fig. 1). We segmented the subject's 1 mm T1-weighted magnetic resonance imaging (MRI) scan and converted the labels to surfaces, which smoothing moved by at most 0.6 mm. Some structures that a segmentation misplaces or breaks into pieces are drawn differently (Table 2), and the others are listed under [Limitations](#limitations). NextBrain and aseg agreed at a Dice overlap coefficient (Dice) of 0.77–0.89 for five large structures per hemisphere. All boundaries are model estimates from a single scan, and their accuracy in this subject has not been validated.

```{figure} figures/internal-anatomy-1-light.webp
:alt: Three views of the same coronal cut through the deep anatomy, seen from the front with the cortex hidden. The first shows a few large teaching units, the second FreeSurfer's coarser structures, and the third NextBrain's many fine nuclei and layers with the teaching set's cerebellar lobules below them.
:name: fig-internal-anatomy-1

**Three levels of internal anatomy on one coronal cut of CDMD `sub_013`.** **a**, [Teaching set](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior), whose solids are unions of NextBrain, aseg and CerebNet labels. **b**, [FreeSurfer aseg](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=aseg&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior). **c**, [NextBrain](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior), whose cut face samples the labels in 0.8 mm blocks. All panels show a coronal cut at y = −2 mm in FreeSurfer surface coordinates (RAS: right, anterior, superior) with the cortex hidden, seen from the front (the subject's right on the left of the image) with one camera and one scale. Colours are the teaching colours in **a** and those of the source lookup tables in **b** and **c**. The cerebellar lobules, corpus callosum and ventricles in **c** come from the teaching set and keep its colours. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.** Checksums are in `data/sources.json` and in the scripts listed under [Code availability](#code-availability).

| Input | Source |
| :--- | :--- |
| T1-weighted scan, 1 mm | CDMD `sub_013` (figshare collection 5315474, file 30790102; CC0), defaced before release |
| aseg and gyral white matter | FreeSurfer 8.2 reconstruction of the scan |
| NextBrain labels, 0.4 mm | Simplified version of the [NextBrain](../reference/references.md#cortical-and-subcortical-atlases) atlas (Casamitjana et al., 2025), fitted with the method of Puonti et al. (2026) and its SuperSynth model (August 2025), all distributed by FreeSurfer |
| Cerebellar lobules, 1 mm | [CerebNet](../reference/references.md#reference-datasets-and-tools) (Faber et al., 2022) in FastSurfer v2.6.0 (Apache-2.0), checkpoints v1.0.0 (Zenodo `10.5281/zenodo.10390742`; CC BY 4.0) |

We chose the subject from the dataset's 33 published FreeSurfer 6 reconstructions (26 participants and seven rescans) because its surfaces had the fewest defect holes (14). Our FreeSurfer 8.2 reconstruction of the same scan had 8 before repair (3 left, 5 right).

## Method

### Segmentation

The aseg labels are those of FreeSurfer's `recon-all`. In this subject they include neither the choroid plexus nor the optic chiasm.

For NextBrain, we cropped the scan to the brain with a 20-voxel margin and ran the method as released in FreeSurfer 8.2. SuperSynth first segmented the main tissues (in vivo mode, with test-time flipping). NextBrain then registered its atlas to each hemisphere separately and gave each 0.4 mm voxel its most probable label. We joined the hemispheres on one 0.4 mm grid by nearest neighbour, which displaced no label by more than 0.30 mm, and added 10,000 to the label numbers of the right hemisphere. To limit memory use, we replaced SuperSynth's largest convolutions with a computation that matched the original to a relative 10⁻⁵ on test volumes. We did not measure its effect on the labels.

CerebNet segmented 25 cerebellar lobules on the reconstruction's conformed volume: I–IV, V, VI, crus I, crus II, VIIb, VIIIa, VIIIb, IX and X on each side, and vermis VI–X.

### Levels of detail

The teaching set combines source labels into 110 named structures: 75 from NextBrain, 10 from aseg (the ventricles, five segments of the corpus callosum and the caudal medulla) and 25 from CerebNet. No source label belongs to two structures. The combinations are declared in `config/learning-anatomy.yaml`.

The NextBrain level draws every label of at least 10 mm³ outside the cortex, the white matter and the cerebellar cortical layers. On CDMD, 237 of the 512 labels have a solid of their own, 96 are drawn as eight [hippocampal fields](#hippocampal-fields), and the other 179 have no surface, and all but 19 of them can be seen on a cut. A cut samples blocks of 0.8 mm, each with its most frequent label, and 31 labels of at most 5.2 mm³ therefore appear on no cut. This level also draws the teaching set's lobules, corpus callosum, ventricles and caudal medulla, for which NextBrain has no label or we draw no surface. It therefore shows 280 structures on CDMD.

### Meshing and bounded smoothing

We extracted the surface of each label with marching cubes at a level of 0.5 and smoothed it with a Taubin filter ($\lambda = 0.5$, $\nu = 0.53$, 16 iterations). The displacement of each vertex was limited to 0.6 mm. Around any voxel centre that the surface had crossed, it was then halved repeatedly until every centre lay on its original side. The smoothing is for display and adds no resolution.

### Changes to the source segmentations

**Table 2 | Structures whose label or drawn shape we changed.** Changes apply to both sides and to both CDMD and the [MNI template](mni-template.md) unless stated. Numbers are NextBrain labels.

| Structure | Change | Reason |
| :--- | :--- | :--- |
| Substantia nigra | Pars compacta (352) and pars reticulata (310) merged into one structure (9001) | The atlas version used here misplaces the pars compacta |
| CA1, CA2–CA3, CA4 and dentate gyrus | Layers drawn as one solid per field; layer labels unchanged | Many layers break into pieces |
| Fornix (199) | Drawn from SuperSynth's segmentation; label unchanged | The label breaks into pieces |
| Tail of the caudate (393) and ventral subdivision of the cortical amygdaloid nucleus (238); on CDMD, subparafascicular (426) and limitans (492) nuclei; on the template, fimbria (461) | Drawn from the atlas, fitted to the brain; label unchanged | The label breaks into pieces on at least one side |
| Caudal medulla | Added from aseg's brainstem label | NextBrain labels no medulla at this level |
| Cerebellar lobules | Fissures opened in the drawn surface; labels unchanged | CerebNet's labels fill the fissures |
| Subthalamic nucleus (315, 316, 321), template only | Labels taken from a second NextBrain run | [Misplaced in the first run](mni-template.md#subthalamic-nucleus) |

#### Substantia nigra

NextBrain's simplified atlas places the pars compacta about 2 mm too ventral, on the pars reticulata. We found this on the MNI template by comparison with the CIT168 atlas ([Pauli et al., 2018](../reference/references.md#cortical-and-subcortical-atlases)). Over the pars compacta of the simplified atlas, the ratio of CIT168's pars compacta to pars reticulata probability was 0.5, against 1.5 for the full NextBrain atlas. We therefore show the two parts as one structure.

#### Hippocampal fields

NextBrain labels 48 layers of CA1–CA4 and the dentate gyrus on each side. We call a solid broken when its largest connected piece contains under 80% of its surface area. By this criterion, 16 of the 53 layers large enough to draw on CDMD were broken, and 20 of 64 on the template. We therefore draw the layers of each field as one solid (Table 3), and join CA2 to CA3 because CA2 is broken even as a whole. Each layer keeps its label, volume and centroid and is shown on cuts and in the [linked MRI](linked-mri.md), except for 12 of the 96 layers on CDMD that are too small to appear in either.

**Table 3 | Hippocampal fields on CDMD.** Right labels are the left labels plus 10,000.

| Field | Label | Layers per side | Volume, left / right (mm³) |
| :--- | ---: | ---: | ---: |
| CA1 | 9002 | 12 | 1,425 / 1,377 |
| CA2–CA3 | 9003 | 24 | 307 / 293 |
| CA4 | 9004 | 3 | 109 / 114 |
| Dentate gyrus | 9005 | 9 | 630 / 588 |

#### Structures drawn whole

A structure thinner than the voxels of the scan can break into pieces when each voxel receives a single label. We replaced the surface of a broken structure where another source gave an acceptable one. The others keep the surface of their voxels ([Limitations](#limitations)).

The fornix is drawn from SuperSynth's 1 mm segmentation of the same scan, because the atlas's own fornix is also broken (its largest piece has 67% of the area). The other structures are drawn from the NextBrain atlas. We blurred the atlas probability to the resolution of the scan (Gaussian, 1 mm full width at half maximum) and took the isosurface enclosing the structure's expected volume. We then transformed this surface to the brain through the inverse of NextBrain's registration, solved to within 0.05 mm at every vertex. Both sides are replaced even if only one is broken, because a change of method on one side could appear as an asymmetry.

We accepted a replacement if it was not broken and at least 80% of the label's voxels lay within 1 mm of it. For an atlas surface, at least 80% of the enclosed volume also had to lie within 1 mm of the label, on both sides, and the surface had to enclose at least 10 mm³. For the fornix, this share had to be at least 50%. We set the thresholds on CDMD, the template and FreeSurfer's example subject `bert`, and have not tested them on another brain.

The registration behind CDMD's labels was not saved, so we took it from a second run with the Linux build of the same FreeSurfer release. The labels of that run differ from the published ones in 1.3% (left) and 1.5% (right) of the labelled voxels.

#### Caudal medulla

NextBrain's medulla ends at z = −32.0 mm on CDMD (surface RAS, the higher of its two sides), whereas the scan and aseg's brainstem label continue to the spinal cord. The part of aseg's brainstem below this level is drawn as a separate structure (1,925 mm³). Its upper border marks the end of NextBrain's coverage and is not an anatomical division.

#### Cerebellar lobules

Before meshing the lobules, we removed the voxels that the scan shows as mostly fluid. These are darker than the midpoint between the median intensities of the lobules and of aseg's cerebrospinal fluid, and connect through similar voxels to the fluid outside the cerebellum. On CDMD, 3,906 of 92,376 lobule voxels (4.2%) were removed. Volumes are measured on the original labels.

### Volumes

An aseg or CerebNet volume is the number of labelled voxels multiplied by the voxel volume. A NextBrain volume is the sum of the label's posterior probabilities, as computed by NextBrain (`posterior_volume_mm3` in the manifest). The label map gives each voxel to its most probable label only, and a thin or uncertain structure can therefore occupy much less than its volume there. The two estimates differed by a median of 1.9% for CDMD labels of at least 100 mm³. However, 63 of the 512 labels occupy under half of their volume in the label map, including the left inferior olive (4.6 of 42.1 mm³). For such labels the region sheet gives both values. The drawn solids, the 10 mm³ limit and the [rule for small structures](registration-landing.md#the-small-structure-rule) follow the label map (`segmentation_volume_mm3`).

## Display

**Internal anatomy** selects the level, and the viewer opens on the teaching set. The [arousal nuclei](arousal-nuclei.md), segmented separately, are listed at every level. With NextBrain selected, a cut samples NextBrain's labels and also shows those without a surface ([sections and cuts](sections-and-cuts.md#which-labels-a-cut-samples)). The cut face of a structure drawn whole is the section of its drawn surface. Its volume, centroid and outline on the linked MRI remain those of its label.

The search field also finds deep structures by their textbook names. A name for a whole that a level draws in parts lists the parts: "body of corpus callosum" lists the three middle fifths of FreeSurfer's callosum. English names follow *Terminologia Neuroanatomica* (FIPAT, 2017), and French names the French list of *Terminologia Anatomica* (FIPAT, 1998) and the dictionary of the Académie nationale de médecine (2020 edition).

The sheet of every teaching-set and aseg structure, and of 104 further NextBrain nuclei, opens with a referenced definition in English and French. Definitions of 38 Destrieux regions, 33 Desikan-Killiany regions, the hippocampal formation, the amygdala, the nucleus accumbens and the hypothalamus end with a connection to another region. The texts are in `data/region-definitions.yaml`, which also records what each cited paper supports and whether we read its full text or only its abstract. NextBrain's cortex, white matter and hippocampal layers have no definition. Known errors of a label are stated under **Segmentation limits**. **Download table as CSV** exports the source label, area or volume, and centroid of every region shown. Each row also names the brain and its source, the works behind the label and the licence we have recorded for it (see [licences](../reference/references.md#licences)). The licence is left empty for FreeSurfer's own labels of the MNI template and of a user's scan, for which we have recorded none. HCP-MMP areas carry the acknowledgement that the HCP terms require. The column `network_partition` states which map the largest network comes from, the seven networks of Yeo et al. (2011) for a cortical region and the map of the same networks by Choi et al. (2012) for a striatal one. As in the other tables of published data, the last two columns, `planum_version` and `planum_commit`, identify the build that exported it, because values can change between builds. The version is that of the latest numbered release. The live site can be ahead of it, and the commit then identifies the data. In a copy built from modified files the commit ends in `-dirty`, and in one built without the Git history it begins with `no-git-`.

## Validation

**Table 4 | Agreement between segmentations.** The template is the [MNI template](mni-template.md).

| Measurement | Criterion | CDMD | Template |
| :--- | :--- | ---: | ---: |
| NextBrain against aseg, five structures per side, Dice on the 0.4 mm grid ([segmentation agreement](segmentation-agreement.md)) | ≥ 0.80 (left amygdala of CDMD, ≥ 0.77) | 0.772–0.892 | 0.831–0.918 |
| CerebNet's lobules together against aseg's cerebellar cortex, Dice on the 1 mm grid | ≥ 0.85 | 0.918 | 0.929 |
| Dice predicted for SuperSynth's eight tissue classes | ≥ 0.65 | 0.758–0.905 | 0.770–0.928 |
| Largest share of a teaching-set structure inside structures from another source | < 50% | 24.1% (stria terminalis) | 58.2% (fornix, an [exception](mni-template.md#limitations)) |

The predicted Dice comes from the quality-control network of SynthSeg 2.0 ([Billot et al., 2023](../reference/references.md#cortical-and-subcortical-atlases)). It is computed from the label map alone and can detect a failed segmentation but not a misplaced boundary.

On CDMD, smoothing moved no vertex by more than 0.600 mm and no voxel centre across a surface, in any solid that is not drawn whole. For the structures drawn whole, at least 82% of the label's voxel centres lay within 1 mm of the drawn surface.

We compared the two replacement sources with manual labels of a post-mortem brain ([OpenNeuro ds005422](https://openneuro.org/datasets/ds005422); one hemisphere, averaged to 1 mm). SuperSynth's fornix had a Dice of 0.67 with the manual label, against 0.25 for NextBrain's. Over 38 structures, surfaces fitted from the atlas had a mean Dice of 0.48 and a mean surface distance of 1.39 mm, against 0.47 and 1.30 mm for the surfaces of NextBrain's labels. Fitting therefore makes a structure whole without bringing it closer to the manual labels. We did not check whether SuperSynth had been trained on this brain.

## Limitations

The anatomy is that of one individual, and its folds, sizes and asymmetries are not normative. The subject's brain is small: 888 cm³ without the ventricles (FreeSurfer 8.2), against a mean of 1,133 cm³ (s.d., 144) over the 26 CDMD adults in the dataset's own FreeSurfer 6 reconstructions. NextBrain's 0.4 mm labels are estimated from a 1 mm scan, and where neighbouring structures have the same T1 contrast, the atlas prior places the boundary. Agreement with aseg measures the difference between two models and not the accuracy of either.

Several NextBrain labels do not match the size of the structure that they name (Table 5). On CDMD's *b* = 0 images (2 mm voxels), on which both nuclei are dark, the subthalamic label extends above the visible nucleus and the red nucleus label covers less than half of the visible nucleus. On the template, the red nucleus label contains 42% (left) and 46% (right) of CIT168's red nucleus (probability above 0.5) and misses its upper part.

**Table 5 | NextBrain labels whose size differs from published measurements.** Volumes in mm³, left and right. Template volumes are at its reduced size, 0.73 of the original. References are on the [references](../reference/references.md#cortical-and-subcortical-atlases) page.

| Structure (label) | CDMD | Template | Published | Note |
| :--- | ---: | ---: | :--- | :--- |
| Red nucleus (385) | 134, 132 | 162, 162 | 285 (Keuken et al., 2017; young adults, 7 T) | |
| Subthalamic nucleus (315, 316, 321) | 225, 211 | 133, 133 | 132 ± 20 (Zwirner et al., 2017; post mortem) | |
| Nucleus accumbens, core (101) | 534, 548 | 477, 454 | 397, 399 for the whole nucleus (Pauli et al., 2018) | Also covers the medial and lower sides, where the shell lies |
| Ventral pallidum (120) | 35, 41 | 26, 29 | 68, 74 (Pauli et al., 2018) | |
| Basal nucleus of Meynert (108) | 14, 13 | 16, 17 | 29 per side in one brain; 38 to 77 in an earlier series (Grinberg and Heinsen, 2007) | |
| Optic chiasm (161), whole | 52 | 54 | 157 ± 44 (Kim et al., 2024) | Covers only the back of the crossing |
| Fastigial nucleus (715) | 13, 11 | 7, 6 | 46, 45 (Tellmann et al., 2015; ten post-mortem brains) | |
| Globose nucleus (751) | 23, 25 | 14, 16 | 9.5 per side (Tellmann et al., 2015) | |

Other labels do not cover what their names suggest:

- Labels 218 (thalamus), 578 (pulvinar), 214 (amygdaloid complex) and 479 (centromedian nucleus) contain only the tissue left over by the named nuclei: on CDMD, 8–9%, 3%, 5% and 8–9% of the structure.
- The medial geniculate unit is the dorsal division only (504).
- The two cerebellar cortical layers named after the paravermis (595, 597) cover the whole cerebellar cortex.
- The atlas places the ventral tegmental area (435) too far forward. On the template, its centroid lies about 4.5 mm anterior to CIT168's, whereas the red nuclei of the two atlases differ by 1.4 mm along this axis.
- A corpus callosum segment is a slab about 5 mm thick at the midline, and its volume is that of the slab.
- On both brains, aseg's ventral diencephalon contains all of NextBrain's red nucleus and at least 92% of its substantia nigra, but under a quarter of its subthalamic nucleus.

The simplified atlas also differs from the published NextBrain atlas. For 49 of 263 labels, the same name has a Dice under 0.5 between the two versions, and the region sheet gives the value.

The surfaces of structures drawn whole do not follow the segmented voxels and can overlap their neighbours. On CDMD, the drawn fornix encloses 2.1 times the volume of its label, excludes 30–32% of the label's voxels, and extends up to 6.2 mm from it. The surfaces fitted from the atlas were not traced in the scan. They exclude 33–65% of the segmented voxels and enclose 0.8–1.8 times their volume.

Structures for which no replacement was accepted remain broken, and the gaps are not anatomical. On CDMD these are the stria terminalis and the dorsal division of the medial geniculate nucleus on both sides; the left stria medullaris, mammillary peduncle and supraoptic nucleus; and the right inferior thalamic peduncle and thalamic fasciculus. The claustrum and, in the teaching set, the interposed nuclei are also in pieces.

CerebNet does not divide the vermis from the hemispheres in the anterior lobe (Faber et al., 2022), and the anterior vermis therefore cannot be shown alone. A fissure stays filled where no voxel is more than half fluid.

## Code availability

Code
: [`scripts/segment_nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_nextbrain.py), [`scripts/segment_cerebellum.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_cerebellum.py), [`scripts/fit_whole_shapes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fit_whole_shapes.py), [`brain_model/labels/nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/nextbrain.py), [`brain_model/labels/whole_shapes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/whole_shapes.py), [`brain_model/labels/cerebellum.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/cerebellum.py), [`brain_model/layers/learning.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/learning.py), [`brain_model/surfaces/geometry.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/geometry.py)

Configuration
: [`config/learning-anatomy.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/learning-anatomy.yaml), [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`structures`, `nextbrain`, `validation`)

Tests
: `tests/test_learning.py`, `tests/test_geometry.py`, `tests/test_structures.py`, `tests/test_nextbrain.py`, `tests/test_whole_shapes.py`, `tests/test_segment_nextbrain.py`, `tests/test_cerebellum.py`

```bash
# Segmentations (need FreeSurfer 8.2; CDMD's are committed)
uv run python scripts/segment_nextbrain.py --anatomy cdmd --record
uv run python scripts/segment_cerebellum.py --anatomy cdmd --record
uv run python scripts/fit_whole_shapes.py --anatomy cdmd --record
# Meshes, cut volumes and validation
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
