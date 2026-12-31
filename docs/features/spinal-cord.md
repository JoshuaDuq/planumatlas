---
search_title: Cervical spinal cord tracts and grey matter in 3D
---

# Spinal cord

Planum displays the cervical spinal cord of one subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), divided into the tracts and grey matter of the PAM50 atlas (Fig. 1). We segmented the cord and its vertebral levels in the subject's 1 mm T1-weighted (T1) magnetic resonance imaging (MRI) scan with the Spinal Cord Toolbox (SCT), and registered PAM50 to it. The result has 34 regions (14 tracts and 3 grey-matter regions on each side) and extends from the medulla to the fifth cervical vertebral level (C5), where the scan ends. The registered atlas overlapped the segmented cord with a Dice overlap coefficient (Dice) of 0.967. The outline and vertebral levels are the subject's. The regions inside the cord are the atlas's, because the scan does not resolve them.

```{figure} figures/spinal-cord-1-light.webp
:alt: Four panels on black. a, the brainstem, cerebellum and a long striped cervical cord seen from the front. b, a sagittal cut through the lower cerebellum, the brainstem and the length of the cord, whose tracts run as blue, brown and red bands. c, the cord cut across and seen from above, its cut face divided into blue, red and brown regions. d, the same cut face in the light grey of the T1 scan.
:name: fig-spinal-cord-1

**Tracts and grey matter of the cervical cord, registered from PAM50 at 0.5 mm.** **a**, [The cord](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cord=1&cortex=0&cam=-4,-62,-210,-4,-62,22,0,1,0) below the brainstem and cerebellum of the teaching set, seen from the front with the cortex hidden. Ascending tracts are blue, descending tracts red and grey matter brown. **b**, [Sagittal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cord=1&cut=sagittal&pos=-4&view=right&cam=150,-62,22,-4,-62,22) at x = −4 mm, seen from the right. **c**, [The cord alone, cut axially](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cord=1&cortex=0&system=Spinal+cord&cut=axial&pos=-87&cam=-4,-63,24.5,-4,-87,24.5,0,0,-1) at z = −87 mm (C3), seen from above with anterior up and the subject's left on the image's left. **d**, [The same cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cord=1&cortex=0&system=Spinal+cord&cut=axial&pos=-87&cam=-4,-63,24.5,-4,-87,24.5,0,0,-1&colors=mri) with **Colour** set to **T1 MRI**. CDMD `sub_013`; coordinates are surface RAS (right, anterior, superior) millimetres. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.** Checksums are in `config/model.yaml` and `scripts/segment_spinal_cord.py`.

| Input | Version | Licence |
| :--- | :--- | :--- |
| T1 of CDMD `sub_013`, 1 mm, defaced | | CC0 1.0 |
| SCT (De Leener et al., 2017) | 7.3 | LGPL-3.0 |
| Contrast-agnostic cord segmentation model (Bédard et al., 2025) | 3.0 | |
| PAM50 template (De Leener et al., 2018) with its white-matter atlas (Lévy et al., 2015) | r20250730 | MIT |

The PAM50 repository states no licence. The MIT licence is the one declared by its host, SCT's project on the Open Science Framework ([licences](../reference/references.md#licences)). Full citations are in the [references](../reference/references.md#reference-datasets-and-tools).

## Method

### Segmentation and registration

1. We segmented the cord on the T1 (`sct_deepseg spinalcord`) and labelled its vertebral levels from the intervertebral discs (`sct_label_vertebrae`).
2. PAM50 was registered to the segmented cord and its disc labels (`sct_register_to_template`, T1 contrast).
3. The probability map of each of the 36 PAM50 regions was transformed to a grid of 0.5 mm around the cord, the spacing of the template.
4. Each voxel whose 36 probabilities sum to at least 0.5 received its most probable region.

We excluded the lateral reticulospinal tract of both sides from this assignment, because its probability never exceeds 0.43 in the template. It still counts towards the sum. On the subject it would have been the most probable region in 6 of 35,102 cord voxels, which received the next most probable region.

### Regions

**Table 2 | Regions of the cord.** Each is present on the left and on the right.

| Family | Regions |
| :--- | :--- |
| Dorsal columns | Gracile fasciculus, cuneate fasciculus |
| Lateral funiculus | Lateral corticospinal, ventral spinocerebellar and rubrospinal tracts; spinal lemniscus |
| Ventral funiculus | Spino-olivary, ventrolateral reticulospinal, lateral vestibulospinal, ventral reticulospinal, ventral corticospinal, tectospinal and medial reticulospinal tracts; medial longitudinal fasciculus |
| Grey matter | Ventral horn, intermediate zone, dorsal horn |

Regions were converted to surfaces in the same way as the deep structures ([internal anatomy](internal-anatomy.md#meshing-and-bounded-smoothing)), with a displacement of at most 0.6 mm.

### Junction with the medulla

The atlas starts at vertebral level C1, with its highest voxel centre at z = −44.0 mm (surface RAS), whereas NextBrain's medulla ends at z = −32.0 mm (the higher of its two sides). Between them we show the lower part of FreeSurfer's brainstem label as the [caudal medulla](internal-anatomy.md#caudal-medulla). It extends to z = −48.0 mm and therefore overlaps the top of the cord.

## Display

The cord is hidden until **Display** › **Show spinal cord** is selected, and can then be shown with every level of internal anatomy. On a cut coloured by **Tissue**, grey matter is grey and tracts are white. Vertebral levels are not drawn. **Linked MRI** shows the scan through the cord without labels. The referenced definition of each region states where its evidence comes from animals, as for the tectospinal and spino-olivary tracts.

## Validation

On the 65 slices of 1 mm that the atlas covers, its cord and SCT's segmentation had a Dice of 0.967 (volumes, 4,463 and 4,608 mm³). We had required at least 0.95.

Smoothing displaced the surfaces by at most 0.322 mm and moved no voxel centre across a surface. All 34 surfaces are closed, and one, that of the left ventral spinocerebellar tract, touches itself along some edges.

## Limitations

The tracts and grey matter were not observed in the subject. Their borders in PAM50 were digitised from a drawing in *Gray's Anatomy*, fitted at C4 and extended to the other levels ([Lévy et al., 2015](https://pubmed.ncbi.nlm.nih.gov/26099457/)). They are not averages of tracts measured in people. The Dice therefore measures the fit of the cord's outline only, and the accuracy of the regions inside it is unknown.

Only the cervical cord is shown, and only 5 mm of level C5. The upper 5 mm of the segmented cord, above C1, contain no regions. The cord has no nerve roots. The [MNI template](mni-template.md) has no spinal cord.

## Code availability

Code
: [`scripts/segment_spinal_cord.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_spinal_cord.py), [`brain_model/layers/spinal_cord.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/spinal_cord.py)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`spinal_cord`)

Results
: `data/cdmd/spinal-cord/` (regions, cord segmentation and vertebral levels)

Tests
: [`tests/test_spinal_cord.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_spinal_cord.py), `tests/test_learning.py`, `web/src/lib/engine/model/spinal-cord.test.ts`

```bash
export SCT_DIR=~/sct_7.3
uv run python scripts/segment_spinal_cord.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
