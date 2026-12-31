---
search_title: Sagittal, coronal and axial brain sections in 3D
---

# Sections and cuts

The **Section** tool cuts the three-dimensional model with a sagittal, coronal, axial or oblique plane and shows the anatomy on the cut face (Fig. 1). The outlines on a cut are intersections of the plane with the subject's own pial, white-matter and structure surfaces. The labels come from published volumes, either on the subject's 1 mm FreeSurfer grid or in 0.8 mm blocks of its NextBrain segmentation, and follow the atlas, colouring and internal anatomy of the model. For `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), the Destrieux volume is identical to its FreeSurfer source, and the blocks match 96.4% of the voxels of the 0.4 mm NextBrain grid, background included. The HCP-MMP, Julich-Brain, Schaefer and Desikan-Killiany labels on a cut are surface labels that we projected into the cortical ribbon.

```{figure} figures/sections-and-cuts-1-light.webp
:alt: Six cuts through one brain. Top row, a sagittal, a coronal and an axial cut, each with NextBrain's deep labels inside the Destrieux cortical ribbon and white matter in white. Bottom row, an oblique cut, the same coronal cut with the teaching set's structures inside the same ribbon, and the coronal cut coloured by arterial territory.
:name: fig-sections-and-cuts-1

**Four plane orientations and three label volumes.** **a**, [Sagittal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=sagittal&pos=-12&view=right) at x = −12 mm, seen from the right. **b**, [Coronal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=coronal&pos=-4&view=anterior) at y = −4 mm, seen from the front (the subject's right on the image's left). **c**, [Axial cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=axial&pos=22&view=superior) at z = 22 mm, seen from above (anterior up). **d**, [Oblique cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=oblique&az=90&cam=-1.3,353.5,-185.6,-1.3,17.9,8.2,0,-0.5,-0.866) through the origin (tilt 30°, azimuth 90°), along both hippocampi, seen from above (anterior up). **e**, [The coronal cut of **b**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=-4&view=anterior) with the teaching set of internal anatomy. **f**, [The same cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&colors=territory&cut=coronal&pos=-4&view=anterior) coloured by arterial territory. In **a**–**d**, NextBrain labels fill the cut inside the Destrieux ribbon, and white matter keeps its tissue colour. Positions are surface RAS coordinates on CDMD `sub_013`. All panels share one scale, and scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Volumes and surfaces drawn on a cut.** Grids and label counts are those of CDMD. The files are in `public/models/<anatomy>/`, and `tissue-labels.json` gives the affine, label table and checksums of each volume.

| File | Contents | Grid |
| :--- | :--- | :--- |
| `tissues-destrieux.volume` | FreeSurfer `aparc.a2009s+aseg.mgz`; 185 labels | $135 \times 141 \times 152$ at 1 mm |
| `tissues-hcp-mmp.volume`, `-julich.volume`, `-schaefer.volume`, `-desikan.volume` | Surface labels projected into the ribbon; 547, 483, 587 and 257 labels | as Destrieux |
| `tissues-nextbrain.volume` | NextBrain segmentation in blocks; 482 labels | $161 \times 183 \times 161$ at 0.8 mm |
| `tissues-arterial.volume`, `-nettekoven.volume`, `-choi.volume` | [Arterial territories](arterial-territories.md), [cerebellar functions](cerebellar-functions.md) and [striatal networks](striatal-networks.md) | as Destrieux |
| `white-matter.volume` | FreeSurfer `wmparc.mgz`; 68 gyral white-matter parcels | $122 \times 94 \times 141$ at 1 mm |
| `tissue-envelopes.glb` | FreeSurfer pial and white surfaces of both hemispheres, vertices and triangles unchanged | none |
| `ribbon-<atlas>.labels` | Region of each of the 216,726 pial vertices | none |

The sources are the subject's FreeSurfer 8.2 reconstruction and its NextBrain segmentation ([internal anatomy](internal-anatomy.md); [citations](../reference/references.md#cortical-and-subcortical-atlases)).

## Method

### Label volumes

The Destrieux volume contains every label of `aparc.a2009s+aseg.mgz`, unchanged. We derived the volumes of the other four surface atlases from it in two steps:

1. Cortical voxels (11101–11199 on the left, 12101–12199 on the right) were set to unlabelled. All other tissue kept its FreeSurfer label.
2. Each of these voxels that lies inside the cortex of `ribbon.mgz` (label 3 or 42) received the label of the nearest vertex of the pial or white surface.

### NextBrain blocks

The 0.4 mm NextBrain labels were reduced to blocks of $2 \times 2 \times 2$ voxels, each given its most frequent label. Ties went to the label with fewer voxels in the whole volume. Surfaces and measurements use the 0.4 mm grid, except the surfaces of the structures [drawn whole](internal-anatomy.md#structures-drawn-whole).

### Gyral white matter

On a cut labelled by any of the five surface atlases, white matter is identified by the gyral parcels of `wmparc.mgz`. FreeSurfer assigns white matter within 5 mm of the cortex to the nearest Desikan-Killiany region, and deeper white matter belongs to no parcel. Under the pointer it is named **Cerebral white matter**, with its side. It cannot be selected, and a click on it moves the crosshair of an open [Linked MRI](linked-mri.md).

### Closed solids

A cut face is the section of closed solids of three kinds. The first are the pial and white surfaces of each hemisphere. The second are cortical parcels, each enclosed by a patch of the pial surface, the matching patch of the white surface and walls between them. The third are the structures of the displayed level of internal anatomy and the spinal cord.

A surface triangle whose corners belong to different parcels is divided along the smoothed [parcel border](dissection-and-display.md#parcel-borders). The border has the same position on the pial and white surfaces, and therefore meets the border drawn on the model. On a scan opened with **Open your scan…**, triangles are not divided. Each belongs to the parcel of most of its corners, or to the lowest label if all three differ.

Where solids overlap, structures are drawn over cortical parcels and both are drawn over the hemisphere surfaces. Among solids of one kind, the smaller is drawn over the larger.

(which-labels-a-cut-samples)=
### Choice of labels

The first of these rules that applies determines the volume from which a cut is labelled:

1. While regions are coloured by **Functions**, **Deficit**, **Lesion**, **Your highlights**, **Connectivity** or **Disorder**, the cut uses the surface atlas, because these colourings are defined on its regions.
2. Under **Arterial territories**, **Striatal networks** or **Cerebellar functions**, the cut uses the volume of that map.
3. With **Internal anatomy** set to **NextBrain**, the cut uses the NextBrain blocks.
4. Otherwise the cut uses the surface atlas.

The cortical ribbon always shows the parcels of the surface atlas (Fig. 1a–e), except under **Arterial territories**, which label it voxel by voxel (Fig. 1f). Where the sampled volume places cortex inside the white surface, the cut shows white matter.

### Label interpolation

A cortical parcel or structure that has its own solid is drawn in one colour, that of its label. Under a surface atlas, the remaining area is drawn as white matter. Under NextBrain and the three maps, it is coloured point by point from the volume, as are the structures under the three maps. Each point receives the label with the largest summed trilinear weight over the eight surrounding voxels, the rule of the ANTs genericLabel interpolation. The result equals the voxel's label at voxel centres and is always a label of one of the eight voxels.

A [hippocampal field](internal-anatomy.md#hippocampal-fields) has no label of its own, and its face shows the NextBrain layers that it groups. The face of a structure [drawn whole](internal-anatomy.md#structures-drawn-whole) is the section of its drawn surface. Voxels of its label outside that surface are still coloured where the cut is sampled from the volume.

### Plane geometry

Positions are in FreeSurfer surface RAS coordinates (right, anterior, superior) in millimetres. On the [MNI template](mni-template.md#its-own-coordinate-space) they are displayed and entered in MNI152NLin2009cAsym millimetres. The normal $\mathbf{n}$ points right for a sagittal plane, anterior for a coronal plane and superior for an axial plane. For an oblique plane with tilt $t \in [0°, 90°]$ and azimuth $a \in [-180°, 180°]$,

$$\mathbf{n} = (\sin t \cos a,\ \sin t \sin a,\ \cos t).$$

A cut at offset $d$ removes the half-space $\mathbf{n} \cdot \mathbf{x} > d$, or the other half with **Reverse side**.

## Display

A cut opens through the selected region or, without a selection, midway between the two thalami, and the camera turns to face it. Its colours follow **Colour**. Under the Yeo networks, a cut gives each parcel the colour of its dominant network, whereas the surface is coloured vertex by vertex ([functional networks](functional-networks.md)). Under **Striatal networks** and **Cerebellar functions**, only the labels of the map are coloured and other anatomy keeps its tissue colour. Drawn [tracts](tracts.md) within 2 mm of the plane are projected onto the face.

With **Colour** set to **Tissue**, the T1-weighted (T1) magnetic resonance imaging (MRI) scan modulates the brightness of the face by up to 50% in either direction, linearly between intensities of 85 and 180. Under every colouring, the face is also shaded in slight relief along the T1 gradient. For the scan itself in the same planes, see [Linked MRI](linked-mri.md).

## Validation

Decoded and placed by its affine, the Destrieux volume equals `aparc.a2009s+aseg.mgz` voxel for voxel. On CDMD, each ribbon projection covered 181,550 voxels on the left and 179,697 on the right, including unlabelled cortex (the medial wall and Julich-Brain's gap maps). The 47 left and 69 right cortical voxels outside the ribbon remained unlabelled. In the NextBrain blocks, 110,374 ties were resolved by the rule above.

The published pial and white surfaces reproduce the FreeSurfer vertices to within $3.7 \times 10^{-6}$ mm. On CDMD, smoothing displaced the surfaces of 375 structure solids (32 from FreeSurfer's aseg, 235 from NextBrain and 108 from the teaching set) by at most 0.60 mm, and no voxel centre changed side. The other 12, drawn whole, are assessed under [internal anatomy](internal-anatomy.md#validation).

Across the ten published cortices (five atlases on each of two anatomies), smoothing moved the parcel borders on the white surface by a median of 0.02–0.05 mm from the midpoints of the triangle edges. The 95th percentile was 0.20–0.24 mm and the maximum 1.04 mm.

## Limitations

The labels of a cut have a resolution of 1 mm, or 0.8 mm for NextBrain, and thin structures are therefore coarser on a cut than on their surfaces. On CDMD, 31 NextBrain labels are the most frequent label of no block and appear on no cut. Voxel boundaries need not coincide with the cortical surfaces.

The HCP-MMP, Julich-Brain, Schaefer and Desikan-Killiany volumes are projections of surface labels and should not be used as volumetric atlases. Julich-Brain gap maps and the medial wall are unlabelled on a cut. A cut cannot show a different cortical atlas from the surface. [Atlas comparison](atlas-comparison.md) lists how the regions of two atlases overlap.

With NextBrain or a subcortical map, the cortical parcels and the deep labels come from different segmentations. At their boundary, a thin strip of what the volume labels as cortex is drawn as white matter. The face of a structure [drawn whole](internal-anatomy.md#structures-drawn-whole) excludes part of its label and can overlap its neighbours.

The T1 modulation and the relief are illustrative and do not represent optical or histological properties.

## Code availability

Code
: [`brain_model/labels/tissue_labels.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/tissue_labels.py), [`brain_model/labels/volumes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/volumes.py), [`brain_model/labels/white_matter.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/white_matter.py), [`brain_model/labels/nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/nextbrain.py), [`brain_model/surfaces/solids.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/solids.py), [`brain_model/surfaces/ribbons.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/ribbons.py), [`web/src/lib/engine/tissues/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/tissues), [`web/src/lib/engine/slices/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/slices)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`nextbrain`, `appearance.intensity`)

Tests
: `tests/test_tissue_labels.py`, `tests/test_volumes.py`, `tests/test_white_matter.py`, `tests/test_solids.py`, `tests/test_ribbons.py`, `tests/test_nextbrain.py`, `web/src/lib/engine/tissues/*.test.ts`, `web/src/lib/core/catalog/cut-labels.test.ts`

```bash
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
