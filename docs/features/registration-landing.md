---
search_title: Accuracy of registration from the MNI template
---

# Registration accuracy

We measured how accurately the registration from the MNI152NLin2009cAsym template to our single subject places fine anatomical structures, and used the result to decide which structures may take values from a registered group map. We transformed each structure that the NextBrain histological atlas segments on the template into the space of the subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), and compared it with the subject's structure of the same label. Across 508 structures, the median distance between centroids was 1.17 mm (90th percentile, 2.93 mm) and the median Dice overlap coefficient (Dice) was 0.37, falling to 0.12 for structures under 20 mm³ (Fig. 1a). Structures under 100 mm³ therefore take no values from a registered map. For these we list the map labels found within 3.0 mm instead.

```{figure} figures/registration-landing-1-light.webp
:alt: Two plots. a, five bars of median Dice by the volume of the structure, rising from 0.12 for structures under 20 cubic millimetres to 0.67 for those of 500 to 2,000 cubic millimetres and 0.64 for the largest, the two smallest classes in orange. b, a dot plot of Dice for twelve deep grey structures, the two lateral ventricles and the cortex, registered from two MNI templates, with every structure but the cortex between 0.80 and 0.92 and the cortex at 0.72 and 0.74.
:name: fig-registration-landing-1

**Overlap between registered structures and the subject's own segmentation.** **a**, Median Dice between the template's NextBrain structures, transformed through the published MNI152NLin2009cAsym field, and the structures of the same label in CDMD `sub_013`, by volume of the structure in the subject (n = 508 structures; the number in each class is given above its bar). Orange, the two classes under 100 mm³, which take no shares from a registered map; blue, the classes above. Dice reflects both registration error and disagreement between two segmentation runs. **b**, Dice for twelve deep grey structures, the two lateral ventricles and the cerebral cortex of FreeSurfer's subcortical segmentation (aseg), transformed from each of two MNI templates (blue circles, MNI152NLin2009cAsym; orange squares, SPM12). A line joins the two values of each structure, and the horizontal axis starts at 0.7. Source data are in `validation.json` (**a**, `landing.by_volume`; **b**, `coordinate_spaces`).
```

## Data

**Table 1 | Inputs.**

| Input | Content |
| :--- | :--- |
| Template | TemplateFlow `tpl-MNI152NLin2009cAsym_res-01_T1w`, scaled by 0.90 to the mean brain volume of the 26 CDMD participants (1,133 cm³; template, 1,548 cm³) and reconstructed with FreeSurfer 8.2 |
| Template structures | NextBrain segmentation of that reconstruction at 0.4 mm, obtained with the procedure used for the subject ([internal anatomy](internal-anatomy.md)), except for the [subthalamic nucleus](mni-template.md#subthalamic-nucleus) |
| Subject structures | NextBrain segmentation of `sub_013` at 0.4 mm |
| Registration | The published MNI152NLin2009cAsym coordinate field, computed with SynthMorph ([published coordinates](published-coordinates.md)) |

The scores of each structure and their summary are in `data/cdmd/coordinate-landing.json`, with checksums of the field and of both segmentations. The summary is also published as `landing` in `validation.json`.

## Method

### Overlap and centroid distance

We mapped the centre of every labelled voxel of the template through the field to the subject's surface RAS (right, anterior, superior) coordinates, with trilinear interpolation between the field's 1.5 mm nodes. Each label was assigned to the nearest voxel of the subject's 0.4 mm grid, and voxels outside the field (742) were excluded.

For each label present in both brains, we computed the Dice coefficient between the transformed structure and the subject's structure. We also computed the centroid distance, from the mean transformed position of the template's voxels to the centroid of the subject's structure.

(the-small-structure-rule)=
### Rule for small structures

Structures under 100 mm³ take no voxel shares from a registered map. Below this volume the median Dice was under 0.4, so most voxels of such a structure would receive the map's value for neighbouring tissue.

For these structures we list the map labels in a neighbourhood instead. The neighbourhood contains the map's 1 mm voxels within 3.0 mm of the structure, a radius equal to the 90th percentile of the centroid distance rounded up to 0.1 mm. Every label that fills at least 1% of the labelled neighbourhood is listed, from largest to smallest. Several labels mean that a border of the map passes within 3.0 mm, and the map cannot show on which side the structure lies.

The rule applies to [arterial territories](arterial-territories.md) and [striatal networks](striatal-networks.md). In a user's own map that was registered to the subject, a small structure has no value and no labels are listed ([overlays](overlays.md#region-table)). [Stroke cases](stroke-cases.md) and [published coordinates](published-coordinates.md) report only FreeSurfer's deep structures and cortical parcels, all of which exceed 100 mm³.

### Label-driven refinement

We also tested whether a second registration, driven by the NextBrain labels themselves, would improve accuracy (ANTs SyN on label-contrast images). Structures were scored only with a fit from which they had been withheld. The median Dice of the withheld structures under 20 mm³ rose from 0.12 to 0.30, and that of structures of 20–100 mm³ from 0.36 to 0.54. The resulting field was too irregular to publish on the 1.5 mm node grid. One grid cell folded, and the inversion that [overlays](overlays.md#field-inversion) require failed at 23 nodes. Smoothing removed the fold but left the lowest Jacobian determinant at 0.079 to 0.093, below the minimum of 0.1 that we had set beforehand. We therefore kept the original field. The scripts for this test are not in the repository.

## Display

**Provenance** › **Registered group maps** gives the scores and the rule, followed by the registration check of each map. In the region sheet of a small structure, **Arterial territory** and the striatal networks list labels without percentages. Under **Colour** › **Arterial territories**, a small structure takes a territory's colour only when that territory alone reaches 1% of the neighbourhood.

## Validation

**Table 2 | Registration accuracy on CDMD `sub_013`.** The two classes under 100 mm³ take no values from registered maps.

| Volume in the subject | Structures | Median Dice |
| :--- | ---: | ---: |
| Under 20 mm³ | 191 | 0.12 |
| 20–100 mm³ | 129 | 0.36 |
| 100–500 mm³ | 82 | 0.53 |
| 500–2,000 mm³ | 40 | 0.67 |
| 2,000 mm³ and above | 66 | 0.64 |
| All | 508 | 0.37 |

The largest class includes cortical parcels and cerebellar layers transformed as volumes, which lower its median. The 68 cortical parcels had Dice values of 0.32–0.79 (median, 0.62). For FreeSurfer's deep grey matter and lateral ventricles, Dice was 0.80–0.92 across the two MNI templates, and for the cortex it was 0.72–0.74 (Fig. 1b).

Under the rule, 344 small structures (317 NextBrain regions and 27 teaching-set structures) have arterial territories listed (82 have one territory and 262 have two to five), and 3 have striatal networks listed.

Validation fails if a structure under 100 mm³ takes shares from a registered map. A new registration replaces the current one only if its 90th-percentile centroid distance is no larger and its median Dice no lower.

## Limitations

The scores combine registration error with disagreement between two separate NextBrain segmentations, and we could not separate the two. The errors may cancel for a given structure, so its centroid distance is not an upper bound on its registration error. Both segmentations also used the same atlas prior, and an error common to both would not be detected.

The reported Dice values are slightly low. Nearest-voxel assignment leaves holes in the transformed structures, and filling them with a 3 × 3 × 3-voxel closing raised the overall median from 0.37 to 0.39.

Dice depends on the size of a structure as well as on the quality of its registration. The median centroid distance of 1.17 mm is most of the radius of a 20 mm³ sphere (1.7 mm), so the low scores of small structures do not show that registration is worse around them.

We measured one registration. The arterial atlas, the striatal atlas, the cerebellar atlas and the stroke lesions were each registered from another template with the same method (SynthMorph; Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). Those templates have no segmentation of fine structures, so their accuracy at this scale is unknown.

We chose the 100 mm³ threshold and the 3.0 mm radius after examining these measurements and have not tested them on independent data. The centroid distance of about one structure in ten exceeds the radius. The listed labels also do not show how much of a structure each territory supplies.

## Code availability

Code
: [`brain_model/layers/landing.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/landing.py) (scores and rule), [`scripts/measure_landing.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/measure_landing.py) (measurement)

Tests
: [`tests/test_landing.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_landing.py), [`web/src/lib/core/panels/provenance.test.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/panels/provenance.test.ts)

```bash
uv run python scripts/measure_landing.py            # compare with the published record
uv run python scripts/measure_landing.py --record   # replace the record
```
