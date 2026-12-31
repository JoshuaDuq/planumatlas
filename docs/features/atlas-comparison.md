---
search_title: Overlap between cortical atlases
---

# Atlas comparison

We measured the surface area that each region of one cortical atlas shares with each region of another, for the six pairs formed by Destrieux, HCP-MMP1.0, Julich-Brain 3.1 and Schaefer 2018 (Fig. 1). The areas are those of the pial surfaces of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and of the MNI152NLin2009cAsym template. Every shared area is reported, however small, and cortex that an atlas leaves unassigned is included. On CDMD, for example, HCP-MMP area 4 covers 20.6% of the left precentral gyrus, and 31.6% of area 4 lies in that gyrus. Such an overlap describes position only. It does not show that two regions have the same function, and three of the four atlases are themselves projections of group boundaries.

```{figure} figures/atlas-comparison-1-light.webp
:alt: Three views of the left hemisphere from its lateral side and one panel of the region detail. The precentral gyrus is outlined on the Destrieux atlas, area 4 on HCP-MMP, and their shared surface on Destrieux. The panel lists area 4 at 447.8 square millimetres, 20.6 percent of the gyrus, then areas 6d, 55b and 6v.
:name: fig-atlas-comparison-1

**Surface shared by a Destrieux gyrus and an HCP-MMP area.** CDMD `sub_013`, left hemisphere, lateral view, each atlas in its own colours. The white line outlines the selection. **a**, [Destrieux left precentral gyrus](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0&region=destrieux:left:29) (2,170 mm²). **b**, [HCP-MMP left area 4](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&region=hcp-mmp:left:8) (1,419 mm²). **c**, **Overlap with HCP-MMP** in the sheet of the gyrus, with the shared area in mm² and as a percentage of the gyrus. The four largest overlaps are areas 4 (447.8 mm², 20.6%), 6d, 55b and 6v, and six more areas are collapsed. **d**, The surface shared by the gyrus and area 4, outlined on the view of **a**. Panels **a**, **b** and **d** share one scale. Scale bars are valid at the depth of the camera's target.
```

## Data

The inputs are the pial surface of each brain and the labels of the atlases at its vertices ([cortical atlases](cortical-atlases.md)). The pial surface measures 85,619 mm² (left) and 85,459 mm² (right) on CDMD, and 96,363 and 97,810 mm² on the template at its [reduced scale](mni-template.md#size). Desikan-Killiany is included in the borders overlay but not in the measured pairs.

The shared areas are published for each brain as `atlas-comparison.json` (Destrieux and HCP-MMP) and `atlas-comparison-<a>-<b>.json` (the other pairs), with the checksums of the source files.

## Method

### Shared area

Each vertex of the pial surface has one label in each atlas. For two atlases, we proceeded as follows.

1. We computed the area $A_t$ of every triangle.
2. Each vertex received a third of the area of the triangles that meet at it, $a_i = \sum_{t \ni i} A_t / 3$.
3. The area shared by region $p$ of the first atlas and region $q$ of the second is the summed area of the vertices with both labels, $S_{pq} = \sum_{i:\,(\ell^A_i, \ell^B_i) = (p,q)} a_i$.

The medial wall and Julich-Brain's gap maps and medial masks were kept as labels, and the shared areas of a hemisphere therefore sum to its whole pial area. The percentage given for a region is $S_{pq} / \sum_{q'} S_{pq'}$. Its denominator is the full area of the region, unassigned cortex included, and it differs between the two directions of a comparison.

### Matching whole parcels

A study may report results for whole parcels, and a parcel that shares a large area with a region can also extend far beyond it. **Match whole parcels** measures how closely a set of complete parcels of the other atlas represents a region. Let $A$ be the area of the region, $b_i$ the area of parcel $i$ and $s_i$ the area that they share. For a set $T$ with $B=\sum_{i\in T}b_i$ and $S=\sum_{i\in T}s_i$, the viewer reports the share of the region that is covered, $S/A$, the share of the set that lies inside the region, $S/B$, and the area-weighted Dice coefficient ([Dice, 1945](https://doi.org/10.2307/1932409)), $D=2S/(A+B)$.

**Best single** is the parcel with the highest $D$. **Best set** is the set with the highest $D$, found by sorting the parcels by decreasing $s_i/b_i$ and taking the shortest leading part of the list that attains the maximum. This is optimal because, at the maximum, adding a parcel with $s_i/b_i>D/2$ or removing one with $s_i/b_i<D/2$ would raise $D$ further. The parcels of a set need not be adjacent. Unassigned cortex cannot be selected, but it counts in $A$ and in each $b_i$.

### Borders of a second atlas

**Compare borders** draws the borders of one atlas as lines over the colours of another, for any two of the five atlases. The lines separate the same vertex areas as above. In a triangle that the displayed atlas does not divide, a line runs straight between two edge midpoints and passes beside the centroid, where the vertex areas meet. Where both atlases have a border, the line follows the smoothed border of the displayed atlas ([parcel borders](dissection-and-display.md#parcel-borders)). No line separates two unassigned labels, such as two gap maps. Borders are not drawn on cut faces.

## Display

For a selected cortical region, **Overlap with** lists the regions of the other atlas by shared area, with unassigned cortex summed as **Unassigned** (Fig. 1c). Choosing a region outlines the shared surface on the model (Fig. 1d). **Match whole parcels** outlines three parts separately: **Shared** ($S$), **Region missed** ($A-S$) and **Set outside region** ($B-S$). Both tables can be downloaded as CSV. In the match table, the measures of the set are repeated on every row and must not be summed.

With **Compare borders**, the label under the pointer gives the region in both atlases.

## Validation

The areas shared by a region sum to its published surface area to within $1.12 \times 10^{-4}$ mm² on CDMD and $1.36 \times 10^{-4}$ mm² on the template, a difference due to the single precision of the published surfaces. Depending on the pair of atlases, 1,056–1,767 pairs of labels share some surface on CDMD and 1,060–1,765 on the template.

Before smoothing, the drawn lines depart from the measured borders by at most 0.77 mm on CDMD and 0.90 mm on the template. For HCP-MMP borders on the Destrieux atlas of CDMD, the median offset was 0.13 mm and the 99th percentile 0.29 mm. The areas that these lines enclose differed from the measured areas by at most 1.17 mm² for any pair of regions.

Borders of different atlases seldom coincide. On CDMD, 5–13% of the mesh edges on a border of one atlas are also on a border of another.

## Limitations

Overlap is a measure of position. It does not establish functional equivalence, and the comparison transfers no measurement between regions. Julich-Brain's [receptor fingerprints](receptor-fingerprints.md), for example, are not assigned to the HCP-MMP areas that overlap them.

The boundaries of HCP-MMP, Julich-Brain and Schaefer are projected from a group surface, and their error on a single brain is unknown ([cortical atlases](cortical-atlases.md#limitations)). Our validation is numerical and does not show that the projected boundaries are anatomically correct.

A low percentage can reflect cortex that the other atlas has not mapped. On CDMD, more than half of the area of 34 of the 148 Destrieux regions is unassigned in Julich-Brain.

## Code availability

Code
: [`brain_model/layers/comparison.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/comparison.py) (shared areas), [`brain_model/layers/atlas_borders.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/atlas_borders.py) (borders), [`web/src/lib/core/comparison/match.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/comparison/match.ts) (matching)

Configuration
: `atlas_comparison` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml)

Tests
: [`tests/test_comparison.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_comparison.py), [`tests/test_atlas_borders.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_atlas_borders.py), `web/src/lib/core/comparison/match.test.ts`

```bash
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.layers.comparison --anatomy cdmd
uv run python -m brain_model.build --anatomy cdmd --only atlas_borders
```
