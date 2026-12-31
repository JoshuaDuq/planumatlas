---
search_title: Arterial territories of the brain in 3D
---

# Arterial territories

We registered the arterial territory atlas of Liu et al. (2023) to a single subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), to show the typical supply of each cortical and deep region (Fig. 1). The atlas was drawn from the acute infarcts of 1,298 patients with stroke and divides each hemisphere into 15 territories. After registration, 99.6% of the lateralised tissue within a territory lay in a territory of its own side, and 1.2% of the cerebral cortex and white matter had no territory. These are the typical territories of a population. The subject's vessels were not imaged, and in six regions the atlas disagrees with anatomical studies (Table 3). The atlas was also registered to the [MNI template](mni-template.md#registered-group-maps).

```{figure} figures/arterial-territories-1-light.webp
:alt: The left hemisphere of the CDMD brain coloured by arterial territory, seen from its lateral and medial sides, and an axial and a coronal cut through the deep grey matter coloured by arterial territory, above a key of the fifteen territories.
:name: fig-arterial-territories-1

**Typical arterial territories on the cortex and on cuts through the deep grey matter.** **a**, [Lateral surface](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0&colors=territory) and **b**, [medial surface](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=right&hemi=left&internal=0&colors=territory) of the left hemisphere, coloured by vertex. The medial wall, which is not cortex, has the colour of the atlas voxels beneath it. **c**, [Axial cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=territory&cut=axial&pos=24&view=superior) at z = 24 mm, seen from above, anterior up. **d**, [Coronal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=territory&cut=coronal&pos=-12&view=anterior) at y = −12 mm through the thalamus, seen from the front (the subject's right on the image's left). In **c** and **d** each voxel has the colour of its territory, and the ventricles and cerebrospinal fluid keep their FreeSurfer colours. Blue, anterior cerebral artery (ACA); green, middle cerebral artery (MCA); orange, posterior cerebral artery (PCA); purple, vertebro-basilar arteries. Coordinates are in surface RAS (right, anterior, superior). All panels show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

Liu et al. (2023; [doi:10.1038/s41597-022-01923-0](https://doi.org/10.1038/s41597-022-01923-0)) drew the atlas on the single-subject template of Johns Hopkins University (JHU). From the authors' [repository](https://github.com/Chin-Fu-Liu/Acute-stroke_Detection_Segmentation) (commit `159df3a`), we used the version with hard borders, its label table and the template's skull-stripped b0 image, the volume acquired without diffusion weighting. The territories belong to four major groups, and their borders rest on different evidence (Table 1).

**Table 1 | Territories of the atlas.** Each territory exists on both sides. The evidence is that given by Liu et al. for the division within a group; the borders between the four groups rest on lesion frequency.

| Group | Territory | Evidence for its borders |
| :--- | :--- | :--- |
| ACA | Anterior cerebral artery | Lesion frequency |
| | Anterior cerebral artery, callosal | Anatomical knowledge |
| MCA | Lateral lenticulostriate | Lesion frequency |
| | Frontal, parietal, temporal, occipital, insular | Gyral landmarks |
| PCA | Temporal, occipital | Gyral landmarks |
| | Posterior choroidal and thalamoperforating | Lesion frequency |
| | Anterior choroidal and thalamoperforating | Anatomical knowledge |
| Vertebro-basilar | Basilar, superior cerebellar, inferior cerebellar | Lesion frequency |

Borders based on lesion frequency lie where the lesions of one artery become more frequent than those of the next. The two territories drawn from anatomical knowledge had fewer than ten exclusive lesions each. The placement of the anterior choroidal and thalamoperforating territory in the PCA group is that of the atlas.

The atlas calls the callosal territory "medial lenticulostriate", although its authors state that it corresponds to the topography of the corpus callosum. The callosum is supplied mainly by the pericallosal and posterior pericallosal arteries (Türe et al., 1996; [doi:10.1097/00006123-199612000-00001](https://doi.org/10.1097/00006123-199612000-00001)). We therefore renamed the territory **Anterior cerebral artery, callosal** and kept the original name in its identifier, `medial-lenticulostriate`.

The label table contains errors in its codes. The right parietal, temporal, occipital and insular MCA territories have the codes of the left side, and the sides of the temporal PCA are exchanged at the second level. We assigned names and sides from the numerical labels, after checking on the template that every odd label lies on the left and every even label on the right.

The label table names the CC BY-SA 4.0 licence but links to the text of CC BY. We apply the stricter of the two, CC BY-SA 4.0, to all derived files ([references](../reference/references.md#cc-by-sa-40-arterial-territories)).

## Method

### Registration

We registered the template's b0 image to the subject's skull-stripped T1-weighted image with SynthMorph (FreeSurfer 8.2, joint affine and deformable model; Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). The atlas was then resampled by nearest neighbour onto the 1 mm grid of the subject's FreeSurfer segmentation (aseg). We did not use the subject's MNI registration, because the brain in the template files lies about 17 mm anterior and 20 mm inferior to the MNI152NLin6Asym brain, although Liu et al. describe the template as being in MNI coordinates. The registration had to meet four criteria (Table 2).

### Cerebral tissue labelled as cerebellar

The atlas's superior cerebellar territory extends above the tentorium into the occipitotemporal cortex, which the PCA supplies. The error is present on the atlas's own template, where we measured the tentorial cleft a median of 4 mm below the border between the superior cerebellar and PCA territories (interquartile range, 0–7 mm). We therefore gave cerebral cortex and white matter with a vertebro-basilar label the nearest cerebral territory of the same side. This changed 8,385 voxels of 1 mm³ on CDMD, 97.8% of which received a lobar PCA territory, and 9,148 voxels on the template. The median distance to the nearest cerebral territory was 1.4 mm, and the largest 5.7 mm.

### Regional shares

Each cortical vertex received the territory at the midpoint between its pial and white positions, and the shares of a cortical region are proportions of its vertices. For all other structures, we counted voxels on the grid of the segmentation that defines the structure, each with the territory of the nearest atlas voxel. We report shares of at least 1% and, separately, the share that lies in no territory. Ventricles and other fluid spaces have no shares.

Structures under 100 mm³ receive no shares. On CDMD, we list the territories found near them instead ([registration accuracy](registration-landing.md#the-small-structure-rule)).

## Display

**Colour** › **Arterial territories** colours the cortex by vertex and a cut by voxel (Fig. 1). A deep structure of at least 100 mm³ drawn whole has the colour of the territory that contains at least half of it, and otherwise keeps its tissue colour. A smaller one is coloured only where a single territory lies near it. The region sheet lists the shares under **Arterial territory**, and the [lesion report](lesion-report.md#tissue-and-regions) lists the territories inside a simulated lesion.

The search field finds a territory by the name of its artery, in English or French. The vessels themselves are not drawn.

**Find regions by territory** lists the regions with a share in one territory or group, or in two at once, and exports them as CSV. Shares in two territories do not establish that a region is a watershed zone or has a dual blood supply. The CSV has one row for each territory of a region, and the region's totals and unassigned share are repeated on each of its rows.

## Validation

**Table 2 | Acceptance criteria for the registration and results on CDMD.** Tissue classes are those of the subject's aseg. Dice is the Dice overlap coefficient.

| Measurement | Criterion | Result |
| :--- | ---: | ---: |
| Lateral ventricles, Dice, left and right | ≥ 0.6 | 0.68, 0.74 |
| Cerebellar cortex in the superior or inferior cerebellar territory | ≥ 95% | 97.3% |
| Cerebral cortex and white matter in no territory | ≤ 2% | 1.2% |
| Lateralised tissue in a territory of its own side | ≥ 98% | 99.6% |

These measurements were made before the correction of cerebral tissue described above. Lateralised tissue is the cerebral cortex and white matter, the cerebellar cortex and the deep grey matter, where they lie in a territory. The ventricle criterion is low because the atlas's ventricle label extends into the periventricular white matter. The registration to the template met the same criteria ([MNI template](mni-template.md#validation)).

The large deep structures lay mostly in the expected territories. On CDMD, the lateral lenticulostriate territory contained 86.8% of the left putamen (aseg), the posterior choroidal and thalamoperforating territory 94.3% of the left thalamus (teaching set), and the two cerebellar territories 97.9% of the left cerebellar cortex (aseg).

### Comparison with anatomical studies

In six regions, the territory with the largest share differs from the main supply described in anatomical studies (Table 3). The sheets of these regions state the difference.

**Table 3 | Regions whose territory in the atlas differs from anatomical studies.** Percentages are the shares of the left and right region that lie in the atlas's territory. The straight gyrus is that of the Destrieux atlas, and the other structures are those of the teaching set.

| Region | Supply in anatomical studies | Territory in the atlas | CDMD | Template |
| :--- | :--- | :--- | ---: | ---: |
| Straight gyrus | ACA, also for the medial orbital cortex ([Perlmutter and Rhoton 1978](https://pubmed.ncbi.nlm.nih.gov/671075/); [Hoz et al. 2021](https://pubmed.ncbi.nlm.nih.gov/35350826/)) | MCA, frontal | 93%, 99% | 94%, 99% |
| Nucleus accumbens | Recurrent artery of Heubner, a branch of the ACA ([Feekes and Cassell 2006](https://pubmed.ncbi.nlm.nih.gov/16815876/)) | MCA, frontal | 40%, 49% | 42%, 58% |
| Hippocampus | Much more from the PCA than from the anterior choroidal artery ([Erdem et al. 1993](https://pubmed.ncbi.nlm.nih.gov/8331410/); [Marinković et al. 1992](https://pubmed.ncbi.nlm.nih.gov/1631758/)) | Anterior choroidal and thalamoperforating | 65%, 71% | 62%, 72% |
| Dentate nucleus | Superior cerebellar artery for much of it ([Marinković et al. 1995](https://pubmed.ncbi.nlm.nih.gov/8629230/); [Kim et al. 2019](https://pubmed.ncbi.nlm.nih.gov/31108077/)) | Inferior cerebellar | 88%, 51% | 99%, 81% |
| Superior cerebellar peduncle | Superior cerebellar artery for most of it ([Serrato-Avila et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35948221/)) | Basilar | 97%, 95% | 92%, 87% |
| Medulla | Vertebral arteries and their branches for most of it ([Salerno et al. 2022](https://pubmed.ncbi.nlm.nih.gov/34581223/)) | Basilar; the atlas has no vertebral territory | over 99%, 89% | 99%, 83% |

## Limitations

The map shows typical territories. Collateral flow and variants such as a fetal posterior communicating artery move an individual's territories by centimetres.

The evidence behind the atlas is uneven. The ACA territory rests on 29 cases, and nine of the 15 territories are divided along gyri or drawn from anatomical knowledge (Table 1). A border between major territories marks where one artery's lesions give way to another's and is not a watershed zone. The authors also published probability maps and border-zone maps, which we did not use. The uncertainty of a border is therefore not shown.

In the cortex above the cerebellum, the territory is inferred from the nearest cerebral label. On CDMD this concerns 46% of the left and 33% of the right lateral occipitotemporal (fusiform) gyrus, and 31% and 18% of the lingual gyri (Destrieux atlas). The border between the temporal and occipital PCA territories is approximate there.

## Code availability

Code
: [`scripts/register_arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_arterial_territories.py) (registration), [`brain_model/layers/arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/arterial_territories.py) (criteria, correction and shares)

Configuration
: [`config/arterial-territories.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/arterial-territories.yaml) (source files and checksums, criteria, atlas labels, colours)

Tests
: [`tests/test_arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_arterial_territories.py)

```bash
# needs FreeSurfer 8.2 (SynthMorph)
uv run python scripts/register_arterial_territories.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
