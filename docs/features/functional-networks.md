# Functional networks

The cortex can be coloured by three published partitions into group resting-state networks. The seven networks of Yeo et al. (2011) are carried per vertex from the 400-parcel annotation of Schaefer et al. (2018), so they cross the borders of every cortical atlas (Fig. 1a,c). Yeo's 17 networks are carried per vertex from the same parcels in their 17-network order (Fig. 2). They are a second clustering of the same data and not a strict subdivision of the seven. Yeo et al. (2011) describe the 17 as fractionating the seven, yet 68 of the 400 parcels lie in a 17-network named after another of the seven or after none. The twelve networks of the Cole-Anticevic Brain-wide Network Partition (CAB-NP; Ji et al. 2019) are carried per area of HCP-MMP1.0 (Human Connectome Project multi-modal parcellation), so their borders are HCP-MMP's (Fig. 1b,d). All three reach this brain, sub_013 of the MGH Connectome Diffusion Microstructure Dataset (CDMD), through surface registration, and the published fields equal a rebuild exactly ([Validation](#validation)). None is this brain's measured function.

```{figure} figures/functional-networks-1-light.webp
:alt: Four views of the left hemisphere of the CDMD brain. Top row, the lateral surface coloured by Yeo's seven networks and by CAB-NP's twelve networks, each above its key. Bottom row, the medial surface in the same two colourings.
:name: fig-functional-networks-1

**Yeo's seven networks as a per-vertex field and CAB-NP's twelve as whole HCP-MMP areas.** **a**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&colors=network) on the lateral surface of the left hemisphere. **b**, [CAB-NP](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&hemi=left&internal=0&colors=cab-np) in the same view. **c**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&colors=network) on the medial surface. **d**, [CAB-NP](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=right&hemi=left&internal=0&colors=cab-np) in the same view. All panels use the HCP-MMP1.0 atlas, with **Colour** set to **Yeo 7 networks** (**a**, **c**) or **CAB-NP networks** (**b**, **d**), the left hemisphere alone and the internal anatomy hidden. Colours are the published network colours (Yeo et al. 2011; CAB-NP label key v1.1.6), as in the keys. In **c** and **d** the medial wall carries no network and shows its tissue colour. All panels show CDMD `sub_013` at one scale, and scale bars are valid at the depth of the camera's target.
```

```{figure} figures/functional-networks-2-light.webp
:alt: Four views of the left hemisphere of the CDMD brain with the Schaefer atlas. Top row, the lateral surface coloured by Yeo's seven networks and by Yeo's 17 networks, each above its key. Bottom row, the medial surface in the same two colourings. The 17-network colouring divides the visual, somatomotor and default regions in two or three, and colours the superior temporal sulcus blue.
:name: fig-functional-networks-2

**The same Schaefer parcels under Yeo's seven and Yeo's 17 networks.** **a**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left&hemi=left&internal=0&colors=network) on the lateral surface of the left hemisphere. **b**, [Yeo 17](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left&hemi=left&internal=0&colors=network-17) in the same view. **c**, [Yeo 7](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=right&hemi=left&internal=0&colors=network) on the medial surface. **d**, [Yeo 17](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=right&hemi=left&internal=0&colors=network-17) in the same view. All panels use the Schaefer 2018 atlas, with **Colour** set to **Yeo 7 networks** (**a**, **c**) or **Yeo 17 networks** (**b**, **d**), the left hemisphere alone and the internal anatomy hidden. Both colourings follow the same 200 parcels of the hemisphere. Temporal parietal (blue, **b**) is named after none of the seven: its parcels are default mode, salience / ventral attention or somatomotor in **a**. Colours are the published network colours (Yeo et al. 2011), as in the keys. All panels show CDMD `sub_013` at one scale, and scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Source | Form in the repository | Licence |
| :--- | :--- | :--- | :--- |
| Yeo 7 | `lh/rh.Schaefer2018_400Parcels_7Networks_order.annot` and the matching 17-network annotations on `fsaverage` (163,842 vertices per hemisphere), ThomasYeoLab/CBIG | `data/fsaverage/label/`, pinned by URL and sha256 in `data/sources.json` | MIT |
| Yeo 7 on CDMD | The 7-network annotations after registered-sphere transfer (108,347 left and 108,379 right vertices) | `data/cdmd/label/`, recorded in `data/sources.json` | MIT |
| Yeo 17 | `lh/rh.Schaefer2018_400Parcels_17Networks_order.annot` on `fsaverage`, the same 400 parcels in their 17-network order, ThomasYeoLab/CBIG | `data/fsaverage/label/`, pinned by URL and sha256 in `data/sources.json` | MIT |
| CAB-NP v1.1.6 | `CortexSubcortex_ColeAnticevic_NetPartition_wSubcorGSR_parcels_LR_LabelKey.txt` and `LICENSE`, ColeLab/ColeAnticevicNetPartition commit `e4ea9fd` | `data/cab-np/`, pinned in `data/sources.json` | Non-commercial (Rutgers University and Yale University) |

Schaefer parcel names carry the Yeo network in their third underscore-separated field (`7Networks_LH_Default_pCunPCC_11`). Parcel colours are the published Yeo colours jittered per parcel. CAB-NP assigns each of HCP-MMP1.0's 180 areas per hemisphere to one of 12 networks (Ji et al. 2019). Its subcortical assignments are not used.

The 17-network parcel names carry the network in the same field (`17Networks_LH_DefaultA_PFCd_1`). The 17 colours are those of FreeSurfer's `Yeo2011_17Networks_ColorLUT.txt`, by network number, and the names follow CBIG's `17NetworksOrderedNames.csv` (`Yeo2011_fcMRI_clustering/1000subjects_reference`), with each of the seven named as it is elsewhere in the app: CBIG's "Control C" is Frontoparietal control C. Both tables are transcribed in `brain_model/layers/networks_17.py`. Neither file is in the repository: the annotation, which is pinned, is checked against the transcribed colours parcel by parcel. FreeSurfer's wiki listing of the table prints network 9 (Limbic A) as 200, 248, 164; the pinned annotation's left Limbic A parcels have red 220, as transcribed.

## Method

### Transfer to the subject
`transfer_annotation` (`scripts/prepare_subject.py`) gave each CDMD vertex the label of the nearest `fsaverage` vertex in `sphere.reg` space, without smoothing. It fails if the set of labels changes. In each hemisphere it checked 512 evenly spaced vertices (`annotation_projection.verify_samples`) against a brute-force nearest-vertex search. All 201 labels of each hemisphere, the 200 parcels and the medial wall, reached CDMD (`labels_preserved` in `data/cdmd/network-registration.json`).

### Palette check
`read_networks` (`brain_model/build.py`) passed the subject annotation to `networks.verify_palette`. Every parcel colour must lie within `networks.maximum_color_jitter` = 12 per red, green and blue (RGB) channel of its network's published colour. The build fails otherwise. The widest jitter in both hemispheres, on `fsaverage` and on CDMD, is 8.

| Network | Key | Published RGB |
| :--- | :--- | ---: |
| Visual | `Vis` | 120, 18, 134 |
| Somatomotor | `SomMot` | 70, 130, 180 |
| Dorsal attention | `DorsAttn` | 0, 118, 14 |
| Salience / ventral attention | `SalVentAttn` | 196, 58, 250 |
| Limbic | `Limbic` | 220, 248, 164 |
| Frontoparietal control | `Cont` | 230, 148, 34 |
| Default mode | `Default` | 205, 62, 78 |

### Parcel to network index
`networks.network_of` read each parcel's network from the third name field. It raises on an unknown network or a truncated name. `network_indices` mapped each vertex to 1–7 in the order of the table above, and to 0 (`NONE`) for the medial wall and label −1. The index is the stored value and is part of the model's contract.

### Per-vertex field
`build_cortex` ran once per cortical atlas (Destrieux, Desikan-Killiany, HCP-MMP1.0, Julich-Brain, Schaefer). `partition_vertex_labels` (`brain_model/surfaces/geometry.py`) carried the integer index onto the partitioned mesh. Source vertices kept their value. A vertex added on a region border took the majority of its edge's two ends or its face's three corners. A tie went to the lower value. The field was never averaged. It was written to each glTF region as `_NETWORK` (`uint8`; 0 unassigned). The source vertices carry the same index under every atlas, so the network borders do not follow the area borders (Fig. 1a).

### Region composition
For each cortical region, `networks.composition` counted its source vertices per network, excluded unassigned vertices from the denominator and stored the shares, largest first, as `networks` in `manifest.json`. No minimum was applied at build. NextBrain cortical regions have no surface. `cortical_network_compositions` (`brain_model/labels/nextbrain.py`) gave each of their voxels the network of the nearest pial or white vertex (k-d tree over both surfaces) after the same palette check, and composed shares over voxels.

### The 17 networks
`brain_model/layers/networks_17.py` gives each vertex the 17-network of the Schaefer parcel it already carries. Nothing is registered again.

1. `networks.seventeen_network_names` paired the 7- and 17-network orders on `fsaverage` and fails unless the pairing is one to one. `verify_palette` held each 17-network parcel's colour to within `networks.maximum_color_jitter` = 12 of its network's published colour. The widest jitter is 8.
2. `network_indices` read each subject vertex's parcel from the transferred 7-network annotation, took the paired 17-network parcel's network from the third field of its name, and stored Yeo et al.'s number of that network, 1 to 17, with 0 for the medial wall and label −1. It fails on a parcel without a pair, an unknown network, or a parcel that only one order counts as cortex.
3. `measure` partitioned each hemisphere's pial surface by each atlas's annotation, as the cortex meshes are built, and carried the number onto the added vertices with `partition_vertex_labels`: a majority, a tie to the lower value, never an average. The bytes were written to `networks-17-<atlas>.field`, region by region in the manifest's order and each region's in its mesh's vertex order, as [cortical thickness](cortical-thickness.md) is published.
4. `counts` counted each region's source vertices per network, unassigned vertices left out, and wrote them to `networks-17.json`, most first. NextBrain cortical regions are counted over their voxels, each voxel taking the network of its nearest pial or white vertex, as for the seven (`nextbrain.cortical_voxel_vertices`). The viewer divides each count by the region's total, so the shares equal those `networks.composition` would give.

The cortex meshes carry Yeo 7 as a vertex attribute. The 17 networks are a file of their own, read through a texture by vertex index as [cortical thickness](cortical-thickness.md) is, so the cortex gains no vertex attribute and still links with 13 of WebGL 2's 16. They download only when their colouring is chosen.

| No. | Network | Key | Published RGB | Parcels | Vertices on CDMD |
| ---: | :--- | :--- | ---: | ---: | ---: |
| 1 | Visual central | `VisCent` | 120, 18, 134 | 24 | 19,090 (9.6%) |
| 2 | Visual peripheral | `VisPeri` | 255, 0, 0 | 23 | 13,742 (6.9%) |
| 3 | Somatomotor A | `SomMotA` | 70, 130, 180 | 39 | 15,639 (7.9%) |
| 4 | Somatomotor B | `SomMotB` | 42, 204, 164 | 31 | 12,166 (6.1%) |
| 5 | Dorsal attention A | `DorsAttnA` | 74, 155, 60 | 27 | 14,225 (7.2%) |
| 6 | Dorsal attention B | `DorsAttnB` | 0, 118, 14 | 25 | 10,351 (5.2%) |
| 7 | Salience / ventral attention A | `SalVentAttnA` | 196, 58, 250 | 34 | 13,114 (6.6%) |
| 8 | Salience / ventral attention B | `SalVentAttnB` | 255, 152, 213 | 17 | 8,313 (4.2%) |
| 9 | Limbic A | `LimbicA` | 220, 248, 164 | 13 | 8,903 (4.5%) |
| 10 | Limbic B | `LimbicB` | 122, 135, 50 | 11 | 6,939 (3.5%) |
| 11 | Frontoparietal control C | `ContC` | 119, 140, 176 | 12 | 3,767 (1.9%) |
| 12 | Frontoparietal control A | `ContA` | 230, 148, 34 | 24 | 11,394 (5.7%) |
| 13 | Frontoparietal control B | `ContB` | 135, 50, 74 | 25 | 13,274 (6.7%) |
| 14 | Temporal parietal | `TempPar` | 12, 48, 255 | 16 | 7,525 (3.8%) |
| 15 | Default mode C | `DefaultC` | 0, 0, 130 | 13 | 5,954 (3.0%) |
| 16 | Default mode A | `DefaultA` | 255, 255, 0 | 34 | 17,225 (8.7%) |
| 17 | Default mode B | `DefaultB` | 205, 62, 78 | 32 | 16,871 (8.5%) |

Parcels are of both hemispheres. Vertices are the assigned source vertices of CDMD, 99,136 left and 99,356 right, the same vertices the seven networks are assigned on.

The 17 are not parts of the seven. Of the 400 parcels, 52 lie in a 17-network named after a 7-network other than their own: nine Visual parcels are in Dorsal attention A, and nine of the 17 parcels of Salience / ventral attention B are Frontoparietal control in the seven. The 16 parcels of Temporal parietal, which is named after none of the seven, are Default mode (10), Salience / ventral attention (4) and Somatomotor (2). `pairing_record` counts both, and the manifest publishes them as `networks_17.pairing`.

### CAB-NP assignment
1. `cab_np.read_label_key` kept the rows whose label ends in `-Ctx` and keyed each by hemisphere and Glasser name (e.g. `left`, `L_V1_ROI`). It fails if a name is filed under the other hemisphere or assigned twice, if a network key has two names or colours, if either hemisphere has other than 180 areas, or if network keys do not run from 1 without gaps. The key holds twelve networks, in key order: Visual1, Visual2, Somatomotor, Cingulo-Opercular, Dorsal-Attention, Language, Frontoparietal, Auditory, Default, Posterior-Multimodal, Ventral-Multimodal, Orbito-Affective. Each keeps its key colour (Default 255, 0, 0).
2. `cab_np.assign` gave every published HCP-MMP cortical region the network of its area name and hemisphere. It fails on an area missing from either side. Hemispheres were assigned separately, so the 13 areas assigned differently on each side keep that difference (e.g. area 44: Language left, Frontoparietal right).
3. `cab_np.export` wrote `cab-np.json` (360 area-to-network assignments) and copied the licence and label key unchanged to `public/models/licenses/CAB-NP.txt` and `CAB-NP-LabelKey.txt`, as the licence requires.

Each area takes one network, so every network border lies on an HCP-MMP area border (Fig. 1b).

## Display

The three colourings are options of the masthead's **Colour** list: **Yeo 7 networks** (URL `colors=network`), **Yeo 17 networks** (`colors=network-17`) and **CAB-NP networks** (`colors=cab-np`).

Yeo 7 is drawn from the per-vertex field. `networkPalette` (`web/src/lib/engine/render/network-colors.ts`) builds a palette texture with one four-channel texel per `_NETWORK` index, and the vertex stage of the cortex material (`web/src/lib/engine/render/materials.ts`) looks up each vertex's colour by its index. The fourth channel is 1 only where a network exists: texel 0 and every texel past the palette hold four zeros. Colours, not indices, are interpolated across a triangle, so a Visual–Default border blends two colours instead of sweeping through five intermediate indices. The cortex material mixes the colour in by `networkMix`, set to 1 only under Yeo 7 while no paint is drawn and the region is not a ghost. A vertex in no network, as on the medial wall, shows the tissue colour of its region (Fig. 1c).

Yeo 17 is drawn from its file. Choosing the colouring downloads `networks-17-<atlas>.field` for the atlas on screen (37 to 60 kB gzipped on CDMD) and `networks-17.json` (14 kB gzipped), and another atlas chosen while it is shown downloads its own file before it is drawn. `attachNetworks17` (`web/src/lib/engine/model/networks-17.ts`) gives each mesh its bytes as a small texture, refusing a file that does not cover the cortex or holds a number past the published networks. The vertex stage reads each vertex's byte by its index (`gl_VertexID`), looks its colour up in a palette built as Yeo 7's is, and the fragment stage mixes it in as it mixes Yeo 7's, so a vertex in no network keeps its tissue colour and a border blends the two colours that meet. The stage key lists the 17 networks in Yeo et al.'s order and says they are not a subdivision of the seven (Fig. 2b). Its **Correlation matrix** is not offered: that figure is sorted by the seven.

The Schaefer atlas names each parcel by its 17-network name and groups it by its 7-network. Under Yeo 17 the name and the colour agree, and the **Anatomy** list groups the parcels by their 17-network, as it groups HCP-MMP's areas by CAB-NP network under that colouring (`labelIn`, `web/src/lib/core/catalog/catalog.ts`). Under Yeo 7 name and colour differ for the 68 parcels above: `7Networks_LH_Vis_31` is "Dorsal attention A, superior parietal lobule 2", grouped and coloured as Visual.

CAB-NP is not a vertex field. `drawLayers` (`web/src/lib/engine/model/visibility.ts`) gives each HCP-MMP region its network's colour, and the medial wall, which has no area, keeps its tissue colour (Fig. 1d). Choosing the colouring switches the atlas to HCP-MMP1.0 (`requiredAtlas`), and `setSurfaceColor('cab-np')` throws on any other atlas. `validateCabNp` rejects an assignment to an unknown region or network and a network without a colour or name.

A cut face samples one label per parcel. Under Yeo 7 or Yeo 17 a parcel is painted with its dominant network (`dominantNetwork`, largest share ≥ 5%), read for Yeo 17 from `networks-17.json`. A parcel split between networks is therefore one colour on the cut and several on the surface, and the cut status line says so. Regions without a network (nuclei, white matter, medial wall) keep their tissue colour. Under Yeo 7 the striatum is coloured voxel by voxel instead ([striatal networks](striatal-networks.md#display)). Under Yeo 17 it keeps its tissue colour: the Choi volume carried here is the seven-network one.

The region detail (**Network**, whose closed line gives the largest share) lists Yeo shares ≥ 5% (`MINIMUM_SHARE`), without renormalisation, with the counting basis (vertices or voxels). Opened, it downloads `networks-17.json` and lists the region's shares of the 17 networks the same way. The left superior temporal gyrus (Desikan-Killiany) is Default mode 43% and Somatomotor 34% in the seven, and Somatomotor B 34%, Temporal parietal 29%, Default mode B 22% and Limbic A 11% in the 17. For an HCP-MMP area it adds its CAB-NP network. With a network colouring shown, the pointer names the network of a region that lies whole in one.

### Compare network maps

In **Anatomy**, colour the cortex by Yeo 7, Yeo 17 or CAB-NP. **Compare network maps** in the stage key opens a whole-surface comparison on that anatomy. The painted map is map A. Map B starts on the independently derived map: Yeo 7 against CAB-NP, CAB-NP against either Yeo map. Choose either direction for any pair of maps, then choose both hemispheres or one side. Both hemispheres pool areas before any division.

Each map uses the [original pial areas](atlas-comparison.md#method) in `atlas-comparison-hcp-mmp-schaefer.json`. The viewer verifies the file checksum and the area totals for every label. It requires one assignment per cortical parcel. Schaefer names in both orderings must agree with the assignments in `manifest.json` and `networks-17.json`. CAB-NP comes from `cab-np.json`. Between the Yeo maps each Schaefer parcel contributes its entire area once. Against CAB-NP each pair of labels contributes its measured intersection once.

The bar divides A among the rows of B in display order. Each row reports the common area as a percentage of A and as a percentage of B. The [Dice coefficient](https://doi.org/10.2307/1932409) is twice the common area divided by the sum of the two areas. The unassigned surface remains in the denominators. It has its own row and column and receives no Dice score. The CSV includes every pair for the chosen maps and side, including zeros, full-precision areas in mm², fractions, scores, file identifiers, citations and applicable credits.

Select a row, then open **Contributing parcels** to see the parcels or parcel intersections behind it. Opening a parcel in 3D shows its full extent. Correspondence depends on the registration and anatomy. The numbers describe the spatial overlap of two group assignments and cannot establish connectivity. CAB-NP terms restrict use to non-commercial purposes.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `verify_palette`, at build and in the NextBrain step | Every parcel colour within 12 per channel of its network colour | Widest jitter 8 |
| `test_the_published_palette_sits_within_the_configured_jitter` | As above, on the published annotations | Passes |
| `network_of` tests | Unknown network or truncated name raises | Passes |
| `test_a_two_vertex_tie_goes_to_the_lower_value_and_a_majority_wins` | Categorical field carried by majority, never averaged | Passes |
| `test_small_shares_can_be_dropped_without_renormalising` | Shares not rescaled | Passes |
| `test_the_published_orders_pair_every_parcel` | 7- and 17-network orders pair the 400 parcels one to one | Passes |
| `validate_atlas` (`brain_model/validate.py`) | Published `_NETWORK` field and compositions equal the rebuilt ones | Exact |
| `networks_17.validate` (`brain_model.validate`) | Published `networks-17-<atlas>.field`, `networks-17.json` and manifest record equal the rebuilt ones; each field lies on its cortex file's vertices in their published order (`check_order`) | Exact, on CDMD and MNI152; 1,341 regions counted |
| `test_the_two_orders_networks_are_not_parts_of_a_whole` | Parcels in a 17-network named after another of the seven, and after none | 52 and 16 of 400 |
| `test_each_schaefer_parcel_counts_all_its_vertices_in_the_network_its_name_carries` | Each Schaefer parcel's counts are one network, the one in the name the cortex build wrote, over all its source vertices | Passes, 400 parcels on each anatomy |
| `test_the_counts_cover_each_hemispheres_assigned_vertices_on_every_atlas` | On every atlas the counts total the hemisphere's assigned vertices | Passes |
| `test_the_published_palette_sits_within_the_configured_jitter` (`test_networks_17.py`) | Every 17-network parcel colour within 12 per channel of its network's | Widest jitter 8 |
| `test_the_published_key_assigns_every_area_in_each_hemisphere_once` | 180 areas per hemisphere | Passes |
| `test_the_published_hemispheric_differences_are_kept` | Areas assigned differently per hemisphere | 13 |
| `cab_np.validate` | Rebuilt assignments equal `cab-np.json`; licence and key byte-identical | Exact; 360 areas assigned |
| `networks.test.ts`, `network-colors.test.ts` | Display threshold without rescaling; index past the palette draws no network; CAB-NP network without colour rejected | Passes |
| `networks-17.test.ts` (catalogue and engine), `palette.test.ts`, `stage-keys.test.ts`, `hover-text.test.ts` | Shares are counts over their total; an unknown region or network, a repeated network or counts out of order are refused; bytes reach the mesh of their region and a number past the networks is refused; a cut parcel takes its dominant 17-network; the key and the pointer name the 17 | Passes |
| `catalog.test.ts` | Under Yeo 17 the Schaefer parcels group and label by their 17-network; other atlases keep their groups | Passes |
| `network-crosswalk.test.ts` | All six directions against the original parcel totals in each hemisphere and both together on each anatomy; incomplete assignments, asymmetric gaps, the two orders of the same Schaefer parcel, example intersections and the export | Passes |
| `network-colors.svelte.test.ts` | Drawn in WebGL, the bytes read by vertex index give every pixel the per-vertex network attribute gives for the same indices and palette; off, or before its bytes load, the slot changes no pixel | Largest difference 0 |
| `shader-programs.svelte.test.ts` | The cortex as dressed on CDMD links within the vertex attributes and texture units WebGL 2 guarantees | Passes; 11 of 16 texture units |
| Engine contract (`contract-suite.ts`) | The colouring is refused before its file loads and follows an atlas switch | Passes on the fake engine and on the real engine in a headless browser |

## Limitations

The colourings show group resting-state networks, not this brain's measured function. Yeo's networks describe the resting-state functional connectivity of 1,000 subjects (Yeo et al. 2011), and CAB-NP's that of Human Connectome Project participants (Ji et al. 2019). Yeo 7 and Yeo 17 reach CDMD through one sphere registration from `fsaverage`. CAB-NP reaches it through the HCP-MMP projection.

Yeo 7 and Yeo 17 are drawn through Schaefer's parcels, so their borders are that parcellation's and not those of Yeo et al.'s own vertex maps. Against FreeSurfer's `fsaverage` annotations of those maps (`?h.Yeo2011_7Networks_N1000.annot` and `?h.Yeo2011_17Networks_N1000.annot`), 13.2% of the cortical area has another network for Yeo 7 and 19.7% for Yeo 17 (measured 2026-12-21, stored in no published file). The networks that agree least are Frontoparietal control of the seven (Dice 0.77), and Frontoparietal control A and Salience/ventral attention B of the 17 (0.64 each). In 16 of the 400 parcels, less than half of the area lies in the parcel's own network on Yeo et al.'s map of seven.

Yeo's 17 networks are a second clustering of the same data. A region's shares of the 17 do not add up within its shares of the seven, and a network's name says which of the seven it resembles, not which it is part of.

Several of the 17 published colours are close: Somatomotor A and Frontoparietal control C, Dorsal attention A and Limbic B, and Visual peripheral and Default mode B differ by an OKLab distance (× 100) of 6.6, 7.2 and 10.3, against 21.1 for the closest pair of the seven. The key and the pointer tell them apart where the eye cannot.

The striatum, the correlation matrix and the coordinate report have no 17-network version.

CAB-NP assigns whole areas, so it colours HCP-MMP areas only and its borders are HCP-MMP's.

Shares count assigned vertices or voxels, not surface area. A cut face shows one network per parcel.

CAB-NP is licensed for non-commercial use only. HCP-MMP terms pass to every recipient of `cab-np.json` ([references](../reference/references.md)).

## Code availability

Code
: [`brain_model/layers/networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/networks.py), [`brain_model/layers/networks_17.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/networks_17.py), [`brain_model/layers/cab_np.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cab_np.py), `read_networks` and `build_cortex` in [`brain_model/build.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/build.py), `cortical_network_compositions` in [`brain_model/labels/nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/nextbrain.py), `transfer_annotation` in [`scripts/prepare_subject.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_subject.py)

Configuration
: `networks.maximum_color_jitter`, `annotation_projection.verify_samples`, the `schaefer` atlas entry and `networks_17` in an anatomy's `layers` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml)

Tests
: [`tests/test_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_networks.py), [`tests/test_networks_17.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_networks_17.py), [`tests/test_cab_np.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_cab_np.py), `web/src/lib/core/catalog/networks.test.ts`, `web/src/lib/core/catalog/networks-17.test.ts`, `web/src/lib/engine/model/networks-17.test.ts`, `web/src/lib/engine/render/network-colors.test.ts`

```bash
uv sync --locked
uv run python scripts/prepare_subject.py --anatomy cdmd   # project the annotations from fsaverage
uv run python -m brain_model.build --anatomy cdmd         # writes _NETWORK, cab-np.json and the 17 networks' files
uv run python -m brain_model.build --anatomy cdmd --only networks_17   # the 17 networks' files alone, in under a minute
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_networks.py tests/test_networks_17.py tests/test_cab_np.py
```

