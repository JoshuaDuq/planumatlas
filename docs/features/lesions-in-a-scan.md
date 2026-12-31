---
search_title: Stroke lesion segmentation on a T1 MRI scan
---

# Lesions in a scan

When a user opens a T1-weighted (T1) scan of a person with an old stroke, Planum can outline the lesion, fill it before the cortical surfaces are fitted and display it as a structure of its own (Figs. 1 and 2). SynthStroke suggests the outline in the browser and the user must check it, or the user supplies a mask. The option is off by default. In 12 chronic left-hemisphere strokes of 8–158 cm³, chosen because they were visible on the scan, the suggested outline had a median Dice overlap coefficient (Dice) of 0.78 with the published masks, and nothing was suggested in 21 healthy adults. It outlined only two of six tumours at a Dice of at least 0.5 and none of six focal cortical dysplasias, so it is offered for old strokes only. Surfaces and atlas borders within 10 mm of a lesion remain unreliable, and no thickness is given there. The results are research estimates and must not be used for diagnosis.

```{figure} figures/lesions-in-a-scan-1-light.webp
:alt: Two rows of three planes of a head MRI, sagittal, coronal and axial. a, a dark cavity at the top of the left hemisphere is enclosed by a thin pink line. b, the same planes, with the area inside the pink line now showing grey and white matter that continue the folds around it.
:name: fig-lesions-in-a-scan-1

**Outline and filling of a chronic stroke.** The scan is the T1 of participant M2075 of the Aphasia Recovery Cohort, 529 days after a left-hemisphere stroke (OpenNeuro `ds004884`, CC0). **a**, SynthStroke's outline (pink) as the user reviews it, on the sagittal, coronal and axial planes where it is largest. In the test below, the Dice of this scan's outline with the mask of the dataset was 0.79. **b**, The same planes of the scan from which the surfaces are fitted, in which each voxel inside the outline has taken the intensity of its mirror position in the right hemisphere. The filled scan is not displayed in the viewer. The coronal and axial planes are radiological, and the sagittal plane is seen from the left.
```

## Data

The scan is a T1 volume that meets the requirements of [Your scan](your-scan.md#supported-inputs). A lesion cannot be added to a subject folder or a saved archive. An archive saved with a lesion reopens with it.

A mask is one 3D volume in NIfTI-1 or FreeSurfer MGH format, in the space of the scan. Its voxel grid can differ from that of the scan, and values above 0.5 are lesion. We reject a mask that is empty, that has more than half of its volume outside the brain, that covers more than half of the labelled brain, or that leaves too few paired structures to fit the mirror plane described below. The last two limits also apply to SynthStroke's outline.

SynthStroke ([Chalcroft et al., 2025](../reference/references.md#reference-datasets-and-tools)) is a network for segmenting strokes on scans of any contrast. We converted the model of the authors' SPM toolbox to ONNX (commit `a25beb4`, MIT licence). It needs WebGPU, whereas a mask file does not.

## Method

### Outline

MindSnap first labels the scan ([segmentation](your-scan.md#segmentation)). SynthStroke then receives a box of 192³ voxels of 1 mm centred on the labelled brain, prepared with the histogram equalisation of the toolbox. A voxel is lesion if its probability exceeds the toolbox's threshold of 0.167.

SynthStroke also marks tissue outside the brain. We therefore close the labelled brain by 6 mm, to include cavities that MindSnap leaves unlabelled, and keep each connected piece that lies at least half inside it. Nothing is suggested if the pieces total less than 0.5 cm³.

### Review

The outline is displayed on three planes, which open where it is largest and can be moved through the scan. The user accepts it, replaces it with a mask file or continues without an outline. An outline can be saved as NIfTI, corrected in an editor and opened again as a mask. The scan is not processed further until the user has answered.

### Filling

MindSnap and TopoFit expect a brain without a cavity. Before the surfaces are fitted, each voxel of the lesion takes the intensity of its mirror position in the other hemisphere, by trilinear interpolation (Fig. 1b). The mirror plane is fitted to the centroids of MindSnap's paired left and right structures, and the scan outside the lesion is unchanged. MindSnap then labels the filled scan, and TopoFit fits its surfaces to it.

A lesion is not filled if more than 10% of its mirror image lies in the lesion itself, as in a stroke of both hemispheres. The surfaces are then fitted to the scan as it is.

### Labels and measurements

The accepted outline replaces the labels inside it. The lesion is a structure with its own volume, `Left-Lesion` or `Right-Lesion` (FreeSurfer codes 25 and 57). Other measures change as follows:

- **Cortical regions.** Cortex inside the lesion belongs to no region. The same applies to any piece of cortex that the lesion cuts off, if it is smaller than 1% of the hemisphere.
- **Thickness and grey–white contrast.** Neither is given within 10 mm of the lesion.
- **Volumes and areas.** All other volumes and areas exclude the lesion, and `CortexVol` and `TotalGrayVol` are not reported.
- **Caudate.** Its volume is not given if the label is [mostly CSF](#caudate-beside-an-enlarged-ventricle).
- **Lesion reports.** The outlined lesion is a tissue class of its own in a [lesion report](lesion-report.md) and belongs to no region. No whole volume or share is given for a caudate whose label is mostly CSF.
- **Projected maps.** The areas of the [language network](language-network.md) and the [body map](body-map.md) exclude the cortex of the lesion. If the lesion takes any cortex, the left hemisphere's share of the language network is not given.
- **NextBrain.** An added [NextBrain level](your-scan.md#tractseg-and-nextbrain-folders) has no structure inside the lesion, and its folder is compared with the scan outside the lesion only.

## Display

The lesion appears under **Subcortical** in the list of structures, on the 3D view and on every cut (Fig. 2a,b). The sheet of a region that the lesion touches says that only the part outside the lesion is measured. The sheet of a cortical region with cortex within 10 mm of the lesion, and the colour key of cortical thickness, say that no thickness is given there. [Linked MRI](linked-mri.md) displays the original scan with the fitted surfaces (Fig. 2c). The surfaces cross the lesion where the filled tissue lay, so they do not follow its borders there.

**Statistics…** gives the volume of the lesion, the origin of the outline (SynthStroke or the name of the mask file) and a caution. The [exported archive](your-scan.md#exported-files) contains the original scan and the labels with the lesion.

```{figure} figures/lesions-in-a-scan-2-light.webp
:alt: Three panels. a, a brain from above, its cortex coloured by region, with a pink lesion on the top of the left hemisphere where the precentral gyrus would be. b, a coronal cut from the front, with the pink lesion reaching from the top of the left hemisphere into the white matter. c, the coronal plane of the MRI at the same position, with a light line for the white surface and a dark line for the pial surface, both of which cross the dark cavity.
:name: fig-lesions-in-a-scan-2

**The lesion as a structure of the scan.** The scan of Fig. 1, with SynthStroke's outline accepted. **a**, Desikan-Killiany regions on the pial surface, seen from above. The lesion (pink) interrupts the left precentral and superior frontal regions. **b**, Coronal cut at y = −8 mm surface RAS (right, anterior, superior), seen from the front, with the lesion on the cut face. **c**, The same plane of the original scan in Linked MRI, with the white (light line) and pial (dark line) surfaces fitted to the filled scan. Scale bars in **a** and **b** apply at the depth of the camera's target.
```

## Validation

We tested the outline first, then the effect of filling on the surfaces, the labels and the registration. The criteria of each test were set before it was run. Changes made after seeing results, and one choice made against a criterion, are stated below.

**Table 1 | Test scans.** All are 3D T1 scans released under CC0. References are in the [bibliography](../reference/references.md#reference-datasets-and-tools).

| Scans | Source | Test |
| :--- | :--- | :--- |
| 12 patients with a chronic left-hemisphere stroke (6 women, 6 men; 40–80 years at the stroke; scanned 207–3,014 days after it) | `ds004884` ([Gibson et al., 2024](../reference/references.md#group-data-and-templates)) | Outline, surfaces, registration |
| One patient with an acute stroke | `ds004889` (Absher et al., 2024) | Outline |
| Six patients with a tumour | `ds001226` (Aerts et al., 2018) | Outline |
| Six patients with focal cortical dysplasia | `ds004199` (Schuch et al., 2023) | Outline |
| 21 healthy adults, 20–86 years | `ds003592` and `ds004856`, the [main evaluation](your-scan.md#agreement-with-freesurfer-on-21-public-scans) of the T1 method | False outlines, simulated lesions |
| Two other patients with a tumour | `ds001226`; 3 T | Lesion without an outline |

The strokes were chosen because the lesion was visible on the T1 scan. One further tumour scan was used to develop the method and is excluded from the results.

### Outline

We compared SynthStroke's outline with the lesion masks of the datasets (Table 2). It met the criteria for strokes and healthy scans but not the one for tumours.

**Table 2 | SynthStroke's outline against the masks of the datasets.** The criteria were applied to the first rule for keeping pieces. The rule in use was adopted afterwards.

| Scans | Criterion | First rule | Met | Rule in use |
| :--- | :--- | :--- | :--- | :--- |
| 13 strokes (12 chronic, 1 acute) | Median Dice of at least 0.65 | 0.733 | Yes | 0.778 |
| | Dice of at least 0.5 in at least 80% of scans | 12 of 13 | Yes | 12 of 13 |
| 21 healthy adults | An outline in at most one scan | None | Yes | None |
| 6 tumours | Dice of at least 0.5 in at least 5 of 6 scans | 2 of 6 | No | 2 of 6 |
| 6 focal cortical dysplasias | None set; found if at least 10% of the lesion is covered | 0 of 6 | – | 0 of 6 |

The first rule cut the outline at the edge of the closed brain, which removed parts of cavities that open to the cerebrospinal fluid (CSF). After seeing the results we kept whole pieces instead, and the criteria have not been tested on new scans since.

Dice was lowest in the smallest chronic stroke (0.54 at 7.6 cm³; Fig. 3a). The volume of the outline was 0.52–1.28 times that of the mask, so the volume of a lesion depends on the user's check. Across all T1 scans of this cohort, the authors of SynthStroke report a median Dice of 0.72 for their method, and our choice of visible lesions may explain part of the difference. The stroke that was missed is the acute one (0.3 cm³). In that scan, SynthStroke outlined another area, which looks like an older lesion but is not in the mask of the dataset. In healthy adults, the largest total was 0.39 cm³, below the limit of 0.5 cm³.

The outlines of the 12 chronic strokes made in the browser agreed with those of the test at a Dice of at least 0.96. SynthStroke took about 3.5 s on an Apple M5, and outlining, filling and the second segmentation together took about 10 s.

```{figure} figures/lesions-in-a-scan-3-light.webp
:alt: Four plots. a, Dice against lesion volume on a log axis, with 12 chronic strokes between 0.54 and 0.89, tumours between 0 and 0.60, and the acute stroke and most dysplasias at zero. b, white-surface error of nine scans, falling in each from a median of 0.70 to 0.26 millimetres after filling. c, share of voxels with the same label in the same nine scans, rising in each from a median of 0.86 to 0.94. d, share of vertices with FreeSurfer's label for four atlases, similar in the intact hemisphere and far from the lesion and lower within 10 millimetres of it.
:name: fig-lesions-in-a-scan-3

**Accuracy of the outline and effect of filling.** Each point is one scan. **a**, Dice between SynthStroke's outline (rule in use) and the mask of the dataset, by volume of the lesion (log axis). Dashed line, Dice of 0.5. **b**, Median distance from the reference white surface to the fitted one, within 4 mm of nine simulated lesions. **c**, Share of voxels within 10 mm of the same lesions that keep the label of the scan without the lesion. In **b** and **c**, thin lines join the values of one scan, and bars mark medians. **d**, Share of vertices with FreeSurfer's label after registration of 12 strokes filled from the masks of the dataset, in the intact hemisphere (blue circles) and in the lesioned hemisphere more than 10 mm from the lesion (green diamonds) and within 10 mm of it (orange squares). Bars, medians. The vertical axes of **c** and **d** do not start at zero. Source data are in `data/your-scan-lesion-evaluation.json`.
```

### Surfaces

**Far from the lesion.** We filled the 12 chronic strokes from the masks of the dataset and compared the white surface with that of FreeSurfer 8.2, reconstructed from a scan filled by a separate method. More than 10 mm from the lesion, the mean distance in the lesioned hemisphere was 0.17–0.39 mm per scan (0.17–0.43 mm without filling). All 12 scans met the criterion of 0.5 mm.

**Near the lesion.** A stroke has no reference for the surface that it destroyed, so we simulated lesions in healthy scans. The masks of the strokes were transferred to these scans and set to the intensity of CSF. The reference was TopoFit's surface on the same scan without the lesion.

We first tested a fill that also replaced the tissue around the lesion, fading over 4 mm. Within 4 mm of the lesion, it reduced the median error of the white surface in 3 of 12 scans only (criterion, 10). Restricting the fill to the lesion reduced it in all 12. Because we had chosen this fill on those scans, we tested it again on lesions simulated in the right hemisphere of the nine other healthy scans. The median error fell in all nine, from 0.70 to 0.26 mm, and the mean error from 2.00 to 0.73 mm (medians over scans; criterion, eight of nine; Fig. 3b).

The 95th percentile was still 3.23 mm after filling, which is more than the thickness of most cortex. For this reason, no thickness is given within 10 mm of a lesion.

**On real strokes, the benefit is small.** Within 4 mm of the 12 strokes, the median error was 1.33 mm without filling, 1.25 mm with the restricted fill (lower in 9 of 12 scans) and 0.91 mm with the first fill. We had allowed the restricted fill to exceed the first by 0.15 mm, and under the rule set before the test this result would have kept the first fill. We chose the restricted fill nevertheless. The FreeSurfer reference was reconstructed from a scan filled beyond the lesion, which favours the first fill, as we knew when we set the limit. The benefit of filling near a lesion therefore rests on simulated lesions.

### Labels

We compared MindSnap's labels on the nine scans of the second simulation with those of the same scans without the lesion. Within 10 mm of the lesion, the median share of voxels with the same label was 0.86 before filling and 0.94 after it (Fig. 3c). The share rose in all nine scans. The criterion, eight of nine, had been set for the first fill, which also met it (0.89).

(caudate-beside-an-enlarged-ventricle)=
### Caudate beside an enlarged ventricle

The lateral ventricle can enlarge into the space left by a stroke. In two of the 12 strokes, M2057 and M2207, MindSnap labelled part of this ventricle as left caudate, with or without the outline of the lesion. The label was 1.6 and 2.6 times the volume of FreeSurfer's caudate, at a Dice of 0.07 and 0.11.

We therefore withhold the volume of a caudate that is mostly CSF, as described in [Your scan](your-scan.md#segmentation). In the 12 strokes, with SynthStroke's outline accepted, the rule withheld six of 24 caudates, all on the side of the lesion. Their Dice with FreeSurfer's was 0.07–0.50, and 61–99% of their voxels were closer to the ventricles in intensity. The 18 others had a Dice of at least 0.52 and at most 31% of such voxels.

We chose the rule on these strokes, after a first version that used the cortex as the reference in place of the putamen had missed one of the six. In the 21 healthy scans of [Your scan](your-scan.md#healthy-adults-aged-2032-and-6086), measured afterwards, it withheld one of 42 caudates (Dice, 0.40). The others had a Dice of at least 0.52.

### Registration

We registered the 12 filled strokes to `fsaverage` and compared the atlas labels with FreeSurfer's (Table 3 and Fig. 3d). The criterion was that, more than 10 mm from the lesion, agreement in the lesioned hemisphere reach 0.9 of that in the intact hemisphere in at least 10 of 12 scans. Every atlas met it.

**Table 3 | Atlas labels in 12 filled strokes.** Share of vertices with FreeSurfer's label, as medians over scans.

| Atlas | Intact hemisphere | Lesioned, more than 10 mm from the lesion | Lesioned, within 10 mm | Scans that met the criterion |
| :--- | ---: | ---: | ---: | ---: |
| Destrieux | 0.82 | 0.82 | 0.75 | 12 |
| HCP-MMP1.0 | 0.88 | 0.87 | 0.69 | 11 |
| Julich-Brain | 0.89 | 0.89 | 0.73 | 12 |
| Schaefer (400 parcels) | 0.89 | 0.88 | 0.70 | 10 |

We did not register the unfilled scans, so these results do not show whether filling improves the atlas labels. Within 10 mm of the lesion, 0.69–0.75 of the vertices agreed (0.74–0.80 with the first fill, which the reference favours). The borders of regions beside a lesion should therefore not be relied on.

(two-scans-with-a-tumour)=
### Lesions without an outline

We opened the preoperative scans of two patients with a tumour without outlining it and counted the labels inside the masks of the dataset. In an anaplastic astrocytoma (45.4 cm³), 42% of the mask was unlabelled and 20% was labelled as right insula. In a meningioma (85.2 cm³), 46% was labelled as right cerebral white matter and 18% was unlabelled. The remainder was assigned to normal cortex, white matter and deep structures. Neither scan raised a caution, and the fitted surfaces passed through both tumours.

A lesion that is not outlined can therefore be mislabelled without a warning. Two scans do not show how often. SynthStroke does not solve this for tumours (Table 2).

## Limitations

**No suggestion is not a negative finding.** SynthStroke was tested on strokes chosen because they were visible. Chronic strokes below 7.6 cm³ were not tested, nor were chronic strokes of the right hemisphere, the brainstem or the cerebellum. A small lesion can be missed. The authors of SynthStroke used this cohort for testing only, but the toolbox does not state on which data its released model was trained, so we cannot exclude an overlap with our test scans.

**An outline is not a diagnosis.** SynthStroke does not identify the nature of a lesion. It suggested an outline in four of six tumours, two of them at a Dice above 0.5, and in one of six focal cortical dysplasias, where it covered 6% of the lesion. An outlined area need not be a stroke.

**The outline and the fill were tested separately.** Surfaces and registration were tested with the masks of the datasets and not with SynthStroke's outlines. An outline that is too small leaves part of the cavity in the scan from which the surfaces are fitted.

**Filled tissue is not the patient's.** It comes from the other hemisphere, so the surfaces inside a lesion do not describe the anatomy of the person scanned. The method also assumes that the mirror region is healthy. Displacement of the midline, as by a tumour, was not tested.

**An enlarged ventricle is underestimated.** In the 12 strokes, the left lateral ventricle was a median 16% smaller than FreeSurfer's (range, 8–48%). Its volume is given without a caution of its own.

**The reference is a model.** The surfaces and labels of the strokes were compared with FreeSurfer on a scan that had also been filled, and those of the simulated lesions with TopoFit and MindSnap themselves. A simulated lesion does not reproduce the atrophy, gliosis or enlarged ventricle that accompany a chronic stroke.

## Code availability

Code
: [`web/src/lib/core/user-scan/lesion/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-scan/lesion) (outline, mask, filling and labels), [`scan.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/user-scan/scan.ts) (caudate), [`scripts/prepare_scan_synthstroke.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_synthstroke.py) (model conversion)

Data
: [`data/your-scan-lesion-evaluation.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/your-scan-lesion-evaluation.json) (test scans, criteria, and the values of each scan in the outline, surface, label, caudate and registration tests)

Tests
: `*.test.ts` in the same folder as the code
