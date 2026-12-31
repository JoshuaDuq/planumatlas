---
search_title: Virtual dissection of a 3D brain
---

# Dissection and display

Planum colours, shades, hides and displaces the parts of a brain reconstructed from magnetic resonance imaging (MRI), and this page describes which of these steps preserve the measured anatomy. The cortical surfaces are FreeSurfer reconstructions of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and of the MNI152NLin2009cAsym template. Colour can show tissue, the scan, an atlas, a network or a measurement (Fig. 1a–e), and regions can be hidden, isolated or shown in context (Fig. 1f–h). We shade the cortex from three fields computed at every pial vertex: sulcal depth, openness and T1-weighted (T1) intensity. This shading is illustrative and is not a measured optical or histological property. The exploded view moves structures by translation alone, which preserves their shape but not the distances between them.

```{figure} figures/dissection-and-display-1-light.webp
:alt: Eight views of the brain from the left. Top row, the cortex in tissue colour, in T1 grey, in Destrieux region colours and in Yeo 7 network colours. Bottom row, arterial territory colours, the same hemisphere with the central region's parcels hidden to show white matter, the left hippocampal formation isolated, and the hippocampal formation in colour inside a grey see-through brain.
:name: fig-dissection-and-display-1

**Five colourings and three dissection states of one brain.** **a**–**e**, The cortex in [**Tissue**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=tissue) colour (**a**), in [**T1 MRI**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=mri) grey (**b**) and coloured by [**Regions**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left) of the Destrieux atlas (**c**), by [**Yeo 7 networks**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=network) (**d**), which leave the cerebellum and brainstem in tissue colour, and by [**Arterial territories**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=territory) (**e**). **f**, [Eight Destrieux parcels of the left central region hidden](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hidden=destrieux:left:15,destrieux:left:28,destrieux:left:29,destrieux:left:45,destrieux:left:53,destrieux:left:67,destrieux:left:68,destrieux:left:69), exposing the subject's white surface: the precentral, postcentral and middle frontal gyri and the central, postcentral, middle frontal and superior and inferior precentral sulci. **g**, [The left hippocampal formation isolated](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&isolate=learning:left:hippocampus) (scale bar, 10 mm; 20 mm in all other panels). **h**, [The same region under **Focus**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&region=learning:left:hippocampus&focus=1), with the rest of the model in grey at an opacity of 0.15. All panels show CDMD `sub_013` from the left. Scale bars are valid at the depth of the camera's target.
```

## Data

All inputs come from each brain's FreeSurfer 8.2 reconstruction.

**Table 1 | Shading fields.** Each field is stored at every pial vertex of the published cortical files (`cortex-<atlas>.glb`). The range is that of CDMD.

| Field | Attribute | Source | Range |
| :--- | :--- | :--- | ---: |
| Sulcal depth (mm; positive in sulci) | `_SULC` | `lh.sulc` and `rh.sulc`, unchanged | −14.05 to 17.40 |
| Openness | `_OPENNESS` | Computed from the pial surface | $2.6 \times 10^{-5}$ to 1.0 |
| Ribbon T1 (scan intensity) | `_T1` | `orig.mgz`, midway between corresponding pial and white vertices | 38.99 to 203.24 |

The cerebellar lobules of the teaching set also have an openness field. The colour tables are described under [cortical atlases](cortical-atlases.md), [functional networks](functional-networks.md), [arterial territories](arterial-territories.md), [cortical thickness](cortical-thickness.md) and [sulcal depth](sulcal-depth.md).

## Method

### Cortical openness

Openness is the cosine-weighted share of the surroundings that a vertex sees past the folds of its own hemisphere. For each pial vertex with unit normal $\mathbf{n}$ we proceeded as follows.

1. We placed 256 unit directions $\mathbf{d}_k$ on a Fibonacci lattice, each with the weight $w_k = \max(0, \mathbf{n} \cdot \mathbf{d}_k)$.
2. From a point 0.01 mm along $\mathbf{n}$, we cast a ray in each direction with $w_k > 0$ against the hemisphere's pial mesh. A hit at distance $r_k$ has the reach $\min(r_k / R, 1)$, with $R$ = 10 mm, and a miss has a reach of 1.
3. Openness is the weighted mean reach, $O = \sum_k w_k\,\text{reach}_k \big/ \sum_k w_k$. It is 1 on an exposed crown and near 0 deep in a fold.

For the cerebellar lobules, each ray is blocked by all 25 lobule surfaces together.

### Encoding

Ribbon T1 was sampled trilinearly. The three fields were interpolated linearly to the points that divide the surface into parcels and are therefore continuous across parcel borders. They are stored as 16-bit integers over the ranges of Table 1, which the manifest gives as `appearance.field_ranges`. The site serves a lossless compressed copy, in which the atlases share one cortical surface.

### Parcel borders

Published parcel borders pass through the midpoints of the triangle edges they cut, and so zig-zag at the 0.8 mm spacing of the vertices. We smooth them for display with ten passes of Taubin smoothing (λ = 0.5, μ = −0.53), which slide each border point along its edge. The shape of the surface and the parcel of every vertex are unchanged, and tables give the areas of the published parcels.

### Exploded view

The exploded view moves whole pieces by translation. A piece is usually one region of the internal anatomy shown. The parts of one teaching-set structure, such as the hippocampal fields, move together, as do the five callosal segments, the structures of the cerebellum, and those of the brainstem and spinal cord.

1. Each piece moves along the line from the centre of the deep anatomy to its own centre (both of bounding boxes), by 0.6 of the distance between them.
2. Pieces are placed from the centre outwards. A piece that would cross or lie inside one already placed moves further along its line, in steps of 1 mm, until it is clear with 2 mm to spare along that line. Corresponding structures of the two hemispheres move by equal amounts.
3. A piece still blocked after a further 30 mm is joined to the piece that blocks it, and the layout starts again.
4. The cerebral hemispheres move apart along the brain's left–right axis until each is 3 mm clear of the deep structures.

The left–right axis runs between the mean vertex positions of the two hemispheres. On CDMD it is rotated from the scan's axis by 2.6° in roll and 1.9° in yaw, because the subject's head was turned. FreeSurfer's affine to MNI305 gives 2.6° and 2.4°. The named views are aligned with this axis, exploded or not, whereas the pitch and the cutting planes are those of the scan.

### Left–right comparison

**Compare left and right**, under a region's **Measurements**, pairs the two regions of a label set that have the same source name on opposite sides. For the teaching set they must also come from the same segmentation. We exclude Schaefer parcels, whose network and number do not establish correspondence, midline regions, labels without a surface and pairs without a positive measurement on both sides.

Surface area is the summed area of the triangles of the published pial mesh, and [thickness](cortical-thickness.md) (CDMD only) is the parcel's mean. Volume is the number of labelled voxels times the voxel volume for FreeSurfer's subcortical segmentation (aseg) and for the teaching set's FreeSurfer and CerebNet structures, and the sum of posterior probabilities for NextBrain structures ([internal anatomy](internal-anatomy.md)). The asymmetry index is $100(L-R)/((L+R)/2)$, following Kong et al. (2018; [doi:10.1073/pnas.1718418115](https://doi.org/10.1073/pnas.1718418115)), so positive values mean a larger measurement on the left. We apply the same formula to volumes.

## Display

### Colour and shading

In **Tissue**, colour denotes tissue class: cortex, other grey matter, white matter or fluid. The class follows the atlas label. White-matter pathways and FreeSurfer's `WM-hypointensities` are drawn as white matter. Folds are darkened by a term that weights openness by 0.75 and sulcal depth by 0.25. At its maximum the term removes 52% of the direct and 78% of the indirect diffuse light, slightly less in red and slightly more in green and blue. Ribbon T1 changes the brightness of the cortex by up to 28% in either direction over intensities of 85–180.

Under an atlas, a network or a map, the T1 term is switched off and the fold shading remains. The lights turn with the camera and return 0.97–1.03 of the colour of a matte white surface that faces it. A colour is therefore close to its key where the surface faces the viewer and is darker elsewhere, above all in folds. Published colours darker than an OKLab lightness of 0.45 are lifted into the range 0.30–0.45 with their hue kept, and exported tables give the published values.

**T1 MRI** shows the scan through the window of the [linked MRI](linked-mri.md). A cut face has the grey of its plane without lighting. The cortex shows the ribbon T1, and any other surface shows the scan 1 mm inside itself, because interpolation at the boundary mixes in the neighbouring tissue. At the boundary, 34 of the 110 teaching-set structures differed by more than 10 intensity units from their interior median. At 1 mm, all lay within 7. These surfaces are lit, so they match the scan where they face the viewer and are darker elsewhere, never brighter.

Two colourings are ours and are published by no atlas. **Lobes** colours each region by the group under which the Anatomy list places it, in Paul Tol's ["muted" scheme](https://sronpersonalpages.nl/~pault/). These groups are navigation aids and not measured boundaries. In the Destrieux atlas, for example, the precentral gyrus is listed under Frontal, the postcentral gyrus under Parietal, and the central sulcus with the paracentral and subcentral regions under Central. HCP-MMP and Schaefer list their areas by network and have no lobe colours. **Regions by lobe** gives each Destrieux region its own colour within one hue family per lobe, with gyri light and sulci dark.

Where two parcels differ in colour, a hairline of at most 0.3 mm on each side marks the border. On a user's own scan the borders are not smoothed, and colours fade into the neighbouring parcel over 1.5 mm.

### Hidden and isolated anatomy

One cortical atlas and one level of internal anatomy are shown at a time. The medial wall is hidden while internal anatomy is shown, and under **T1 MRI** so is any region without a registered scan. Hiding a cortical parcel exposes the subject's own white surface, the grey–white boundary of the reconstruction (Fig. 1f). **Isolate** shows one region alone (Fig. 1g). **Focus** keeps the selection in colour and draws the rest as a grey, see-through model at an opacity of 0.15 (Fig. 1h). For a cortical region in view, the cortex keeps its opacity and loses only its colour. **Cortex surface** draws the parcels on the pial surface, on the white surface or midway between corresponding vertices of the two.

Measurements, coordinates and maps are read at the anatomical position of a structure in every state, including the exploded view. The view is in perspective, so the scale bar is valid only at the depth of the camera's target.

### Names on the brain

**Names on the brain** labels at most 24 regions of those in sight. A region qualifies if its visible part spans at least 40 px on screen, or 18 px on a cut face, and regions are labelled from the largest down after the selected one. Two regions with the same name, such as the left and right putamen, are labelled once.

### Highlights

**Highlight** marks up to 12 regions in six colours. Highlights are the user's own marks and not data, and the key and the caption of a saved image say so. They are part of a [shared link](sharing-and-snapshots.md).

## Validation

**Table 2 | Error of the published surfaces and shading fields on CDMD.** Values are the largest over the five cortical atlas files, from `validation.json`. The bound is half a quantisation step plus the single-precision rounding error, except for position and openness, for which we set it.

| Quantity | Largest error | Bound |
| :--- | ---: | ---: |
| Vertex position (mm) | $5.04 \times 10^{-6}$ | $2 \times 10^{-5}$ |
| Normal component | $1.53 \times 10^{-5}$ | $1.54 \times 10^{-5}$ |
| Sulcal depth (mm) | $2.40 \times 10^{-4}$ | $2.42 \times 10^{-4}$ |
| Openness | $7.66 \times 10^{-6}$ | $10^{-3}$ |
| Ribbon T1 (scan intensity) | $1.26 \times 10^{-3}$ | $1.27 \times 10^{-3}$ |

Openness was recomputed for this check. Its bound applies to at least 99.5% of vertices, because a ray that starts where the pial surface touches itself can fall on either side of the contact. An error of 5% in the radius $R$ would move 78% of vertices beyond the bound, and one direction fewer 23%.

Over the ten published cortices (five atlases on two brains), smoothing displaced the parcel borders by a median of 0.07–0.15 mm (95th percentile 0.33–0.38 mm, maximum 1.53 mm). The median change in the area of a parcel was 0.02–0.10%. The largest was 3.2%, in a Julich-Brain parcel of 25 mm².

In the exploded view of CDMD, 60 of the 64 pieces of the teaching set, 74 of the 78 of NextBrain and all 23 of aseg move separately. On the template the numbers are 60, 73 and 21. On CDMD the striatum and the lateral ventricle stay joined.

We compared the colours of the 420 pairs of touching Destrieux regions on CDMD (shared border of at least 3 mm) by their OKLab distance (× 100), before lighting. Colour-vision deficiency was simulated at severity 1 after Machado et al. (2009; [doi:10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113)). The smallest distance was 5.8 for the published colours and 6.0 for **Regions by lobe** in normal vision, 1.4 and 2.9 in deuteranopia, and 0.1 and 4.3 in protanopia. The median was lower for **Regions by lobe** (15.9–16.5) than for the published colours (22.3–30.4).

## Limitations

Tissue colours, fold shading and ribbon T1 brightness do not represent measured albedo. Openness counts only the folds of a vertex's own hemisphere, and structures other than the cortex and the cerebellar lobules have no fold shading.

The scan and FreeSurfer's labels have a resolution of 1 mm. On a user's own scan, a parcel narrower than 3 mm never reaches its full colour, because its borders fade over 1.5 mm.

Left–right differences describe a single reconstruction. Boundaries can differ between sides even where the names agree, and Liu et al. (2025; [doi:10.1007/s00429-025-02989-3](https://doi.org/10.1007/s00429-025-02989-3)) found a systematic bias in surface-area asymmetry from automatic parcellation. The differences cannot establish functional dominance or a diagnosis.

## Code availability

Code
: [`brain_model/surfaces/shading.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/shading.py) (shading fields), [`brain_model/gltf/encode.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/gltf/encode.py) (encoding), [`web/src/lib/engine/render/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/render) (shading, borders), [`web/src/lib/engine/model/explode.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/model/explode.ts) (exploded view), [`web/src/lib/core/catalog/visibility.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/visibility.ts) (visibility), [`web/src/features/stage/region-names.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/stage/region-names.ts) (names), `web/src/features/inspector/morphometry.ts` (left–right comparison)

Configuration
: `appearance` and `validation.openness` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml)

Tests
: `tests/test_shading.py`, `tests/test_encode.py`, `web/src/lib/engine/render/*.test.ts`, `web/src/lib/engine/model/explode.test.ts`, `web/src/features/inspector/morphometry.test.ts`

```bash
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
