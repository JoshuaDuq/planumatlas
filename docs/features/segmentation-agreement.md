---
search_title: Agreement of NextBrain and FreeSurfer aseg segmentations
---

# Segmentation agreement

We compared the segmentation of the NextBrain histological atlas with FreeSurfer's automatic subcortical segmentation (aseg) for the caudate, putamen, thalamus, hippocampus and amygdala of each hemisphere. Both segment the same 1 mm T1-weighted magnetic resonance imaging (MRI) scan of one subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). The Dice overlap coefficient (Dice) was 0.772–0.892 on NextBrain's 0.4 mm grid and 0.791–0.908 on aseg's 1 mm grid (Fig. 1c). The left amygdala agreed least on both grids and was the only structure below our criterion of 0.8. The region sheet and the linked MRI show where the two segmentations differ. Neither is a reference, and their agreement does not measure the accuracy of either.

```{figure} figures/segmentation-agreement-1-light.webp
:alt: Two close coronal T1 sections and a plot. a, the left amygdala, pale where both segmentations agree, with a magenta rim on its medial side labelled only by aseg and an orange band below it labelled only by NextBrain. b, the left thalamus, mostly pale, with an orange band below it labelled only by NextBrain and a few magenta voxels on its medial side. c, a dot plot of two Dice values for each of ten structures, all between 0.77 and 0.91.
:name: fig-segmentation-agreement-1

**Agreement of NextBrain and aseg.** **a**, [The left amygdala](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=aseg&region=aseg:left:18&cortex=0&cut=coronal&pos=10&view=anterior) on the coronal plane of **Linked MRI** at y = 10 mm (surface RAS: right, anterior, superior), from x = −8 mm (medial, left edge) to −38 mm and from z = −8 to 22 mm. **b**, [The left thalamus](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=aseg&region=aseg:left:10&cortex=0&cut=coronal&pos=-16&view=anterior) at y = −16 mm, from x = 4 to −32 mm and from z = 6 to 42 mm. Both planes are in the radiological convention. Colours show the 1 mm voxels labelled by both segmentations (pale grey), by aseg only (magenta) and by NextBrain only (orange). **c**, Dice for each structure on NextBrain's 0.4 mm grid (blue circles) and on aseg's 1 mm grid (orange squares). Dashed line, the criterion of 0.8; the axis starts at 0.75. Scale bars, 5 mm.
```

## Data

Each aseg structure was compared with the teaching-set structure that combines the corresponding NextBrain labels (Table 1). The segmentations are described in [internal anatomy](internal-anatomy.md#segmentation).

**Table 1 | Compared structures.** Right NextBrain labels are the left labels plus 10,000.

| Structure | aseg label, left / right | NextBrain labels |
| :--- | ---: | :--- |
| Caudate | 11 / 50 | 48, 118, 393 (head, body and tail) |
| Putamen | 12 / 51 | 79, 349 |
| Thalamus | 10 / 49 | 53 labels |
| Hippocampus | 17 / 53 | 52 labels of the hippocampal formation |
| Amygdala | 18 / 54 | 14 labels, including transition areas |

The full lists are in `config/learning-anatomy.yaml`. The counts are published in `segmentation-agreement.json` and the compared volume in `nextbrain-compared.volume`.

## Method

For the comparison on the 0.4 mm grid, we resampled aseg to NextBrain's grid by nearest neighbour and computed the Dice of each pair. Validation requires a Dice of at least 0.8. We accepted one exception, the left amygdala of CDMD, with a minimum of 0.77.

For the comparison on the 1 mm grid, we assigned an aseg voxel to a NextBrain structure when more than half of the 0.4 mm voxels within it belonged to that structure. We then counted the voxels labelled by both segmentations, by aseg only and by NextBrain only.

The viewer shows the 1 mm comparison because voxel size alone causes part of the disagreement on the finer grid. NextBrain's structures resampled to 1 mm and back had a Dice of only 0.927–0.958 with the originals. Of the 0.4 mm voxels on which NextBrain and aseg disagreed, 18–32% were voxels on which aseg matched this 1 mm copy. These two ranges are not stored in a published file.

## Display

In the sheet of a compared structure, **Segmentation agreement** gives the three volumes and the Dice on the 1 mm grid. **Show on linked MRI** colours the voxels of that structure by category, as in Fig. 1a, b.

## Validation

**Table 2 | Agreement on CDMD.** Counts are 1 mm³ voxels of aseg's grid.

| Structure | Both | aseg only | NextBrain only | Dice, 1 mm grid | Dice, 0.4 mm grid |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Caudate, left | 2,633 | 552 | 254 | 0.867 | 0.852 |
| Caudate, right | 2,786 | 562 | 188 | 0.881 | 0.864 |
| Putamen, left | 3,957 | 655 | 206 | 0.902 | 0.888 |
| Putamen, right | 3,999 | 582 | 233 | 0.908 | 0.892 |
| Thalamus, left | 5,809 | 538 | 779 | 0.898 | 0.890 |
| Thalamus, right | 5,866 | 360 | 978 | 0.898 | 0.885 |
| Hippocampus, left | 3,234 | 852 | 95 | 0.872 | 0.856 |
| Hippocampus, right | 3,372 | 673 | 92 | 0.898 | 0.878 |
| Amygdala, left | 1,107 | 461 | 125 | 0.791 | 0.772 |
| Amygdala, right | 1,224 | 292 | 141 | 0.850 | 0.830 |

Dice was 0.008–0.020 higher on the 1 mm grid, so most of the disagreement does not come from voxel size. Every structure except the thalamus was larger in aseg than in NextBrain.

The left amygdala differs at its anterior-medial border (Fig. 1a). On the 0.4 mm grid, aseg alone labels 470 mm³ as left amygdala. NextBrain leaves 146 mm³ of this unlabelled and assigns most of the rest to entorhinal cortex (110 mm³), forebrain white matter (97 mm³) and temporal pole (69 mm³). NextBrain's left amygdala has a volume of 1,266 mm³, against 1,497 mm³ for aseg's (corrected for partial volume, unlike the counts in Table 2) and 1,393 mm³ for NextBrain's right amygdala. It was also the smaller estimate on the dataset's own FreeSurfer 6.0 reconstruction (1,246 mm³; Dice, 0.793). We accepted the exception because the disagreement lies mainly at this border and does not indicate a misplaced structure.

On the [MNI template](mni-template.md), Dice was 0.831–0.918 on the 0.4 mm grid and 0.849–0.937 on the 1 mm grid, without an exception.

## Limitations

The comparison covers five large structures per hemisphere and gives no information on smaller nuclei. Both segmentations use the same scan, and an error common to both would not be detected. Agreement also differs from [boundary certainty](boundary-certainty.md): NextBrain labels the left amygdala with high posterior probability although it is the structure on which the two segmentations agree least.

## Code availability

Code
: [`brain_model/labels/segmentation_agreement.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/segmentation_agreement.py) (1 mm grid), [`brain_model/validate_segmentation.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/validate_segmentation.py) (0.4 mm grid)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`validation.segmentation_agreement` and `segmentation_agreement_exceptions`)

Tests
: [`tests/test_segmentation_agreement.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_segmentation_agreement.py), [`tests/test_segmentation_agreement_map.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_segmentation_agreement_map.py)

```bash
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
