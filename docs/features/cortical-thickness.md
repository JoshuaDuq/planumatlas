---
search_title: Cortical thickness map of a human brain
---

# Cortical thickness

Planum displays the cortical thickness of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), measured by FreeSurfer 8.2 on a single 1 mm T1-weighted (T1) magnetic resonance imaging (MRI) scan. Thickness is shown at every vertex of the cortical surface (Fig. 1) and as the mean of each cortical region. The means and standard deviations agree with FreeSurfer's own tables to within rounding (0.0005 mm). They describe one individual and are least reliable in the temporal pole and the insula. Thickness is not given for the MNI template, because the thickness of an averaged image is that of no person. A user's [own scan](your-scan.md#cortical-surfaces-and-thickness) is coloured in the same way once its surfaces are fitted or read from a subject folder.

```{figure} figures/cortical-thickness-1-light.webp
:alt: Two views of the left hemisphere of CDMD coloured by cortical thickness on viridis, dark blue for thin and yellow for thick cortex, above a key reading 1.0 to 4.0 mm. a, the lateral side. b, the medial side, where the unmeasured medial wall keeps its tissue colour.
:name: fig-cortical-thickness-1

**Cortical thickness of the left hemisphere.** CDMD `sub_013`, pial surface, unsmoothed values from 1.0 mm (dark blue) to 4.0 mm (yellow). **a**, [Lateral view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0&colors=thickness). The precentral gyrus is of intermediate thickness, and the temporal pole is among the thickest cortex. **b**, [Medial view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=right&hemi=left&internal=0&colors=thickness). The banks of the calcarine sulcus are the thinnest cortex. The medial wall is not measured and has the tissue colour. Scale bars are valid at the depth of the camera's target.
```

## Data

The values are `surf/lh.thickness` and `surf/rh.thickness` from the `recon-all` run that produced the subject's surfaces, and the regional statistics of the same run (`aparc.stats` and `aparc.a2009s.stats`). FreeSurfer measured 100,219 of 108,347 vertices on the left and 100,129 of 108,379 on the right. The medial wall and the cortex over the hippocampus have no value.

FreeSurfer defines the thickness at a vertex as the mean of two distances, from the vertex of the white surface to the nearest vertex of the pial surface and back, each capped at 5 mm (Fischl & Dale, 2000; [doi:10.1073/pnas.200033797](https://doi.org/10.1073/pnas.200033797)).

## Method

The mean and standard deviation of a region are taken over its measured vertices without weighting, as in FreeSurfer's tables. Weighting by area changed the mean by up to 0.12 mm.

A region has a mean only if at least half of its vertices are measured. All Destrieux and Desikan-Killiany regions are measured completely. In the HCP-MMP, Julich-Brain and Schaefer atlases, 43 regions include unmeasured vertices, which we excluded from their means. Ten of these fall below one half and have no mean: area H of HCP-MMP on both sides, and Julich-Brain's CA1, CA2 and CA3 on both sides and dentate gyrus and subicular complex on the right. The other 1,244 regions of the five atlases have one.

At a parcel border, a point added between vertices takes the mean of the measured vertices beside it. Values next to the medial wall are therefore not lowered by it.

## Display

**Colour** › **Cortical thickness** colours each vertex on matplotlib's viridis scale from 1.0 to 4.0 mm. These limits are the 1st and 99th percentiles of the measured vertices, extended outwards to a multiple of 0.5 mm, and vertices beyond them have the end colours. The label under the pointer gives the value at the vertex. **Measurements** in the sheet of a cortical region gives its mean ± standard deviation (Table 1).

**Table 1 | Thickness of five Desikan-Killiany regions of CDMD `sub_013`.** Mean ± s.d. over vertices, in mm.

| Region | Left | Right |
| :--- | :--- | :--- |
| Pericalcarine (primary visual) | 1.627 ± 0.432 | 1.675 ± 0.477 |
| Postcentral (primary somatosensory) | 2.072 ± 0.525 | 2.060 ± 0.512 |
| Precentral (primary motor) | 2.535 ± 0.512 | 2.538 ± 0.531 |
| Entorhinal | 2.931 ± 0.910 | 2.951 ± 0.793 |
| Temporal pole | 3.576 ± 0.663 | 3.886 ± 0.501 |

## Validation

For all 68 Desikan-Killiany and 148 Destrieux regions, the mean and standard deviation equal FreeSurfer's to the three decimals of its tables (largest difference, 0.0005 mm). The colours and the values under the pointer are stored in steps of 0.02 mm, with an error of at most 0.0098 mm at each measured vertex.

## Limitations

The values are one individual's, estimated from a 1 mm scan. FreeSurfer places the inner limit of the cortex where grey meets white matter on the T1 image. Heavily myelinated cortex, such as the primary motor cortex, therefore appears thinner than in histology, and the precentral gyrus is here of intermediate thickness. The contrast of the scan is poor in the temporal pole and the insula, where the values are least reliable, and the thickness of the temporal pole, 3.6–3.9 mm, may be an overestimate.

The map is not smoothed. It shows the noise of the measurement as well as the anatomical difference between thicker gyral crowns and thinner sulcal fundi.

## Code availability

Code
: [`brain_model/layers/cortical_thickness.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cortical_thickness.py) (regional means and published values), [`web/src/lib/core/catalog/cortical-thickness.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/cortical-thickness.ts) (colour scale)

Configuration
: `cortical_thickness` in the `layers` of `cdmd` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml); regional values in `cortical-thickness.json`

Tests
: `tests/test_cortical_thickness.py`, `web/src/lib/core/catalog/cortical-thickness.test.ts`

```bash
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
