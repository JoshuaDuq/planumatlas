---
search_title: Cortical parcellations in 3D, Destrieux, HCP-MMP, Julich-Brain and Schaefer
---

# Cortical atlases

Planum shows five published parcellations of the human cerebral cortex: Destrieux, Desikan-Killiany, HCP-MMP1.0 (Human Connectome Project multimodal parcellation), Julich-Brain 3.1 and Schaefer 2018 (Fig. 1). They are drawn on the pial surfaces of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and of the MNI152NLin2009cAsym template. FreeSurfer assigned the labels of the first two to each brain. We projected the other three, which are group atlases, from the `fsaverage` surface through FreeSurfer's spherical registration, and their boundaries are therefore estimates. When we projected FreeSurfer's own two parcellations in the same way, they agreed with the subject's labels on 94% (Desikan-Killiany) and 83–84% (Destrieux) of the cortex. We expect lower agreement for the finer group atlases. Julich-Brain leaves 24% of the subject's pial surface unmapped.

```{figure} figures/cortical-atlases-1-light.webp
:alt: Five views of the same left hemisphere from its lateral side, each coloured by a different cortical atlas: Destrieux gyri and sulci, Desikan-Killiany regions, HCP-MMP areas, Julich-Brain areas with large beige unmapped patches, and Schaefer parcels in seven network colours.
:name: fig-cortical-atlases-1

**Five cortical atlases on one pial surface.** Left hemisphere of CDMD `sub_013`, lateral view, with each atlas in its published colours. Counts are per hemisphere. **a**, [Destrieux](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0), 74 parcels. **b**, [Desikan-Killiany](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=desikan&detail=learning&view=left&hemi=left&internal=0), 34 regions. **c**, [HCP-MMP1.0](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0), 180 areas. **d**, [Julich-Brain 3.1](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=left&hemi=left&internal=0), 139 areas; beige, cortex that the atlas has not mapped (gap maps). **e**, [Schaefer 2018](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left&hemi=left&internal=0), 200 parcels in the colours of its 7-network order. All panels share one camera and one scale. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | The five parcellations.** Regions are per hemisphere.

| Atlas | Regions | Defined by | Source of the labels | Licence |
| :--- | ---: | :--- | :--- | :--- |
| Destrieux (`aparc.a2009s`) | 74 | Gyri and sulci | FreeSurfer 8.2 `recon-all` of each brain | CC0 1.0 (CDMD data) |
| Desikan-Killiany (`aparc`) | 34 | Gyri | FreeSurfer 8.2 `recon-all` of each brain | CC0 1.0 (CDMD data) |
| HCP-MMP1.0 | 180 | Multimodal MRI | Projection to `fsaverage` by Mills (2016; [doi:10.6084/m9.figshare.3498446.v2](https://doi.org/10.6084/m9.figshare.3498446.v2)) | HCP Open Access Data Use Terms; CC BY 4.0 for the projection |
| Julich-Brain 3.1 | 139 | Cytoarchitecture | Maximum-probability map on `fsaverage`, EBRAINS ([doi:10.25493/KNSN-XB4](https://doi.org/10.25493/KNSN-XB4)) | CC BY-NC-SA 4.0 |
| Schaefer 2018, 400 parcels | 200 | Resting-state functional connectivity | 7- and 17-network orders on `fsaverage`, CBIG repository | MIT |

The atlases are those of Destrieux et al. (2010), Desikan et al. (2006), Glasser et al. (2016), Amunts et al. (2020) and Schaefer et al. (2018) ([references](../reference/references.md#cortical-and-subcortical-atlases); [licences](../reference/references.md#licences)). The subject's pial surfaces have 108,347 (left) and 108,379 (right) vertices. The checksum of every annotation and registered sphere is in `data/sources.json`.

## Method

### Projection from fsaverage

FreeSurfer registers the folding pattern of each hemisphere to that of `fsaverage` on a sphere (`sphere.reg`). We gave each vertex of the subject or template the label of the nearest `fsaverage` vertex on the registered spheres, without smoothing or interpolating the labels. A projection was accepted only if it kept every label of its source in each hemisphere, which all three did on both brains.

The `fsaverage` version of HCP-MMP1.0 is itself a projection, from the `fs_LR` surface, and these labels have therefore passed through two registrations.

### FreeSurfer's labels

The subject's Destrieux and Desikan-Killiany labels are FreeSurfer's, unchanged. On the template we corrected one Destrieux label, a gyral crown that FreeSurfer had assigned to the right superior frontal sulcus ([MNI template](mni-template.md#right-superior-frontal-sulcus)). Smaller parts of other sulcal labels still lie on gyral crowns on both brains.

### Parcel surfaces

Each region is a separate mesh cut from the pial surface. A triangle whose three vertices have the same label belongs to that region. A triangle with several labels is divided into six at its edge midpoints and centroid, and each vertex receives the two pieces that touch it. Every vertex thus contributes a third of the area of each of its triangles to its own region. No vertex is moved, and the total area is conserved. The viewer then smooths the drawn borders without changing the areas it reports ([parcel borders](dissection-and-display.md#parcel-borders)).

For cut views, each region is closed into a solid between its pial and white surfaces, and the cortical voxels of the 1 mm segmentation receive the labels of the same atlas ([sections and cuts](sections-and-cuts.md)).

### Schaefer names

We label Schaefer's parcels with their names in the 17-network order, which give an anatomical location for 175 left and 170 right parcels. Colours and groups follow the 7-network order. The network in the name differs from that of the colour for 68 of the 400 parcels ([functional networks](functional-networks.md#the-17-networks)). The downloaded region table therefore gives both, the largest of the seven networks in `largest_network` and the parcel's network of the 17 in `network_17`.

## Display

**Atlas** selects the parcellation shown on the surface and on cut faces. The medial wall and Julich-Brain's gap maps and medial masks are not counted as regions. In links and published files, a region is identified as `<atlas>:<hemisphere>:<source label>`, for example `hcp-mmp:left:8`, where the source label is its index in the annotation.

The sheet of each Destrieux and Desikan-Killiany region opens with a definition and its references, in English and French (`data/region-definitions.yaml`). The Destrieux limits are those of Destrieux et al. (2010). The Desikan-Killiany limits are those of the revised protocol of Klein and Tourville (2012; [doi:10.3389/fnins.2012.00171](https://doi.org/10.3389/fnins.2012.00171)). We compared them with the regions drawn on both brains through their overlap with the Destrieux labels. Where a region covers less or more than its name says, as the posterior cingulate, the frontal pole and the orbital part of the inferior frontal gyrus do, the definition says so. The definitions of 38 of the 74 Destrieux regions and 33 of the 34 Desikan-Killiany regions end with a [connection](internal-anatomy.md#display) to another region. The regions of the other three atlases have no definition.

The search field finds regions of all five atlases by name, code or common abbreviation, and also by the words of a definition. Definitions mention neighbours and connections, so a match in one does not mean that the region is the one searched for. When no name matches, similar names are listed under **Did you mean**.

[Atlas comparison](atlas-comparison.md) gives the overlap between regions of two atlases.

## Validation

Destrieux and Desikan-Killiany labels exist both on `fsaverage` and on each brain. We projected the `fsaverage` labels as we did those of the group atlases and compared them, by pial area, with the labels that FreeSurfer gave the brain itself (Table 2).

**Table 2 | Agreement of projected labels with FreeSurfer's labels of the same brain.** Two values are left and right hemispheres. Area is the share of the cortex with the same label; Dice, the Dice overlap coefficient of each region.

| Parcellation | Brain | Area | Median Dice | Lowest Dice |
| :--- | :--- | ---: | ---: | :--- |
| Desikan-Killiany | CDMD | 94%, 94% | 0.94, 0.94 | 0.77, right entorhinal cortex |
| | Template | 95%, 95% | 0.96, 0.95 | 0.82, right banks of the superior temporal sulcus |
| Destrieux | CDMD | 84%, 83% | 0.84, 0.82 | 0.17, left subcallosal gyrus |
| | Template | 85%, 83% | 0.84, 0.83 | 0.25, left subcallosal gyrus |

## Limitations

Neither brain has HCP-MMP, Julich-Brain or Schaefer labels of its own, and we could not measure the error of these atlases directly. Table 2 shows the effect of the projection on coarser parcels. We expect it to misassign a larger share of the cortex for the 180 HCP-MMP areas and 200 Schaefer parcels of a hemisphere, and the HCP-MMP labels include the error of a second registration. FreeSurfer also uses the registered sphere to assign its own labels, and Table 2 therefore measures agreement between two estimates and not accuracy.

The boundaries of the three group atlases describe a group average on the folds of one brain. They are not the areal borders of the subject, and Schaefer's parcels do not show the subject's functional connectivity.

Julich-Brain's gap maps, the cortex that the atlas has not mapped, cover 24.3% (left) and 24.2% (right) of the subject's pial surface (Fig. 1d). The largest, `GapMap-Temporal-to-Parietal`, covers 9,870 mm² on the left and 11,823 mm² on the right.

We draw Julich-Brain from its surface maps, and its volume maps place some areas elsewhere. On the template, the atlas's own probability of hOc5 (V5/MT) is 0 at 65% of the area drawn for it on the right, whose centre is at MNI (48, −58, 7). Malikovic et al. ([2007](https://pubmed.ncbi.nlm.nih.gov/16603710/)) give (49, −70, 11), in the anterior occipital sulcus. Right PF is drawn lower than in the volume maps. The sheets of both areas state this.

Eleven areas lie over the hippocampus: area H of HCP-MMP on both sides, and Julich-Brain's CA1, CA2, CA3 and dentate gyrus on both sides and subicular complex on the right. The atlases project them onto the medial wall, and their outlines are not those of the hippocampus. For ten of them, FreeSurfer measures no thickness at more than half of the vertices. The eleventh, the left dentate gyrus, is drawn on the parahippocampal gyrus, where Julich-Brain's volume map gives it a median probability of 0 on the template. We report no surface area, function, network, territory or overlap for these eleven areas, on the published brains or on a user's own scan. Function maps and network colours still cover them.

## Code availability

Code
: [`scripts/fetch_julich_brain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_julich_brain.py), [`scripts/prepare_subject.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_subject.py) and [`brain_model/surfaces/registration.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/registration.py) (projection), [`brain_model/surfaces/geometry.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/geometry.py) (parcel surfaces), [`brain_model/surfaces/ribbons.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/ribbons.py) and [`brain_model/labels/tissue_labels.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/tissue_labels.py) (cut views), [`brain_model/layers/networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/networks.py) (Schaefer names), [`brain_model/build.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/build.py)

Configuration
: `atlases` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml)

Tests
: [`tests/test_transforms.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_transforms.py) (Table 2), [`tests/test_registration.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_registration.py), [`tests/test_geometry.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_geometry.py), [`tests/test_ribbons.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_ribbons.py), [`tests/test_tissue_labels.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_tissue_labels.py), [`tests/test_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_networks.py)

```bash
uv run python scripts/fetch_julich_brain.py --record
uv run python scripts/prepare_subject.py --anatomy cdmd
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
