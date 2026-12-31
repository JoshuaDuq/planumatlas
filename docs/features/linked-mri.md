---
search_title: Labelled brain MRI linked to a 3D atlas
---

# Linked MRI

**Linked MRI** displays the subject's own T1-weighted (T1) magnetic resonance imaging (MRI) scan in three orthogonal planes, around a crosshair shared with the 3D cut (Fig. 1a). The planes are resampled from the conformed 1 mm scan of the FreeSurfer reconstruction, which we publish unchanged with its subcortical segmentation (aseg). Labels, maps and tracts shown on the 3D model can be drawn over the scan. The scan is neither normalised nor sharpened, and within the display window grey is proportional to T1 signal. We measured the window for each subject (level 97.45 and width 181.1 for `sub_013` of the MGH Connectome Diffusion Microstructure Dataset, CDMD). Because the scans have no common intensity scale, grey levels cannot be compared across subjects. On the [MNI template](mni-template.md), the planes show an average of 152 people's scans.

```{figure} figures/linked-mri-1-light.webp
:alt: Two copies of the Linked MRI sections panel. Each holds, below the Orthogonal views and Serial sections choice, a sagittal, a coronal and an axial T1 plane crossed by a cyan crosshair, the position sliders, the readout, the Window, Level and FA opacity sliders, the Labels choice and the Crosshair and Surface outlines switches. In the second copy Labels is set to Segmentation and grey matter, white matter, ventricles, thalami, basal ganglia, brainstem and cerebellum are tinted in their FreeSurfer colours.
:name: fig-linked-mri-1

**Three planes around one crosshair, without and with segmentation labels.** **a**, **Orthogonal views** opened on a [coronal cut at y = −10 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=-10&view=anterior), under the published window (level 97.45, width 181.1). The sagittal plane is seen from the right, the coronal plane from the front (radiological convention) and the axial plane from above (neurological convention). The crosshair is at (−1, −10, 24) mm surface RAS, between the thalami, where aseg's label is 10 (left thalamus). **b**, The same planes with **Labels** set to **Segmentation**. A labelled pixel is $0.55 \times$ grey $+ 0.45 \times$ its FreeSurfer label colour, and unlabelled pixels remain grey. Both panels show CDMD `sub_013`. Letters at the edges give the directions (R, L, A, P, S, I: right, left, anterior, posterior, superior, inferior).
```

## Data

**Table 1 | Volumes sampled by the planes.** Grids are those of CDMD. `volumes.json` gives the affine, checksums, label table and display window of the first two.

| File | Contents |
| :--- | :--- |
| `mri.volume` | `orig.mgz`, the scan conformed to $256^3$ voxels of 1 mm in 8 bits, whole and not intensity-normalised |
| `aseg.volume` | `aseg.mgz`, 39 labels, cropped to $135 \times 141 \times 152$ voxels of 1 mm |
| `tissues-*.volume` | Labels of the 3D cut ([sections and cuts](sections-and-cuts.md#data)) |
| `fa.nii.gz` | Fractional anisotropy (FA; [tracts](tracts.md#data)), CDMD only |
| `language-network.volume` | Share of the [language network](language-network.md#data) in each voxel of the grey-matter ribbon |

The source and licence of the scan are given under [internal anatomy](internal-anatomy.md#data).

## Method

### Display window

The window runs from the intensity of zero signal, $z$, to an upper limit $h$:

$$h = 2\left\lceil P_{99.9}/2 \right\rceil, \qquad \text{level} = (z + h)/2, \qquad \text{width} = h - z,$$

where $P_{99.9}$ is the 99.9th percentile of the T1 intensity in the voxels labelled by aseg.

The conversion of a scan to 8 bits maps its minimum to 0. When the scan contains negative values, zero signal therefore has a positive intensity in `orig.mgz`. We recovered it by fitting `orig.mgz` $= a\,(S - \min S)$ over the labelled voxels with intensities other than 0 and 255, where $S$ is the original scan interpolated trilinearly at each voxel, and set $z = -a \min S$. We required the 99th percentile of the fitting error to be at most one 8-bit step.

For CDMD, the minimum was −5.48, $a$ was 1.258 and the 99th percentile of the error was 0.50, which gives $z$ = 6.9 and $h$ = 188. For the MNI template, the minimum is 0, $z$ = 0 and $h$ = 256. The minimum, $a$, the error and the grey ratios under Validation are not stored in a published file.

### Sampling

Each plane is sampled at 512 × 512 points over a square of 256 mm, one at the centre of each pixel. The T1 intensity $T_1$ is interpolated trilinearly from the eight surrounding voxels and is 0 outside the grid. With level $c$ and width $w$, the grey value is

$$g = \operatorname{clamp}\bigl((T_1 - c + w/2)\,255/w,\ 0,\ 255\bigr).$$

A label is the one with the largest summed trilinear weight over the eight voxels, the rule used for cut faces ([sections and cuts](sections-and-cuts.md#method)). It equals the voxel's label at voxel centres and is always a label of one of the eight voxels.

### Labels, maps and tracts

Table 2 lists what can be drawn over the scan.

**Table 2 | Layers over the scan, from bottom to top.** Tinted pixels are $0.55\,g + 0.45 \times$ the colour of the layer.

| Layer | Source | Drawn as |
| :--- | :--- | :--- |
| **Labels** › **Segmentation** | aseg | Tint in FreeSurfer's label colours |
| **Labels** › **3D view** | Volume of the current cut | Tint in the colour of each label on the cut |
| [Segmentation agreement](segmentation-agreement.md) | aseg and NextBrain, one structure | Tint by category, in place of the two above |
| Selected region | First cut volume that labels it | Tint in the region's colour, and an outline two pixels wide drawn above the user's maps |
| Regions coloured by a function, deficit, lesion, highlight, connectivity or disorder | Volume of the surface atlas | Opaque |
| [Language network](language-network.md#display) | Its own volume | Opaque where the share is at least 10% |
| User's [maps](overlays.md) | The map | At the opacity of the map, mixed in linear light |
| FA (CDMD only) | FA map, trilinear | Viridis over 0–1, at **FA opacity** |
| [Tracts](tracts.md) | Streamlines within 2 mm of the plane | Lines one pixel wide in direction colours |

The **3D view** colours follow the volume from which the cut is labelled ([choice of labels](sections-and-cuts.md#which-labels-a-cut-samples)). With the teaching set, structures below the cortex therefore have aseg's colours. With NextBrain, the cortex has the colours of NextBrain's Desikan-Killiany parcels, whatever the surface atlas. On the cut itself these areas are drawn as solids and can have other colours. Hiding or isolating a region on the model changes the planes only through **3D view**. When the model is coloured by the T1 scan, **3D view** adds no tint and the selected region is only outlined.

The selected region is drawn from the volume of the cut if that volume labels it, otherwise from the volume of the surface atlas or of another published cut. A structure of the teaching set or a [hippocampal field](internal-anatomy.md#hippocampal-fields) is drawn from the labels that it groups. The selection is not drawn while a segmentation agreement is displayed, because the outline would hide the voxels at the border on which the segmentations differ.

### Orientation

Each plane is seen from the side from which the 3D view faces the same cut, or from the opposite side when the cut is reversed. By default the sagittal plane is seen from the right, the coronal plane from the front and the axial plane from above. The subject's right is then on the left of a coronal image and on the right of an axial image. Every plane has letters at its edges, and coronal and axial planes are marked radiological or neurological. The three planes share one scale and are cropped to the non-zero part of the scan.

### Surface outlines

**Surface outlines** draws the lines along which the white (light line) and pial (dark line) surfaces of both hemispheres cross each plane. Each line is calculated from the triangles of the surface and drawn at screen resolution, without resampling. CDMD and the MNI template use FreeSurfer's surfaces, and a [user's scan](your-scan.md) uses the surfaces fitted in the browser or those of its subject folder. The outlines are displayed by default on a user's scan, where they serve to check the surfaces.

### Serial sections

**Serial sections** shows eleven parallel sections of one plane (Fig. 2a). They are a whole number of millimetres apart and centred on the box that contains all aseg labels. On CDMD, axial sections run from −46 to +84 mm (13 mm apart), coronal sections from −79 to +61 mm (14 mm) and sagittal sections from −61 to +59 mm (12 mm). Each is cropped to the box plus 4 mm, and all share one scale. A localizer shows their positions on the sagittal plane through the centre of the box, or on the coronal plane for a sagittal series.

```{figure} figures/linked-mri-2-light.webp
:alt: Two panels. a, the Serial sections view of Linked MRI on a dark ground, headed Axial from above, 11 sections, 13 mm apart, a sagittal localizer crossed by eleven lines, then eleven axial sections from −46 to +84 mm, four to a row, the cortex tinted in Destrieux's colours and the deep structures in FreeSurfer's. b, an enlarged coronal plane in the same colours, with the left putamen, on the image's right, tinted tan and outlined in white, and the right putamen in pink.
:name: fig-linked-mri-2

**Serial sections and the colours of the 3D view on the scan.** **a**, Localizer (sagittal plane at x = −1 mm, with a line at each section) and eleven axial sections from −46 to +84 mm, 13 mm apart, for [the left putamen selected on a coronal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&region=learning:left:putamen&cut=coronal&pos=-10&view=anterior). **Labels** is set to **3D view**, with Destrieux colours in the cortex and FreeSurfer's aseg colours below it. The left putamen is tinted and outlined in the +19 mm section. **b**, Coronal plane through the centre of the putamen (y = +7 mm) with the same labels, enlarged and seen from the front (radiological convention). The selected left putamen, on the image's right, has its teaching-set colour, and the right putamen has aseg's colour. Scale bar, 20 mm. Both panels show CDMD `sub_013`. The link opens the selection and the cut, but not **Labels** or the serial view.
```

## Display

A click on a plane moves the crosshair and the 3D cut to that point and selects the smallest displayed structure that contains it. A click on the 3D model moves the crosshair to the point on its surface. The readout gives the region that the 3D view draws at the crosshair, the position, the aseg structure and label number, and the value of a displayed map or of FA. Positions are in surface RAS (right, anterior, superior) millimetres. On the MNI template they are in the [template's own millimetres](mni-template.md#its-own-coordinate-space), and each measures 0.9 mm on the scaled brain.

**Window** and **Level** also apply when the 3D model is coloured by the T1 scan, so that a tissue has the same grey on surfaces, cut faces and planes. **Save PNG** exports a plane, or the whole series with its positions and spacing, at two pixels per millimetre.

## Validation

Decoded and placed by their affines, the published scan and segmentation equal `orig.mgz` and `aseg.mgz` voxel for voxel.

On both CDMD and the MNI template, fewer than 0.5% of the labelled voxels reach the upper limit of the window. The ratio of the mean grey of the ventricles to that of white matter is within 0.1% of the ratio in the original scan. On CDMD this ratio is 0.36, and a window starting at 0 would display it as 0.39.

We compared the surface outlines with sections of the same surfaces computed with NiBabel, on 12 planes in each of two scans (FreeSurfer's `bert`, and `sub-01` of OpenNeuro `ds000117` with surfaces fitted in the browser). The calculated lines agreed to within $1.0 \times 10^{-4}$ and $9 \times 10^{-6}$ device pixel, respectively. On screen, the drawn lines were less exact and did not meet the criteria that we had set beforehand. Their mean offset from the calculated lines was 0.27–0.33 device pixel (criterion, 0.25), and 88–90% of the changed pixels were within 1.5 device pixels (criterion, 99%). Chromium displays an image of this size (275.5 CSS pixels) about one device pixel wider than its box. In a control with known lines, the scan was displaced in the same way as the lines, to within 0.13 device pixel.

## Limitations

The planes show the anatomy and segmentation of one individual at 1 mm, or on the MNI template an average that corresponds to no individual. Trilinear interpolation does not increase the resolution of the scan.

On the scan of the individual, the pallidum and the lateral thalamus have nearly the same intensity as the internal capsule and are hard to distinguish from it at any window. Their borders come from the segmentation. The [MNI template](mni-template.md) shows them better. The right hemisphere of this scan is also slightly brighter than the left. The scan is displayed without correction.

**Segmentation** always shows aseg, whatever atlas is displayed on the model. Labels from the 3D view, coloured regions and the selection have the resolution of the volume from which they are drawn (1 mm, or 0.8 mm for NextBrain). A region that no cut volume labels, such as a tract, is not outlined on the planes.

Regions are outlined from their labels but selected by their 3D solids, and the two can differ. Near a structure [drawn whole](internal-anatomy.md#structures-drawn-whole), whose surface does not follow its label, a click can select a structure other than the one outlined at that point. A click on a layer of a hippocampal field selects the field.

Agreement between two segmentations is not a measure of accuracy, because neither is a reference.

The outlines are not available on serial sections, or for a user's scan whose cortex was meshed from labels, which has no white surface. The `limitations` field of `volumes.json` describes the sampling of labels as nearest neighbour, whereas the viewer uses the largest trilinear weight.

## Code availability

Code
: [`brain_model/labels/volumes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/volumes.py) (export and window), [`brain_model/validate_volumes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/validate_volumes.py), [`web/src/lib/engine/slices/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/slices) (sampling), [`web/src/features/sections/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/sections) (display)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`sections`)

Tests
: `tests/test_volumes.py`, `web/src/lib/engine/slices/*.test.ts`, `web/src/lib/core/user-scan/section-mesh.test.ts`, `web/src/features/sections/*.test.ts`

```bash
uv run python -m brain_model.labels.volumes
uv run python -m brain_model.validate --anatomy cdmd
```
