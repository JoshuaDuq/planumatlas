---
search_title: Cell density of the cortical layers
---

# Cell density by layer

For twelve Julich-Brain areas, Planum lists the density of cells in each of the six cortical layers (Fig. 1). The densities come from BigBrain, the brain of one man of 65 examined post mortem, in which Dickscheid and colleagues segmented the cells on image patches with hand-drawn layers. We computed the density of each layer, corrected for shrinkage, and gave the mean over the patches of an area to the region of the same name in both hemispheres. No layer was measured in the subject or the template, and none is drawn on the cortex.

```{figure} figures/cortical-layers-1-light.webp
:alt: Two panels. a, the medial surface of the left hemisphere with Julich-Brain area hOc1 outlined along the calcarine sulcus. b, the section of area hOc1, a table of the cells per (0.1 mm)³ in layers I to VI, from 33.5 in layer I to 101.2 in layer II.
:name: fig-cortical-layers-1

**Cell density by layer in the primary visual cortex.** **a**, [Left hemisphere](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=right&hemi=left&internal=0&region=julich:left:8) of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), medial view, with Julich-Brain area hOc1 (V1) outlined. The scale bar is valid at the depth of the camera's target. **b**, Cells per (0.1 mm)³ in each layer of area hOc1 of BigBrain, as mean ± s.d. over 10 image patches.
```

## Data

The source is "Layer-specific distributions of segmented cells" (Dickscheid, Bludau, Paquola, Schiffer, Upschulte and Amunts; EBRAINS), which has one dataset for each area (Table 1). BigBrain and the datasets are licensed under CC BY-NC-SA 4.0. The patches are images, at a resolution of 1 µm, of the 20 µm sections of BigBrain (Amunts et al., 2013; [doi:10.1126/science.1235381](https://doi.org/10.1126/science.1235381)). Their layers were drawn by hand and checked by a second expert, and the cell bodies were segmented by a contour proposal network (Upschulte et al., 2022; [doi:10.1016/j.media.2022.102371](https://doi.org/10.1016/j.media.2022.102371)). The sex and age of the donor are given by Wagstyl et al. (2020; [doi:10.1371/journal.pbio.3000678](https://doi.org/10.1371/journal.pbio.3000678)).

We read 114 of the 122 published patches. The other eight, six of hOc2 and two of hOc5, are marked in the datasets as not having passed quality control of their layer lines, and we excluded them.

**Table 1 | Source datasets.** Patches are those we read.

| Julich-Brain area | Dataset | Patches |
| :--- | :--- | ---: |
| 4a | [10.25493/pv5q-sfr](https://doi.org/10.25493/pv5q-sfr) | 9 |
| 44 | [10.25493/the9-vqu](https://doi.org/10.25493/the9-vqu) | 10 |
| 7P | [10.25493/35k1-btx](https://doi.org/10.25493/35k1-btx) | 10 |
| FG1 | [10.25493/e1fy-2c4](https://doi.org/10.25493/e1fy-2c4) | 11 |
| FG3 | [10.25493/da0m-gm](https://doi.org/10.25493/da0m-gm) | 10 |
| FG4 | [10.25493/yvwp-9aq](https://doi.org/10.25493/yvwp-9aq) | 10 |
| Fp1 | [10.25493/yfg8-3r7](https://doi.org/10.25493/yfg8-3r7) | 11 |
| hOc1 | [10.25493/evpc-mvh](https://doi.org/10.25493/evpc-mvh) | 10 |
| hOc2 | [10.25493/tmfg-6fq](https://doi.org/10.25493/tmfg-6fq) | 5 |
| hOc3d | [10.25493/f781-v5j](https://doi.org/10.25493/f781-v5j) | 9 |
| hOc4d | [10.25493/zxqx-jkp](https://doi.org/10.25493/zxqx-jkp) | 11 |
| hOc5 | [10.25493/j4hz-14x](https://doi.org/10.25493/j4hz-14x) | 8 |

## Method

For each patch, we took the number of cells $n_\ell$ segmented in layer $\ell$ and the area $A_\ell$ of that layer in the section, in µm². Cells above the pial line and in white matter were not counted. The volume of the layer is its area times the section thickness of 20 µm, corrected for shrinkage by the cube root of the datasets' volumetric factor, 1.931:

$$\rho_\ell = \frac{n_\ell}{A_\ell \times 20\ \mu\mathrm{m} \times 1.931^{1/3}} \times 10^{6}$$

This is the calculation used in the datasets' own reports. The unit is cells per (0.1 mm)³, a cube of 0.1 mm on a side, which the reports write as "0.1mm3". For each area we give the mean and the standard deviation over patches ($n - 1$ in the denominator).

## Display

**Cell density by layer (BigBrain)**, under **Research data** in the sheet of each of the twelve areas, lists the mean ± standard deviation of each layer and the number of patches (Fig. 1b). Mean densities range from 26.8 (layer I of hOc5) to 101.2 (layer II of hOc1) cells per (0.1 mm)³. In layer IV they are 49.9 in area 4a, 64.7 in area 44, 98.2 in hOc1 and 99.8 in hOc2.

## Limitations

The densities describe one brain, sampled in 5–11 patches per area. The standard deviation is the variation between patches and not between people. All segmented cell bodies are counted, and neurons are not distinguished from other cells.

The areas are matched by name alone. The two hemispheres therefore show the same values, and any difference between BigBrain and the brain displayed is ignored.

## Code availability

Code
: [`scripts/fetch_cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_cortical_layers.py) (counts), [`brain_model/layers/cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cortical_layers.py) (densities)

Configuration
: [`config/cortical-layers.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/cortical-layers.yaml) (patches and checksums); counts in [`data/cortical-layer-cells.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/cortical-layer-cells.json); published densities in `cortical-layers.json`

Tests
: [`tests/test_cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_cortical_layers.py)

```bash
uv run python scripts/fetch_cortical_layers.py --record
uv run python -m brain_model.build --anatomy cdmd
```
