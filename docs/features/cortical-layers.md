# Cortical layers

For a selected cortical parcel, the region sheet shows how its thickness divides among the six cortical layers and, for twelve Julich-Brain areas, the density of cells in each layer. The layer thicknesses are those of BigBrain, one post-mortem brain, resampled to `fsaverage` and averaged over each atlas parcel as shares of the six layers' sum. The cell densities were counted in image patches of the same brain's sections. The shares reach the brain shown by registration and by parcel name and the densities by the name of their Julich-Brain area, so neither is measured in it. In the **Anatomy** tab, layer IV's share can be painted across the cortex (Fig. 1a,b). It is highest in primary visual cortex. It does not set motor cortex apart: area 4's share is near the median of the map, where layers drawn by hand on the same brain leave layer IV almost absent ([Validation](#validation)). Shares are published for 1,220 parcels of five atlases, and two criteria fixed before the run hold in both hemispheres: layer IV is thinner in area 4 than in area 3b, and V1's layer IV share exceeds that of 99.4% of HCP-MMP areas ([Validation](#validation)).

```{figure} figures/cortical-layers-1-light.webp
:alt: Four panels. a, the lateral surface of the left hemisphere painted in four steps from pale lilac to deep crimson by layer IV share, with area 4 outlined on the precentral gyrus. b, the medial surface in the same paint, with V1 outlined in the darkest step along the calcarine sulcus. c, the Layers section of Julich-Brain area hOc1, with a six-part bar, the share of each layer and the cells per layer. d, a histogram of layer IV share over the HCP-MMP parcels, in the same four colours, with area 4, area 3b and V1 marked.
:name: fig-cortical-layers-1

**Layer IV's share of cortical thickness, painted across the cortex and listed for one area.** **a**, [Left hemisphere](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&region=hcp-mmp:left:8) from its lateral side after **Paint layer IV across the cortex**, on HCP-MMP parcels, with area 4 (`hcp-mmp:left:8`) selected and outlined. **b**, [The medial side](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&region=hcp-mmp:left:1) in the same paint, with V1 (`hcp-mmp:left:1`) selected and outlined. The keys give the four steps of the scale, from 0, 7, 9 and 12%. The paint is not written to a link, so each link opens the selection and the section's button paints. **c**, The **Cortical layers (BigBrain)** section of Julich-Brain area hOc1 (V1), with the six shares of cortical thickness (layer IV 21.9%) and the cells per (0.1 mm)³ in each layer, as mean ± s.d. over 10 image patches. **d**, Layer IV share of every published HCP-MMP parcel (n = 352), in bins of 0.5%, coloured by the step it falls in. Dashed lines are the step edges, and the marks give left area 4, area 3b and V1. Shares are BigBrain's, carried by registration and by parcel name, and nothing is measured in this brain. Panels **a** and **b** show CDMD `sub_013`, and scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Source | Content | Pin | Licence |
| :--- | :--- | :--- | :--- | :--- |
| Layers | BigBrain's six layers (Wagstyl et al. 2020), resampled to `fsaverage` by BigBrainWarp (Paquola et al. 2021) | `tpl-fsaverage_hemi-{L,R}_den-164k_desc-layer{1…6}.shape.gii`: thickness per vertex of `fsaverage` (163,842 vertices per hemisphere), 0.69–0.72 MB each | SHA-256 of each file in `config/cortical-layers.yaml` | CC BY-NC-SA 4.0, carried over from BigBrain (see Terms) |
| Cells | EBRAINS "Layer-specific distributions of segmented cells" (Dickscheid, Bludau, Paquola, Schiffer, Upschulte, Amunts), twelve datasets, one per Julich-Brain area | Each patch's `segments.txt`, `layerinfo.txt` and pial line `0.json` | SHA-256 of each file in `config/cortical-layers.yaml` | CC BY-NC-SA 4.0 |

BigBrain is one brain examined post mortem (Amunts et al. 2013, [10.1126/science.1235381](https://doi.org/10.1126/science.1235381), PMID 23788795); Wagstyl et al. (2020) give the donor as male, aged 65. Its six layers were segmented by a neural network that classified intensity profiles through the 20 µm volume of its cell-body-stained sections, trained on manually segmented sections (Wagstyl et al. 2020, [10.1371/journal.pbio.3000678](https://doi.org/10.1371/journal.pbio.3000678), PMID 32243449). BigBrainWarp resampled the thickness of each layer to the vertices of `fsaverage` (Paquola et al. 2021, [10.7554/eLife.70119](https://doi.org/10.7554/eLife.70119), PMID 34431476). The twelve files come from the public share that BigBrainWarp's README and its `scripts/downloads.sh` name (`fz-juelich.sciebo.de/s/HoKucnh8zFpSbKF`, folder `spaces/tpl-fsaverage`, files dated 2025-06-13). They are copied unchanged into `data/fsaverage/surf/`.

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

The terms were read on 2026-11-16. BigBrain is CC BY-NC-SA 4.0 (`License.txt` at the root of the BigBrain FTP, `ftp.bigbrainproject.org/bigbrain-ftp/`). The BigBrainWarp share holds no licence file of its own. The BigBrainWarp paper's data statement says its data are "included in the BigBrainWarp repository", whose `LICENSE` is GPL-3.0 and covers its code. The paper itself is CC BY 4.0. No term found forbids redistribution, so BigBrain's terms carry over to the derived `fsaverage` files: non-commercial, shared alike. Each cell dataset ships `Licence-CC-BY-NC-SA.pdf` and its DataCite record states CC BY-NC-SA 4.0.

## Method

### Files and patches read

`scripts/fetch_cortical_layers.py` copied the twelve layer files and checked each SHA-256. It then read each pinned cell patch: the cells segmented in layers 1 to 6 and each layer's area in the section, as published in µm². Layer 0 lies above the pial line and layer 7 in white matter, and neither was counted. Eight patches whose layer lines did not pass quality control, marked `"QC ok": false` in all seven annotation files, were left out (six of hOc2, two of hOc5). The fetch fails once one of them is marked as passing. The other 114 of the 122 patches were read into `data/cortical-layer-cells.json`.

### Layer shares of a parcel

`brain_model/layers/cortical_layers.py` works on `fsaverage`, where both the layers and the published annotations of Planum's five cortical atlases (Destrieux, HCP-MMP1.0, Julich-Brain 3.1, Schaefer 400, Desikan-Killiany) lie. For each parcel $P$ it took the area-weighted mean thickness of each layer, with vertex areas $a_i$ on the mid-thickness surface, and divided it by the sum of the six:

$$s_\ell = \frac{\sum_{i \in P} a_i\, t_{i\ell}}{\sum_{k=1}^{6} \sum_{i \in P} a_i\, t_{ik}}$$

where $t_{i\ell}$ is the thickness of layer $\ell$ at vertex $i$. The result is each layer's share of the parcel's thickness, which is also its share of the parcel's volume. A vertex BigBrain masks carries zero in every layer and adds nothing to either sum. Shares are used in place of millimetres because a share does not depend on the shrinkage of the tissue as a whole, which BigBrain's thickness maps do not correct.

A parcel is published where the layers cover at least 50% of its area (`minimum_coverage`). It is carried to this brain's parcel of the same name in the same hemisphere. A parcel of this brain with no namesake on `fsaverage` stops the build. Shares are published in thousandths, rounded by largest remainder so that a parcel's six sum to 1000.

Cortex without six layers is left out by name, whatever the network assigned there: the hippocampal formation's allocortex (HCP-MMP H and PreS; Julich-Brain CA1–3, the dentate gyrus (DG), the subicular complex and the transsubiculum) and the olfactory piriform cortex (HCP-MMP Pir). The entorhinal cortex is kept. Destrieux, Desikan-Killiany and Schaefer name no such parcel.

### Cell density

Cell density in a layer is its cell count $n_\ell$ over the layer's volume in the patch. The volume is the layer's area in the section, $A_\ell$ in µm², times the 20 µm section thickness. The thickness is corrected by the linear shrinkage, the cube root of the datasets' volumetric factor 1.931:

$$\rho_\ell = \frac{n_\ell}{A_\ell \times 20\ \mu\mathrm{m} \times 1.931^{1/3}} \times 10^{6}$$

The datasets' own reports compute it this way, and siibra reproduces them. The unit is cells per (0.1 mm)³, 10⁶ µm³. The datasets' reports write it "0.1mm3", but a cube 0.1 mm on a side is what they compute (about 30 to 100 per layer, or 30,000 to 100,000 cells per mm³). The mean and standard deviation (SD, with $n - 1$ in the denominator) over an area's patches reach the Julich-Brain area of the same name, in both hemispheres, as [receptor fingerprints](receptor-fingerprints.md) do.

### Published file

`cortical-layers.json` holds the shares of 1,220 parcels and the twelve areas' densities. It is 57 kB, 15 kB gzipped.

## Display

**Cortical layers (BigBrain)** sits inside the region sheet's **Research data** row for a parcel with shares (Fig. 1c). It is closed at first. Opened, it shows a bar in six parts in proportion, layers I to VI, with layer IV in the colour of its paint step. Under the bar a table gives each layer's share to one decimal. For the twelve areas a third column gives cells per (0.1 mm)³ as mean ± SD to one decimal, with the number of patches below. The note says it is one brain, placed by registration and by parcel name. Links lead to the paper, BigBrainWarp and the area's EBRAINS dataset. The file is downloaded when a cortical region is first shown.

In the **Anatomy** tab, **Paint layer IV across the cortex** colours every parcel of the shown atlas by its layer IV share on one sequential scale, with a key. As for a disorder's paint, a ruled strip in the section names the paint and holds **Restore previous view**, which ends it. Painting ends a connectivity or disorder paint and sets the reader's highlights aside until it ends. Another tab ends it.

The scale has four steps, from 0, 7, 9 and 12%, lilac to deep crimson: sRGB (231, 225, 239), (185, 120, 205), (165, 0, 95) and (80, 0, 28). It was chosen after the shares were measured (per published parcel, n = 1,220: median 8.0%, 90th percentile 10.3%; primary visual cortex, V1, 20–25%) so that area 4, area 3b and V1 fall in different steps (Fig. 1d). Its hue is one that the functions' blue, connectivity's violet and the disorders' blue and orange do not use. Each colour differs from the cortex, deep grey and ventricle tissue colours by an OKLab colour difference (ΔE) of at least 14.5 under normal vision, 12.7 under simulated protanopia and 7.8 under deuteranopia (against the ventricle, seen only on a cut), and from the others by at least 17.1 (simulated after Machado, Oliveira & Fernandes 2009, severity 1; IEEE Trans. Vis. Comput. Graph. 15, 1291–1298, [doi:10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113)). Green ramps were measured and rejected: under deuteranopia a middle step fell within ΔE 4 of the cortex or deep grey. The chosen scale's colour differences are recorded in a comment of `config/cortical-layers.yaml` and checked by no test; the green-ramp trial is recorded in no file. Published parcels per step: 332, 528, 314 and 46.

### Compare cortical layers

Open **Compare cortical layers** in **Research data** › **Cortical layers (BigBrain)**. The selected parcel stays first as the reference. The initial second parcel has the largest absolute difference in layer IV share from that reference among this atlas's published profiles, with ties broken by region id. This is a starting example. **Choose parcels** lets the reader replace it and compare up to six parcels. Search by name or code, filter by hemisphere or availability of cell counts, and order the results by any layer's share. The selection is local to the current region. Choosing a parcel name in the plot opens it on the brain.

Each bar runs from the pia to white matter. The width of a band is its share of total thickness. The difference in percentage points is the selected layer's share minus the reference parcel's share. The line reads the same relative depth on every bar, using the cumulative sums of the published integer thousandths. On an internal boundary the deeper band owns the point. Empty bands are skipped and 100% belongs to the last nonempty band. This diagram of parcel means has no millimetre scale. It cannot locate a cortical layer at a particular point on a subject's MRI.

The cell counts below the bars are per area. An area sampled once and attached to both hemispheres appears once with both parcel names. Changing the highlighted layer updates its mean and sample SD. Moving the depth line only changes the depth readout. **Save all six layers as CSV** exports each selected parcel's six shares, intervals, differences and depth reading, along with primary citations. Cell fields are blank for unsampled areas. Group by `cell_dataset_shared_across_sides` to avoid counting the same sample twice. The [BigBrain](https://doi.org/10.1371/journal.pbio.3000678) and EBRAINS measurements retain the [CC BY-NC-SA 4.0 licence](https://creativecommons.org/licenses/by-nc-sa/4.0/).

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Sums | The six shares of every parcel sum to 1 | passes: 1,220 parcels, largest error 4.4 × 10⁻¹⁶ |
| Granular and agranular cortex | On HCP-MMP, in both hemispheres, layer IV's share is smaller in area 4 than in area 3b; if not, the layer is not published | passes: left 8.0% < 9.9%, right 7.2% < 11.7% |
| Primary visual cortex | On HCP-MMP, in both hemispheres, V1's layer IV share is in the highest quarter of areas; if not, the layer is not published | passes: left 20.6% (75th percentile 9.1%), right 24.5% (9.1%) |
| Reproduction | Parcel values reproduce from the pinned files | passes |
| `tests/test_cortical_layers.py` | Unpinned files, a falling scale, a patch pinned twice or also unverified refused; thousandths by largest remainder; the gate fails on a swapped area 4 and 3b or V1 below the top quarter, and on shares not summing to 1; excluded and thinly covered parcels left out; densities by the reports' formula; cells counted in layers 1–6 only; the comparison with the hand-drawn layers | passes |
| `layer-profiles.test.ts` | Published coverage for both anatomies, the contrasting areas, interval boundaries, sorting, selection, cell sample identity and the CSV against the shipped files | passes |

Every criterion was fixed before the run. Every published parcel's thousandths sum to 1000. V1's layer IV share lies above that of 99.4% of the 175 published HCP-MMP areas on the left, and of 99.4% of the 177 on the right.

### Comparison with hand-drawn layers

The image patches behind the cell densities carry layers drawn by hand on sections of the same brain, so their areas give a second estimate of layer IV's share, as its area over the area of the six layers (`data/cortical-layer-cells.json`). It is compared here with the published share of the Julich-Brain area of the same name:

| Julich-Brain area | Hand-drawn, mean (range) | Patches | Published, left / right |
| :--- | ---: | ---: | ---: |
| 4a | 1.2% (0.5–2.3) | 9 | 8.6 / 7.8% |
| 44 | 5.9% (2.8–9.3) | 10 | 7.8 / 8.5% |
| hOc3d | 6.4% (3.9–10.5) | 9 | 10.4 / 11.2% |
| FG3 | 6.7% (4.5–9.4) | 10 | 9.3 / 8.5% |
| FG4 | 6.8% (5.2–9.5) | 10 | 8.5 / 8.8% |
| hOc5 | 7.0% (5.3–9.8) | 8 | 9.5 / 8.7% |
| hOc4d | 7.1% (6.1–8.4) | 11 | 10.0 / 10.6% |
| FG1 | 7.3% (5.7–10.4) | 11 | 11.4 / 10.5% |
| hOc2 (V2) | 7.8% (6.4–10.1) | 5 | 19.8 / 16.1% |
| Fp1 | 8.0% (5.9–10.5) | 11 | 5.4 / 5.3% |
| 7P | 9.0% (6.2–11.7) | 10 | 10.1 / 10.1% |
| hOc1 (V1) | 33.5% (22.7–40.2) | 10 | 21.9 / 23.6% |

Both estimates put V1 first. Below it they do not order the areas alike (Spearman ρ over the twelve areas 0.48 on the left, p = 0.11, and 0.44 on the right, p = 0.15). The published share exceeds the hand-drawn one in ten areas. The largest gaps are in V2, whose published share lies near V1's, and in motor area 4a, the area with the least layer IV by hand. On HCP-MMP, area 4's share is at the 49th percentile of the published areas on the left and the 30th on the right. The criteria above ask only that it lie below area 3b's.

A patch is a small piece of one section and the published share is a mean over the whole parcel, which may account for part of the difference. Wagstyl et al. (2020) report that the network's confidence is lowest for layer IV and that this layer is often the hardest to identify by eye.

### Reproduction and coverage

Three checks stand behind the reproduction row. Two runs gave the same file, and an independent per-vertex recomputation of every HCP-MMP parcel differed by at most 0.7 thousandths (rounding); both were done once when the layer was built and are recorded in no file. `brain_model.validate` recomputes the file and the manifest record from the pinned files.

Published parcels by atlas:

| Atlas | Published | Parcels |
| :--- | ---: | ---: |
| Destrieux | 144 | 148 |
| HCP-MMP | 352 | 360 |
| Julich-Brain | 263 | 278 |
| Schaefer | 394 | 400 |
| Desikan-Killiany | 67 | 68 |

Sixteen parcels were left out for cover below 50%, BigBrain's medial-wall mask reaching further on the left. In Destrieux they are the left parahippocampal gyrus and subcallosal gyrus and the right posterior-ventral cingulate gyrus and pericallosal sulcus. In HCP-MMP they are left EC (entorhinal cortex) and PHA1, in Julich-Brain left EC, s24 and 25, in Schaefer six parcels (three in each hemisphere) and in Desikan-Killiany the left parahippocampal region. The other parcels left out are those excluded by name, 6 in HCP-MMP and 12 in Julich-Brain.

Example shares, in thousandths:

| Parcel | I | II | III | IV | V | VI |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Julich-Brain left area 4a | 123 | 93 | 265 | 86 | 193 | 240 |
| Julich-Brain left hOc1 | 123 | 85 | 233 | 219 | 146 | 194 |
| Desikan-Killiany left precentral | 118 | 100 | 264 | 72 | 194 | 252 |
| Desikan-Killiany left postcentral | 124 | 104 | 260 | 86 | 189 | 237 |
| Desikan-Killiany left pericalcarine | 120 | 93 | 255 | 163 | 166 | 203 |

Mean cell densities per (0.1 mm)³ in layer IV are 49.9 in area 4a (9 patches), 64.7 in area 44 (10), 98.2 in hOc1 (10) and 99.8 in hOc2 (5).

## Limitations

The layers are those of one brain examined post mortem, a man of 65 as Wagstyl et al. (2020) give the donor. Its six layers were segmented by a neural network at 83% per-point accuracy on held-out test folds, before post-processing (Wagstyl et al. 2020). Its confidence is lowest for layer IV. A low published share of layer IV does not mark agranular cortex, and a high one next to V1 may overstate layer IV ([Comparison with hand-drawn layers](#comparison-with-hand-drawn-layers)).

They are another brain's layers, shown at the matching place by registration (BigBrainWarp's `fsaverage` resampling) and by parcel name. Nothing is measured in this brain.

Cortex that has no six layers (hippocampus, olfactory cortex) is left out, as is a parcel BigBrain's layers cover on less than half its area.

Cell densities count every cell body the network detected, not neurons alone, in 5 to 11 patches per area of the same brain. They reach a region only by the name of its Julich-Brain area, and both hemispheres show the same values.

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
