---
search_title: Yeo and Cole-Anticevic resting-state networks in 3D
---

# Functional networks

Planum colours the cortex by three published partitions into resting-state networks. Yeo et al. (2011; [doi:10.1152/jn.00338.2011](https://doi.org/10.1152/jn.00338.2011)) divided it into seven networks and, separately, into 17. The Cole-Anticevic Brain-wide Network Partition (CAB-NP; Ji et al., 2019; [doi:10.1016/j.neuroimage.2018.10.006](https://doi.org/10.1016/j.neuroimage.2018.10.006)) has twelve. We transferred Yeo's networks to `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) through the 400 parcels of Schaefer et al. (2018), and CAB-NP through the areas of the HCP-MMP1.0 parcellation (Figs. 1 and 2). Because Yeo's networks are drawn from Schaefer's parcels, 13.2% of the cortical area is in a different network from that of Yeo et al.'s own map of the seven, and 19.7% for the 17. All three partitions describe groups of people, and none was measured in the subject.

```{figure} figures/functional-networks-1-light.webp
:alt: Four views of the left hemisphere of the CDMD brain. Top row, the lateral surface coloured by Yeo's seven networks and by CAB-NP's twelve networks, each above its key. Bottom row, the medial surface in the same two colourings.
:name: fig-functional-networks-1

**Yeo's seven networks and the twelve networks of CAB-NP.** **a**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&colors=network) on the lateral surface of the left hemisphere. **b**, [CAB-NP](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&colors=cab-np) in the same view. **c**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&colors=network) on the medial surface. **d**, [CAB-NP](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&colors=cab-np) in the same view. The cortex is divided into HCP-MMP1.0 areas in all panels. Yeo's networks cross the borders of these areas, whereas each area belongs to one CAB-NP network. Colours are the published network colours, and the medial wall, which belongs to no network, has its tissue colour. All panels show CDMD `sub_013` at one scale. Scale bars are valid at the depth of the camera's target.
```

```{figure} figures/functional-networks-2-light.webp
:alt: Four views of the left hemisphere of the CDMD brain with the Schaefer atlas. Top row, the lateral surface coloured by Yeo's seven networks and by Yeo's 17 networks, each above its key. Bottom row, the medial surface in the same two colourings. The 17-network colouring divides the visual, somatomotor and default regions in two or three, and colours the superior temporal sulcus blue.
:name: fig-functional-networks-2

**Schaefer's parcels coloured by Yeo's seven and 17 networks.** **a**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left&hemi=left&internal=0&colors=network) on the lateral surface of the left hemisphere. **b**, [Yeo 17](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left&hemi=left&internal=0&colors=network-17) in the same view. **c**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=right&hemi=left&internal=0&colors=network) on the medial surface. **d**, [Yeo 17](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=right&hemi=left&internal=0&colors=network-17) in the same view. Both colourings use the same 200 parcels of the hemisphere. The parcels of the temporal parietal network (blue, **b**) belong to the default mode, salience / ventral attention or somatomotor network in **a**. Colours are the published network colours. All panels show CDMD `sub_013` at one scale. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Source partitions.**

| Partition | Content | Licence |
| :--- | :--- | :--- |
| Yeo 7 and Yeo 17 | Networks estimated from the resting-state functional connectivity of 1,000 subjects, in the form of labels on the 400 parcels of Schaefer et al. (2018; [doi:10.1093/cercor/bhx179](https://doi.org/10.1093/cercor/bhx179)) on `fsaverage` (ThomasYeoLab/CBIG) | MIT |
| CAB-NP v1.1.6 | Networks estimated from the resting-state connectivity of participants of the Human Connectome Project (HCP), assigned to the 360 areas of its multimodal parcellation, HCP-MMP1.0 (ColeLab/ColeAnticevicNetPartition, commit `e4ea9fd`) | Non-commercial (Rutgers University and Yale University) |

CAB-NP also covers subcortical structures, which we did not use. The 17 networks have the names and colours distributed by CBIG and FreeSurfer, except that CBIG's "Control" networks are called frontoparietal control, as in the partition into seven.

The network of each vertex is published in the attribute `_NETWORK` of the cortical meshes (Yeo 7) and in `networks-17-<atlas>.field` (Yeo 17). The shares of each region are in `manifest.json` and `networks-17.json`, and the CAB-NP assignments are in `cab-np.json`.

## Method

### Transfer to the subject

Each cortical vertex of the subject received the Schaefer parcel of the nearest `fsaverage` vertex on the registered sphere (`sphere.reg`), without smoothing. All 400 parcels are present on CDMD. A vertex then takes the Yeo network of its parcel, and the medial wall takes none. The network of a vertex does not depend on the cortical atlas on display. Where an atlas's mesh has additional vertices along the borders of its regions, each takes the most frequent network among the original vertices next to it. The same procedure was applied to the [MNI template](mni-template.md).

### The 17 networks

Schaefer et al. published the same 400 parcels in two orders, one for each of Yeo's partitions. We paired the two orders on `fsaverage` and gave each vertex the 17-network assignment of the parcel it already had, without a second registration (Table 2).

The 17 networks are not a subdivision of the seven, although Yeo et al. (2011) describe them as fractionating the seven. Of the 400 parcels, 52 belong to a 17-network named after a different member of the seven. Nine visual parcels, for example, are in dorsal attention A, and nine of the 17 parcels of salience / ventral attention B are in frontoparietal control in the partition into seven. Another 16 parcels form the temporal parietal network, which is named after none of the seven. Ten of these are default mode, four are salience / ventral attention and two are somatomotor. A region's shares of the 17 networks therefore cannot be summed to its shares of the seven.

**Table 2 | Yeo's 17 networks.** Keys are those of the published files. Parcels are counted over both hemispheres, and shares are percentages of the assigned cortical vertices of CDMD (99,136 left, 99,356 right).

| No. | Network | Key | Parcels | Share of vertices |
| ---: | :--- | :--- | ---: | ---: |
| 1 | Visual central | `VisCent` | 24 | 9.6% |
| 2 | Visual peripheral | `VisPeri` | 23 | 6.9% |
| 3 | Somatomotor A | `SomMotA` | 39 | 7.9% |
| 4 | Somatomotor B | `SomMotB` | 31 | 6.1% |
| 5 | Dorsal attention A | `DorsAttnA` | 27 | 7.2% |
| 6 | Dorsal attention B | `DorsAttnB` | 25 | 5.2% |
| 7 | Salience / ventral attention A | `SalVentAttnA` | 34 | 6.6% |
| 8 | Salience / ventral attention B | `SalVentAttnB` | 17 | 4.2% |
| 9 | Limbic A | `LimbicA` | 13 | 4.5% |
| 10 | Limbic B | `LimbicB` | 11 | 3.5% |
| 11 | Frontoparietal control C | `ContC` | 12 | 1.9% |
| 12 | Frontoparietal control A | `ContA` | 24 | 5.7% |
| 13 | Frontoparietal control B | `ContB` | 25 | 6.7% |
| 14 | Temporal parietal | `TempPar` | 16 | 3.8% |
| 15 | Default mode C | `DefaultC` | 13 | 3.0% |
| 16 | Default mode A | `DefaultA` | 34 | 8.7% |
| 17 | Default mode B | `DefaultB` | 32 | 8.5% |

### CAB-NP

CAB-NP assigns each of the 180 HCP-MMP areas of a hemisphere to one network. We matched the areas by name and hemisphere and gave each whole area its network. Thirteen areas have different networks in the two hemispheres. Area 44, for example, belongs to the language network on the left and to the frontoparietal network on the right.

### Networks of a region

For each region of a cortical atlas, we counted the vertices in each of Yeo's networks and divided by the number of vertices that have a network. A region may therefore belong to several networks, and the one with the largest share is its dominant network. NextBrain's cortical regions have no surface, and each of their voxels takes the network of the nearest pial or white vertex. Shares are fractions of vertices or voxels and not of surface area.

### Comparison of network maps

**Compare network maps** measures the overlap between any two of the three partitions over one or both hemispheres. It uses the pial areas shared by Schaefer's parcels and HCP-MMP areas ([atlas comparison](atlas-comparison.md#method)), summed by pair of networks. For each pair, the viewer gives the common area as a percentage of each network, and the Dice coefficient ([Dice, 1945](https://doi.org/10.2307/1932409)), which is twice the common area divided by the sum of the two areas. Surface without a network is a separate category and remains in the denominators. The areas can be exported in mm².

## Display

**Colour** offers **Yeo 7 networks**, **Yeo 17 networks** and **CAB-NP networks**. Yeo's networks can be shown with any cortical atlas, and CAB-NP only with HCP-MMP. The region sheet lists the networks that make up at least 5% of a region. The left superior temporal gyrus of the Desikan-Killiany atlas, for example, is 43% default mode and 34% somatomotor in the partition into seven. In the partition into 17, it is 34% somatomotor B, 29% temporal parietal, 22% default mode B and 11% limbic A.

On a cut face, a cortical region has the colour of its dominant network alone. Under **Yeo 7 networks**, the striatum is coloured voxel by voxel ([striatal networks](striatal-networks.md#display)). The striatal map, the [correlation matrix](functional-connectivity.md#network-matrix) and the [coordinate report](published-coordinates.md) use the seven networks only.

Schaefer's parcels are labelled with their 17-network names. For the 68 parcels described above, the name and the colour under **Yeo 7 networks** therefore disagree. The parcel `7Networks_LH_Vis_31`, for example, is labelled "Dorsal attention A, superior parietal lobule 2" and coloured as visual.

## Validation

We compared the networks drawn from Schaefer's parcels with the vertex maps of Yeo et al. that FreeSurfer distributes on `fsaverage` (`?h.Yeo2011_7Networks_N1000.annot` and `?h.Yeo2011_17Networks_N1000.annot`). Over the `fsaverage` white-surface area that has a network in both maps, the two differ in 13.2% for the seven networks and 19.7% for the 17. Among the seven, frontoparietal control agrees least (Dice, 0.77). Among the 17, frontoparietal control A and salience / ventral attention B agree least (0.64 each). In 16 of the 400 parcels, less than half of the area lies in the parcel's own network on Yeo et al.'s map of seven. These values are not stored in a published file.

## Limitations

The partitions describe the resting-state connectivity of groups. They were aligned to the subject by cortical folding, and no functional data of the subject were used.

Yeo's networks have the borders of Schaefer's parcels, and CAB-NP networks those of HCP-MMP areas. Neither shows a network border that crosses one of these parcels.

Several published colours of the 17 networks are difficult to distinguish. Somatomotor A and frontoparietal control C, dorsal attention A and limbic B, and visual peripheral and default mode B differ by an OKLab distance (× 100) of only 6.6, 7.2 and 10.3, against 21.1 for the closest pair among the seven.

Any use of `cab-np.json` is subject to the non-commercial licence of CAB-NP and to the terms of HCP-MMP ([references](../reference/references.md)).

## Code availability

Code
: [`scripts/prepare_subject.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_subject.py) (transfer from `fsaverage`), [`brain_model/layers/networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/networks.py), [`brain_model/layers/networks_17.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/networks_17.py), [`brain_model/layers/cab_np.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cab_np.py), [`brain_model/labels/nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/nextbrain.py) (NextBrain regions)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml); sources and checksums in `data/sources.json`

Tests
: [`tests/test_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_networks.py), [`tests/test_networks_17.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_networks_17.py), [`tests/test_cab_np.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_cab_np.py)

```bash
uv run python scripts/prepare_subject.py --anatomy cdmd
uv run python -m brain_model.build --anatomy cdmd
```
