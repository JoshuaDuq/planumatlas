# Cell density by layer

For twelve Julich-Brain areas, the region sheet lists the density of cells in each of the six cortical layers. The cells were counted in image patches of BigBrain, one post-mortem brain, whose layers were drawn by hand. Each area's densities reach the region of the same name, in both hemispheres (Fig. 1), so nothing is measured in the brain shown.

```{figure} figures/cortical-layers-1-light.webp
:alt: Two panels. a, the medial surface of the left hemisphere with Julich-Brain area hOc1 outlined along the calcarine sulcus. b, the section of area hOc1, a table of the cells per (0.1 mm)³ in layers I to VI, from 33.5 in layer I to 101.2 in layer II.
:name: fig-cortical-layers-1

**Cell density by layer in the primary visual cortex.** **a**, [Left hemisphere](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=right&hemi=left&internal=0&region=julich:left:8) from its medial side, with Julich-Brain area hOc1 (V1, `julich:left:8`) selected and outlined. **b**, The **Cell density by layer (BigBrain)** section of the same area: cells per (0.1 mm)³ in each layer, as mean ± s.d. over 10 image patches. Panel **a** shows CDMD `sub_013`, and the scale bar is valid at the depth of the camera's target.
```

## Data

| Input | Source | Content | Pin | Licence |
| :--- | :--- | :--- | :--- | :--- |
| Cells | EBRAINS "Layer-specific distributions of segmented cells" (Dickscheid, Bludau, Paquola, Schiffer, Upschulte, Amunts), twelve datasets, one per Julich-Brain area | Each patch's `segments.txt`, `layerinfo.txt` and pial line `0.json` | SHA-256 of each file in `config/cortical-layers.yaml` | CC BY-NC-SA 4.0 |

BigBrain is one brain examined post mortem (Amunts et al. 2013, [10.1126/science.1235381](https://doi.org/10.1126/science.1235381), PMID 23788795). Wagstyl et al. (2020, [10.1371/journal.pbio.3000678](https://doi.org/10.1371/journal.pbio.3000678), PMID 32243449) give the donor as male, aged 65.

The cell datasets hold image patches cut from BigBrain's sections at 1 µm. Their layers were drawn by hand and checked by a second expert, and cell bodies were segmented by a contour proposal network (Upschulte et al. 2022, [10.1016/j.media.2022.102371](https://doi.org/10.1016/j.media.2022.102371)). The patches are read from the public bucket `p22717-hbp-d000061_BB-CorticalCellDistribution_pub`, which needs no login. Each Julich-Brain area has its own dataset:

| Julich-Brain area | Dataset | Patches read |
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

### Terms

The terms were read on 2026-11-16. BigBrain is CC BY-NC-SA 4.0 (`License.txt` at the root of the BigBrain FTP, `ftp.bigbrainproject.org/bigbrain-ftp/`). Each cell dataset ships `Licence-CC-BY-NC-SA.pdf` and its DataCite record states CC BY-NC-SA 4.0.

## Method

### Patches read

`scripts/fetch_cortical_layers.py` read each pinned patch: the cells segmented in layers 1 to 6 and each layer's area in the section, as published in µm². Layer 0 lies above the pial line and layer 7 in white matter, and neither was counted. Eight patches whose layer lines did not pass quality control, marked `"QC ok": false` in all seven annotation files, were left out (six of hOc2, two of hOc5). The fetch fails once one of them is marked as passing. The other 114 of the 122 patches were read into `data/cortical-layer-cells.json`.

### Cell density

Cell density in a layer is its cell count $n_\ell$ over the layer's volume in the patch. The volume is the layer's area in the section, $A_\ell$ in µm², times the 20 µm section thickness. The thickness is corrected by the linear shrinkage, the cube root of the datasets' volumetric factor 1.931:

$$\rho_\ell = \frac{n_\ell}{A_\ell \times 20\ \mu\mathrm{m} \times 1.931^{1/3}} \times 10^{6}$$

The datasets' own reports compute it this way, and siibra reproduces them. The unit is cells per (0.1 mm)³, 10⁶ µm³. The datasets' reports write it "0.1mm3", but a cube 0.1 mm on a side is what they compute (about 30 to 100 per layer, or 30,000 to 100,000 cells per mm³). The mean and standard deviation (SD, with $n - 1$ in the denominator) over an area's patches reach the Julich-Brain area of the same name, in both hemispheres, as [receptor fingerprints](receptor-fingerprints.md) do.

### Published file

`cortical-layers.json` holds the twelve areas' densities and the 24 regions they reach. It is 2.9 kB, 1.0 kB gzipped.

## Display

**Cell density by layer (BigBrain)** sits inside the region sheet's **Research data** row for the twelve areas (Fig. 1b). It is closed at first. Opened, it lists the cells per (0.1 mm)³ in each layer as mean ± SD to one decimal, with the number of patches below and a link to the area's EBRAINS dataset. The file is downloaded when a Julich-Brain area is first shown.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Reproduction | `brain_model.validate` recomputes the file and the manifest record from `data/cortical-layer-cells.json` | passes: 12 areas, 114 patches, 24 regions |
| `tests/test_cortical_layers.py` | A patch pinned twice or also unverified refused; densities by the reports' formula; cells counted in layers 1–6 only; each area carried to both hemispheres; an area missing from the parcellation refused | passes |
| `cortical-layers.test.ts` | A file that names a region outside Julich-Brain, or lacks six densities for an area, refused | passes |

Mean cell densities per (0.1 mm)³ in layer IV are 49.9 in area 4a (9 patches), 64.7 in area 44 (10), 98.2 in hOc1 (10) and 99.8 in hOc2 (5).

## Limitations

The densities are those of one brain examined post mortem, sampled in 5 to 11 patches per area. The standard deviation is between patches, not between people.

They count every cell body the network detected, not neurons alone.

They reach a region only by the name of its Julich-Brain area, and both hemispheres show the same values.

Use is non-commercial and share-alike: BigBrain and the cell datasets are CC BY-NC-SA 4.0.

## Code availability

Code
: [`scripts/fetch_cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_cortical_layers.py), [`brain_model/layers/cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cortical_layers.py), [`web/src/lib/core/catalog/cortical-layers.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/cortical-layers.ts), [`web/src/features/inspector/LayersSection.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/inspector/LayersSection.svelte)

Configuration
: [`config/cortical-layers.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/cortical-layers.yaml); derived counts in [`data/cortical-layer-cells.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/cortical-layer-cells.json)

Tests
: [`tests/test_cortical_layers.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_cortical_layers.py), `brain_model.validate`, `web/src/lib/core/catalog/cortical-layers.test.ts`, `web/src/features/inspector/LayersSection.svelte.test.ts`

```bash
uv run python scripts/fetch_cortical_layers.py --record   # patches cached in data/cache/cortical-layers
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_cortical_layers.py
npm test --prefix web
```
