---
search_title: Find the brain region of an MNI coordinate
---

# Published coordinates

A coordinate published in a Montreal Neurological Institute (MNI) template can be placed on the subject's brain, where Planum reports the regions within 5 mm of it. We registered two templates, MNI152NLin2009cAsym and SPM12's tissue probability maps, to `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). After registration, 12 deep grey structures and the two lateral ventricles had Dice coefficients (Dice) of 0.80–0.92 with the subject's own, and the cerebral cortex 0.72–0.74. A single cortical parcel looked up from template space agreed with the subject's own parcellation at only 47% of points in template cortex, so we report each region's share of a sphere and assign no single cortical label. The position marks a template location on one brain and does not predict the subject's own activation.

```{figure} figures/published-coordinates-1-light.webp
:alt: Three panels. a, an oblique view of the left side of a brain coloured by Destrieux regions with a small dashed ring and centre dot on the inferior frontal gyrus. b, a coronal cut seen from the front with the same ring on the left hemisphere's cut face. c, the report panel listing the entered coordinate, its landing, the region with the largest share of the sphere in each of five cortical atlases, and two Julich-Brain areas with their probabilities.
:name: fig-published-coordinates-1

**A coordinate of MNI152NLin2009cAsym on the subject, reported as shares of a sphere.** The coordinate is (−42, 22, 6) mm, on CDMD `sub_013` with the Destrieux atlas. **a**, [The coordinate](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&coord=-42,22,6&space=mni152nlin2009casym) from the left, above and in front. The ring marks the sphere of 5 mm radius and the dot its centre. **b**, [Coronal cut at y = 23.4 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&coord=-42,22,6&space=mni152nlin2009casym&cut=coronal&pos=23.4&view=anterior) through the centre, seen from the front (left hemisphere on the image's right). **c**, Part of the report. The coordinate maps to (−33.4, +23.4, +38.2) mm surface RAS, in cortex, and 36% of the sphere is in no cortical region. Each row gives the largest region of an atlas, such as the triangular part of the inferior frontal gyrus in Destrieux (37%) and area 45 in HCP-MMP (34%). At the coordinate itself, Julich-Brain's probability is 54% for area Op8 and 23% for area Op9. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.**

| Input | Source | Licence |
| :--- | :--- | :--- |
| MNI152NLin2009cAsym T1-weighted image and brain mask, 1 mm | TemplateFlow ([Fonov et al.](../reference/references.md#group-data-and-templates)) | MNI template licence |
| SPM12 tissue probability maps (TPM), 1.5 mm | SPM12 r7771 ([Ashburner and Friston 2005](../reference/references.md#group-data-and-templates)) | GPL-2.0 or later; the maps derive from IXI (CC BY-SA 3.0) |
| MNI152NLin6Asym and MNI152Lin, 1 mm, used for comparison only | TemplateFlow | MNI152NLin6Asym: FSL's, non-commercial use only |
| CDMD `brain.mgz`, `aseg.mgz` and Schaefer 400-parcel annotations | FreeSurfer 8.2 reconstruction | CC0 1.0 (CDMD) |
| Julich-Brain 3.1 probability and maximum-probability maps, 1 mm: 200 areas and 7 gap maps per hemisphere | EBRAINS, [doi:10.25493/KNSN-XB4](https://doi.org/10.25493/KNSN-XB4) ([Amunts et al. 2020](../reference/references.md#cortical-and-subcortical-atlases)) | CC BY-NC-SA 4.0 |

Each registered template is published as a displacement field, `coordinates-<space>.field`, described in `manifest.json` under `coordinate_spaces`. The full terms are listed under [licences](../reference/references.md#mni-template-licence-and-gpl-20-published-coordinates).

## Method

### Registration

We registered each skull-stripped template to CDMD `brain.mgz` with SynthMorph in FreeSurfer 8.2 (joint affine and deformable registration; Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). SPM12 provides tissue probability maps and no T1-weighted image, so we built one as $0.55\,g + 1.0\,w + 0.15\,f$ from the grey ($g$), white ($w$) and fluid ($f$) classes, where $g + w + f > 0.5$.

To score a registration, we segmented the template with SynthSeg (`--parc --robust`), transformed the labels to the subject by nearest neighbour, and compared them with the subject's aseg. Table 2 gives the measures and the acceptance criteria. We set the criteria after a pilot registration of MNI152NLin2009cAsym and MNI152NLin6Asym to CDMD, so they were not blind for those two templates. The round-trip distance tests only that the forward and inverse warps agree with each other.

### Coordinate field

We sampled the inverse warp on a 1.5 mm grid that extends 4 mm beyond the template's brain, and stored each node's displacement to the subject's surface RAS (right, anterior, superior) coordinates to 0.01 mm.

### Placement

A coordinate $\mathbf{p}$ is mapped to

$$\mathbf{p}' = \mathbf{p} + \sum_{n=1}^{8} w_n\,\mathbf{d}_n,$$

where $\mathbf{d}_n$ are the displacements of the eight surrounding nodes and $w_n$ the trilinear weights. A coordinate that needs a node more than 4 mm outside the template's brain is refused.

A sphere of 5 mm radius around $\mathbf{p}'$ is measured on the subject's label volumes as in the [lesion report](lesion-report.md). Each region is reported as a share of the sphere's volume, with the share that no region covers. Shares of the Yeo 7 networks are sums over Schaefer parcels.

On the [MNI template](mni-template.md#its-own-coordinate-space), which is MNI152NLin2009cAsym drawn at 0.9 of its size, a coordinate in that space needs no registration, and SPM12 was registered as it was to CDMD. The 5 mm sphere there has a radius of 5.6 mm in template millimetres. On a user's scan, coordinates are read in the scan's own space, or in MNI152NLin2009cAsym if a FreeSurfer 8.2 subject folder contains that registration ([your scan](your-scan.md#maps-and-coordinates-on-a-scan)).

### Unstated template

An "MNI" coordinate whose template is not stated is read as MNI152NLin2009cAsym. To measure the error this can cause, we read the same coordinates in each other template at the cortex of MNI152NLin2009cAsym and measured the distance between the two positions on the subject. At 2,000 of these points we also compared the Schaefer 400-parcel shares of the two 5 mm spheres. The unstated reading covers another template only if that template meets the criteria of Table 3.

### Julich-Brain probabilities

Julich-Brain's maps are in MNI152NLin2009cAsym, so its probabilities are read at the coordinate itself, without registration, at the nearest 1 mm voxel. A probability expresses in how many post-mortem brains (10 for each area, 25 for each gap map) an area covered the voxel. Each brain's map was smoothed (Gaussian, 3 mm full width at half maximum) and normalised before the maps were superimposed, so a value is not an exact share of brains. A gap map marks cortex that Julich-Brain has not yet assigned to an area. We store values of at least 1/255, rounded to 1/255, and list probabilities of at least 0.1.

## Display

**Coordinate**, under **Add**, takes a coordinate and its **Template**: MNI152NLin2009cAsym, SPM12 (TPM) or **MNI, template not stated**. Talairach coordinates are not accepted. The report gives the position in surface RAS (in MNI152NLin2009cAsym on the template), the tissue there, and the sphere's shares for each cortical atlas, the deep structures, the Yeo 7 networks and the arterial territories. Streamlines within 5 mm can be counted. For an unstated template, the report also lists the displacements of Table 3. No function or clinical finding is attached to a coordinate. Julich-Brain's probabilities are listed for coordinates in MNI152NLin2009cAsym, or read as such. Neither these probabilities nor **Table of peaks** is available on a user's scan.

**Table of peaks** reads the Julich-Brain probabilities of up to 100 MNI152NLin2009cAsym coordinates at once. Areas and gap maps can overlap, so the probabilities of one peak must not be summed. A peak with no listed map may lie outside the template grid, outside the stored maps, or below 0.1, and none of these is a measured probability of zero. Two peaks in the same voxel have the same values and are marked.

## Validation

**Table 2 | Registration of the two templates to CDMD `sub_013`.** P95, 95th percentile.

| Measure | Criterion | MNI152NLin2009cAsym | SPM12 (TPM) |
| :--- | :--- | ---: | ---: |
| Lateralised tissue in the correct hemisphere | ≥ 98% | 99.8% | 99.8% |
| Dice, 12 deep grey structures and 2 lateral ventricles, range (median) | each ≥ 0.70 (median ≥ 0.80) | 0.877–0.924 (0.888) | 0.804–0.902 (0.868) |
| Dice, cerebral cortex | ≥ 0.65 | 0.74 | 0.72 |
| Round trip through both warps, median / P95 | ≤ 0.5 / ≤ 1 mm | 0.06 / 0.23 mm | 0.05 / 0.18 mm |
| Published field against the full warp, P95 | ≤ 0.1 mm | 0.057 mm | 0.004 mm |

**Table 3 | Displacement when the same coordinate is read in another template instead of MNI152NLin2009cAsym.** SPM12 was measured at the cortex of the template's FreeSurfer reconstruction, the other two at its SynthSeg cortex. The last column is in template millimetres.

| Measure | Criterion | MNI152NLin6Asym | MNI152Lin | SPM12 | SPM12, on the MNI template |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Displacement, median / P95 | ≤ 2 / ≤ 5 mm | 1.56 / 3.20 mm | 1.70 / 3.19 mm | 2.32 / 4.21 mm | 2.53 / 4.54 mm |
| Overlap of parcel shares, median | ≥ 0.8 | 0.90 | 0.89 | 0.87 | 0.89 |

MNI152NLin6Asym and MNI152Lin also met the registration criteria of Table 2. SPM12's displacement exceeds the 2 mm criterion for an unstated template, and SPM12 is therefore offered as a separate one. All values are in `data/cdmd/coordinate-registration.json` and `data/mni152/coordinate-registration.json`.

### Single-parcel lookup

For every 1 mm voxel of the template's Schaefer parcellation, we compared the parcel at that voxel with the subject's own parcel at the mapped position. The two agreed at 47% of points. At 27% the mapped point fell outside the subject's cortical ribbon, and where it fell in a parcel, 65% agreed. Points that disagreed or fell outside lay a median of 1.6 mm (90th percentile, 5.4 mm) from the nearest voxel of the expected parcel. The figures are recorded in `config/coordinate-spaces.yaml`.

### Julich-Brain checks

We fixed the criteria of Table 4 before reading any map. The peaks were 2,000 Neurosynth v7 coordinates from studies in MNI space, read as MNI152NLin2009cAsym. A peak was called confident when its highest probability was at least 0.5 and did not come from a gap map.

**Table 4 | Checks of the Julich-Brain probabilities.** *n*, number of confident peaks. The landmark and peak checks were run once and are not repeated by the build.

| Check | Criterion | Result |
| :--- | :--- | :--- |
| Maps whose weighted centroid lies in their own hemisphere | ≥ 95% of 414 | 100% |
| Most probable map equals the published maximum-probability map | ≥ 85% of labelled voxels | 90.1% left, 90.6% right |
| Landmark areas whose core (≥ 90% of the map's maximum) lies a median of ≤ 3 mm from the expected Destrieux or aseg structure on the template | ≥ 20 of 22 | 20 of 22 |
| Cortical peaks whose most probable area is among the sphere's Julich-Brain shares | ≥ 90% | Template 94.8% (*n* = 213), CDMD 94.3% (*n* = 228) |
| Cortical peaks whose most probable area is the sphere's largest share | none set | 66% on both |
| Deep peaks whose sphere overlaps the parent aseg structure | ≥ 90% | Template 100% (*n* = 48), CDMD 100% (*n* = 49) |

The landmark that failed was area 4a, whose core lay a median of 8.5 mm (left) and 5.7 mm (right) from the precentral gyrus and central sulcus.

## Limitations

The sphere marks where a template location falls on one brain. It does not show where the subject's own peak would be or what this location does in the subject. On the MNI template a coordinate in its own space is placed exactly, but on an averaged anatomy.

The registration scores describe large structures. For fine structures, the median centroid distance after registration from MNI152NLin2009cAsym was 1.17 mm, and overlap was poor below 100 mm³ ([registration accuracy](registration-landing.md)). We have not made that measurement for SPM12's field.

If a study does not state its template, its coordinates may be displaced by the distances of Table 3. SPM12's maps end at z = −72 mm, within the medulla. Between −72 and −76 mm a coordinate takes the displacement at −72 mm.

Julich-Brain's probabilities describe the template and not the subject. The sphere's Julich-Brain shares come from the atlas's surface map projected onto the subject, and for a third of confident cortical peaks the most probable area is not the sphere's largest share. Gap maps also overlap mapped areas: at (−24, −4, −20) mm a gap map has a probability of 0.99 and area LB of the amygdala 0.63, and the maximum-probability map labels the voxel LB.

## Code availability

Code
: [`scripts/register_coordinate_spaces.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_coordinate_spaces.py), [`brain_model/layers/coordinate_spaces.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/coordinate_spaces.py) (registration and fields), [`scripts/fetch_julich_probabilities.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_julich_probabilities.py), [`brain_model/layers/julich_probabilities.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/julich_probabilities.py) (Julich-Brain), [`web/src/lib/core/coordinates/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/coordinates) (placement and report)

Configuration
: [`config/coordinate-spaces.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/coordinate-spaces.yaml), [`config/julich-probabilities.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/julich-probabilities.yaml)

Tests
: `tests/test_coordinate_spaces.py`, `tests/test_julich_probabilities.py`, `web/src/lib/core/coordinates/*.test.ts`

```bash
# Registers four templates; needs FreeSurfer 8.2 and a licence
uv run python scripts/register_coordinate_spaces.py --anatomy cdmd --record
# Downloads the Julich-Brain maps (about 40 MB)
uv run python scripts/fetch_julich_probabilities.py --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
