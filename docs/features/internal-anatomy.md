# Internal anatomy

Planum draws the deep anatomy of one brain, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), at three exclusive levels of detail (Fig. 1a–c). The levels are the teaching set (110 solids, each an explicit union of source labels), FreeSurfer's aseg (32 structures) and the brain's own NextBrain histological segmentation (512 labels, drawn as 245 solids). NextBrain gives each 0.4 mm voxel one label, so a structure thinner than the voxels of the scan can break into pieces. The layers of each hippocampal field are therefore drawn as [one solid](#hippocampal-fields), and a few thin structures are [drawn whole](#structures-drawn-whole), from a surface that does not follow their voxels. Every other solid is smoothed by at most 0.6 mm and leaves every source voxel centre on its own side. NextBrain and aseg, two independent segmentations of the same scan, agree at a Dice overlap coefficient (Dice) of 0.77–0.89 for the caudate, putamen, thalamus, hippocampus and amygdala. Cut faces read the NextBrain labels (Fig. 1c) and FreeSurfer's 68 gyral white-matter parcels. Every segmentation is a model estimate from one 1 mm T1-weighted magnetic resonance imaging (MRI) scan, the T1.

```{figure} figures/internal-anatomy-1-light.webp
:alt: Three views of the same coronal cut through the deep anatomy, seen from the front with the cortex hidden. The first shows a few large teaching units, the second FreeSurfer's coarser structures, and the third NextBrain's many fine nuclei and layers with the teaching set's cerebellar lobules below them.
:name: fig-internal-anatomy-1

**Three levels of internal anatomy on one coronal cut.** The levels label the same tissue of CDMD `sub_013` at different granularity, from different sources. **a**, [Teaching set](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior), the unions of NextBrain, aseg and CerebNet labels that are meshed into its solids. **b**, [FreeSurfer aseg](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=aseg&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior). **c**, [NextBrain](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cortex=0&cam=0,18,-170,0,18,2&cut=coronal&pos=-2&view=anterior), whose cut face samples the labels as 0.8 mm cut blocks. All panels show a coronal cut at surface RAS (right, anterior, superior) y = −2 mm with the cortex hidden, seen from the front (the subject's right on the image's left) with one camera and one scale. Each solid is capped where the plane meets it. Colours are the teaching colours in **a** and the source lookup-table colours in **b** and **c**, except the teaching units the NextBrain level borrows (cerebellar lobules, callosum and ventricles), which keep their teaching colours. Scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Source | Pinned by |
| :--- | :--- | :--- |
| T1 | MGH CDMD `sub_013` (figshare collection 5315474, file 30790102; CC0), defaced before release | `input_sha256: 16e91371…730b` in `config/model.yaml` |
| Reconstruction (`orig`, `brain`, `aseg`, `wmparc`, `ribbon`) | FreeSurfer 8.2 (`freesurfer-macOS-darwin_arm64-8.2.0-20260314-d932c45`), `scripts/reconstruct_subject.py` | `data/sources.json`, `reconstruction.json` |
| NextBrain labels | [NextBrain](../reference/references.md#cortical-and-subcortical-atlases) (Casamitjana et al. 2025) `atlas_simplified.zip`, segmented as in Puonti et al. 2026 through SuperSynth (`SuperSynth_August_2025.pth`; FreeSurfer's name for what the paper calls the segmentation module of its BrainFM model) | zip sha256 `8ea7c5aa…8f19`, extracted tree `20d9c58f…35e2`, model `7f759267…fd1d` |
| Surfaces of the structures drawn whole | `nextbrain-cdmd-whole-shapes.npz`, made by `scripts/fit_whole_shapes.py` from the labels and SuperSynth segmentation of the NextBrain run above, the atlas, and a [registration](#structures-drawn-whole) of the atlas to this scan | `data/sources.json`, with the labels' checksum and the rule, both checked at each build; validation compares each published solid with it |
| Cerebellar lobules | [CerebNet](../reference/references.md#reference-datasets-and-tools), FastSurfer v2.6.0 (commit `1dc02473…4f21`; Apache-2.0), CerebNet checkpoints v1.0.0 (Zenodo `10.5281/zenodo.10390742`; CC BY 4.0) | commit and six checkpoint sha256 values in `scripts/segment_cerebellum.py` |

The subject, called CDMD below, was chosen from the dataset's 33 published FreeSurfer 6 reconstructions (26 participants and seven rescans) for the fewest surface defect holes (14); `config/model.yaml` records the choice, and no published file repeats the count. It was reconstructed again with FreeSurfer 8.2 from the same T1. With the FreeSurfer 6 aseg, NextBrain's left amygdala met aseg at Dice 0.793, below the 0.8 floor (also recorded in `config/model.yaml`). The FreeSurfer 8.2 reconstruction has 8 defect holes before repair (3 left, 5 right; `stats/aseg.stats`).

## Method

### NextBrain segmentation

`scripts/segment_nextbrain.py` ran FreeSurfer 8.2 on the central processing unit (CPU), with 10 threads. It first checked the FreeSurfer build stamp and the sha256 of the SuperSynth model and the atlas tree. It then cut `orig.mgz` to the bounding box of `brain.mgz > 0`, plus 20 voxels. SuperSynth (`--mode invivo --test_time_flipping`) segmented the crop and gave an MNI152 deformation. SuperSynth's `qc.csv` gives a predicted Dice for each of 8 tissue classes of that segmentation. The regressor behind it is SynthSeg 2.0's (Billot et al. 2023): all 44 QC tensors in `SuperSynth_August_2025.pth` equalled those in FreeSurfer's `synthseg_qc_2.0.h5` when compared once (no file records the comparison). The provenance records the scores. NextBrain's Bayesian segmentation (`segment_fireants.py --mode invivo`) ran once per hemisphere. The MNI template takes its subthalamic nucleus from [a second run](mni-template.md#subthalamic-nucleus).

The two hemispheres were joined on one isotropic 0.4 mm grid in surface RAS (right, anterior, superior) by nearest neighbour. The grid origin snaps to a 0.8 mm lattice, so every 2-voxel cut block lies on one fixed lattice. The largest label shift was 0.30 mm (left) and 0.17 mm (right; `data/sources.json`). Right-hemisphere labels are offset by 10,000. A voxel claimed by both hemispheres goes to the right where SuperSynth's MNI *x* at its centre is ≥ 0, which is FreeSurfer's hemisphere rule. On CDMD no voxel was claimed twice. The joined volume (`nextbrain-cdmd.mgz`, int32) was read back label for label.

Three runtime workarounds live under `scripts/freesurfer/`. Earlier memory release in SuperSynth changes only when memory is freed, and a stand-in replaces the missing OpenCV import and raises if used, so neither changes a computed value. A sliced `conv3d` avoids a CPU im2col buffer of about 90 GB. It sums the same products in another order, so SuperSynth's largest convolutions differ from torch's `conv3d` by rounding only, within a relative 10⁻⁵ on test volumes. Its effect on the labels was not compared with an unsliced run. The patched run also records the posteriors used by [boundary certainty](boundary-certainty.md#method), and its rerun reproduced the published labels byte for byte (reported from that run; no file records it).

### Placement

`nextbrain.load` places the volume through `orig.mgz`'s own transform, `scanner_to_surface = orig.vox2ras_tkr · orig.affine⁻¹`. It never uses the volume's own header, whose tkregister matrix is surface RAS only for the conformed 256³ grid. The loader refuses non-integer values and labels absent from the lookup table (LUT). It also requires ≥ 0.9 of 20,000 random labelled voxels (seed 0) to fall inside aseg's labelled volume. `config/model.yaml` records a share of 0.98 for a subject's segmentation and 0.58 for a volume placed by its own header.

### Meshing and bounded smoothing

Each structure was cropped to its box and padded by one voxel. `skimage.measure.marching_cubes` (scikit-image 0.26.0 in `uv.lock`) ran at level 0.5 and the vertices were mapped to surface RAS. `smooth_display` (`brain_model/surfaces/geometry.py`) then made the display surface in four steps:

1. A Taubin filter (`trimesh.smoothing.filter_taubin`, trimesh 5.1.0 in `uv.lock`; $\lambda = 0.5$, $\nu = 0.53$, 16 iterations) was applied to a copy of the surface.
2. Each vertex's displacement was clamped to 0.6 mm.
3. The voxel centres that the surface had crossed were found. Rays ran along the first voxel axis, offset $(1.3, 2.7) \times 10^{-4}$ voxel from the lattice, and the crossing parity was compared with the source mask.
4. The displacement of every vertex within 1.75 voxel of a crossed centre was halved. Steps 3 and 4 were repeated for up to 12 halvings, and the build fails if a centre is still crossed.

Reported volumes are never mesh volumes ([Volumes](#volumes)). aseg publishes the 32 labels in the anatomy's `structures.labels` (Fig. 1b). This FreeSurfer 8.2 aseg has no choroid-plexus (31, 63) or optic-chiasm (85) label. NextBrain meshes each label of ≥ 10 mm³ that is not bulk tissue. Bulk tissue is any name containing `ctx-`, `white_matter` or `_of_pva`. On CDMD 237 of the 512 labels have a solid of their own, 96 are drawn in the eight hippocampal fields below, and the other 179 are cut labels only. NextBrain's pars compacta (352) and pars reticulata (310) of the substantia nigra are drawn as one substantia nigra on each side (label 9001, right 19001; `merged_labels` in `config/model.yaml`). The simplified atlas places its pars compacta about 2 mm too ventral, on the pars reticulata: on the MNI template, CIT168's ([Pauli et al. 2018](../reference/references.md#cortical-and-subcortical-atlases)) SNc:SNr probability over its voxels is 0.5, against 1.5 for the full atlas's (a measurement recorded in `config/model.yaml`). Its ventral tegmental area (435) lies about 4.5 mm anterior to CIT168's, measured between centroids on the template, where the red nucleus of the two atlases differs by 1.4 mm along the same axis (measured once; no file records it).

### Hippocampal fields

NextBrain labels the layers of CA1–CA4 and of the dentate gyrus apart, 48 on each side. Drawn alone, 53 of the 96 were large enough for a solid on CDMD, and 16 of those solids were broken: the largest connected piece held under 80% of the surface area. On the [MNI template](mni-template.md#layers), 20 of 64 were. Each field is therefore drawn as one solid on each side (`nextbrain.fields` in `config/model.yaml`; `nextbrain.drawn`):

| Field | Label, left (right: + 10,000) | Layers gathered per side | Volume on CDMD, left / right |
| :--- | ---: | ---: | ---: |
| CA1 | 9002 | 12 | 1,425 / 1,377 mm³ |
| CA2–CA3 | 9003 | 24 | 307 / 293 mm³ |
| CA4 | 9004 | 3 | 109 / 114 mm³ |
| Dentate gyrus | 9005 | 9 | 630 / 588 mm³ |

A field is meshed and smoothed as any other label is. CA2 is drawn with CA3 because CA2 alone stays broken. The label volume is unchanged. Each layer keeps its own label, volume and centroid, has no surface, and is shown on a 3D cut and in the [linked MRI](linked-mri.md). Twelve of the 96 layers win no [cut block](#cut-labels) on CDMD and are shown in neither.

### Structures drawn whole

A solid is broken when its largest connected piece holds under 80% of its surface area (`whole_shapes.minimum_main_piece` in `config/model.yaml`). `scripts/fit_whole_shapes.py` gave broken structures another surface: SuperSynth's for the fornix, and the atlas's for any other. A structure whose new surface is not accepted keeps the surface of its voxels. Blurring is by a Gaussian of 1 mm full width at half maximum (FWHM), the resolution of the scan.

| Method | Surface | Accepted when | Structures on CDMD |
| :--- | :--- | :--- | :--- |
| SuperSynth | SuperSynth's fornix (labels 821 and 822) in its 1 mm segmentation of the same scan, meshed and smoothed as above on its own grid | the surface is not broken; ≥ 80% of NextBrain's voxels lie within 1 mm of it, and ≥ 50% of its voxels within 1 mm of theirs | fornix, both sides |
| Atlas | the atlas probability of the structure, blurred; the isosurface that encloses its expected volume, carried to the scan through the inverse of NextBrain's registration | on both sides, or neither is drawn: the surface is not broken and encloses ≥ 10 mm³; ≥ 80% of the voxels lie within 1 mm of it, and ≥ 80% of it within 1 mm of them | ventral subdivision of the cortical amygdaloid nucleus, tail of the caudate, subparafascicular nucleus and limitans nucleus, both sides |

The fornix takes SuperSynth's surface because the atlas's own fornix is broken. The largest piece of its surface holds 67% of the area, and 53–65% once fitted to CDMD and the template (recorded in `config/model.yaml`). The atlas's surface is taken on both sides even where one side alone is broken, so that a difference between left and right is not one of method. It is fitted through a registration that `segment_fireants.py` computed for the same scan and `scripts/freesurfer/run_patched.py` saved (`warp.<side>.npz`). On the MNI template it is the registration of the run that made the labels. CDMD's labels were made with the macOS build before the registration was saved, so CDMD's is from a second run, with the Linux build of the same release, whose labels differ from the published ones in 1.3% (left) and 1.5% (right) of the labelled voxels. Fitting CDMD's shapes through another Linux run accepted the same structures and moved each surface by a median of at most 0.09 mm and nowhere by more than 0.36 mm (compared once; no file records it). The inverse was solved at each vertex by damped Newton steps, and the script stops where a vertex ends more than 0.05 mm from its atlas position or where the map folds.

Only the drawn surface changes. The label volume, the volume in mm³ and the centroid remain NextBrain's, and the anchor is the label's voxel nearest the centroid that the drawn surface encloses (`enclosed_anchor` in `brain_model/labels/whole_shapes.py`). The manifest records the method and its measurements as `whole_shape`, and a note in the region detail states the method. The thresholds were set on CDMD, the [MNI template](mni-template.md#layers) and FreeSurfer's `bert`. They were not tested on another brain.

### Volumes

An aseg or CerebNet volume is the label's voxel count × the voxel volume. A NextBrain volume is NextBrain's own: the sum of its posterior probabilities over the grid, which `segment_fireants.py` writes for each hemisphere and `scripts/segment_nextbrain.py` keeps in `nextbrain-<anatomy>-volumes.csv`. A teaching unit built from NextBrain labels, a hippocampal field and the merged substantia nigra add the volumes of their labels. The manifest gives it as `posterior_volume_mm3`.

The label map gives each voxel to its most probable label, so a thin or uncertain structure can win few voxels. That count stays in the manifest as `segmentation_volume_mm3`. It is what the solids, the cuts, the 10 mm³ meshing limit and the [registration landing](registration-landing.md) rule use. On CDMD the two differ by a median 1.9% in labels of at least 100 mm³, but 63 of the 512 labels hold under half of their own volume in the label map (53 on the MNI template). The left inferior olive holds 4.6 of 42.1 mm³. The region sheet then gives both, as "42.1 mm³" with "4.6 mm³ drawn" under it.

### Teaching-set unions

`brain_model/layers/learning.py` builds the units declared in `config/learning-anatomy.yaml` from three sources, each on its own grid (Fig. 1a):

| Source | Units defined | Published on CDMD | Grid |
| :--- | ---: | ---: | :--- |
| NextBrain | 38 (37 per side, plus a midline optic chiasm) | 75 | 0.4 mm |
| aseg | 12 (ventricles, choroid plexus, five corpus callosum segments, caudal medulla) | 10 (no choroid plexus) | 1 mm |
| CerebNet | 25 (SUIT lobules I–IV, V, VI, crus I, crus II, VIIb, VIIIa, VIIIb, IX and X per side; vermis VI–X) | 25 | 1 mm |

The units belong to eight systems. `combine_labels` refuses a label assigned to two units. A NextBrain label absent from the LUT stops the build. CerebNet replaces aseg's two cerebellar-cortex units. Aseg's cerebellar white matter is left out because the deep nuclei lie inside it. The thalamus lists 53 NextBrain labels and the hippocampal formation 52. Each side keeps only the labels present in its volume. The right suprageniculate nucleus (512), for example, is absent. A unit of one NextBrain label that is [drawn whole](#structures-drawn-whole) takes the same surface (`shape_of`): the fornix on CDMD, and the fornix and the fimbria on the MNI template. Thirty-four definitions carry English and French coverage notes, and a malformed note stops the build. The notes cover units whose label holds more or less than its name says, such as the nucleus accumbens (label 101) and the dorsal medial geniculate nucleus (label 504; 22.0 mm³ left, 22.4 mm³ right).

### Caudal medulla

NextBrain labels no medulla below its lowest medullary voxel, whereas the scan and aseg continue down to the cord. `nextbrain_floors` takes the lowest voxel centre of the `medulla` unit (labels 662, 654, 765) on each side and keeps the higher one, which is z = −32.0 mm on CDMD. `below_floors` clears aseg's brainstem (16) at and above that z. The remainder (1,925 mm³; voxel centres z = −48 to −32 mm) is the `caudal-medulla` unit. Its top layer of centres sits at z = −32 mm because the floor, read through the single-precision affine of the 0.4 mm grid, is −31.999999 mm (the value the build computed; no published file stores it).

The NextBrain level draws the unit too, so the medulla meets the spinal cord there as well. The unit's record carries `also_drawn_in: [nextbrain]`, `build_nextbrain_structures` writes the same mesh into `nextbrain.glb`, and `belongsToDetail` counts it in that level. Validation holds that copy identical to the teaching set's, which is checked against its source. The NextBrain level's `region_count` includes it.

### What the NextBrain level borrows from the teaching set

NextBrain leaves some tissue without a surface of its own. It meshes none of its cerebellar cortical layers (the `_of_pva` labels are bulk tissue), its corpus callosum lies inside the forebrain white matter it also leaves unmeshed, and it labels no cerebrospinal fluid, so it has no ventricles. Its level alone would show the cerebellar nuclei with no cerebellum around them, and an empty medial wall where the callosum and the lateral ventricles lie. The level therefore draws these teaching-set units as it draws the caudal medulla: CerebNet's 25 lobules where they are published (aseg's two cerebellar-cortex units elsewhere), the corpus callosum, both lateral ventricles and the third and fourth ventricles (`drawn_in_nextbrain` in `config/learning-anatomy.yaml`). Each record carries `also_drawn_in: [nextbrain]` and `nextbrain.glb` holds the same mesh, with the lobules' openness quantized over the span `learning.glb` uses. The level's `region_count` is therefore 280 on CDMD: 245 NextBrain solids, the caudal medulla, 25 lobules, five callosal segments and four ventricles. These units enclose or touch NextBrain's own as they do in the teaching set (the lobules hold the cerebellar nuclei, the callosum meets the fornix); hiding or isolating a region, or a cut, shows what lies inside.

### Cerebellar lobules

`scripts/segment_cerebellum.py` ran FastSurfer (`--seg_only --no_hypothal --no_cc --no_biasfield --device cpu --threads 4`) on the conformed `orig.mgz`. The lobules were written as int16 to `mri/cerebellum.CerebNet.mgz`, because `orig.mgz`'s uchar type would clip ids above 255. `cerebellum.load` accepts only the 25 lobule ids (601–631) and cerebellar white matter (7, 46).

CerebNet's labels fill the fissures, so the lobule surfaces are drawn with fluid voxels opened. A lobule voxel is fluid when its `brain.mgz` intensity is below the midpoint of the lobules' median and the median of aseg's cerebrospinal fluid (CSF) label (24). It is opened only when face-connected through such voxels to unlabelled fluid. On CDMD the medians are 76 and 22, the threshold is 49, and 3,906 of 92,376 lobule voxels (4.2%) are opened. Volumes and placements stay on the unopened labels. Lobule shading uses openness cast from each vertex against all 25 lobule surfaces together (256 rays, 10 mm radius).

### Gyral white matter

`white_matter.py` keeps `wmparc.mgz` labels 3001–3999 and 4001–4999: white matter within 5 mm of cortex, labelled with the nearest Desikan gyrus by `mri_aparc2aseg --labelwm`. Unsegmented white matter (5001, 5002) is excluded. The 68 parcels are coded uint8 and cropped into `white-matter.volume`. They have no surface.

### Cut labels

`nextbrain.export_atlas` reduces the 0.4 mm labels to 2 × 2 × 2 blocks of 0.8 mm (Fig. 1c). Each block takes its most frequent label. A tie goes to the label rarer in the whole volume, then to the smaller index. Missing voxels past the grid edge count as background. On CDMD 31 labels win no block (each ≤ 5.2 mm³). These carry `cut_atlases: []` and remain searchable. Surfaces, volumes and centroids use the source grid. `tissue-envelopes.glb` holds the native pial and white surfaces of both hemispheres, unchanged and required to be closed and outward-facing.

## Display

The masthead's **Internal anatomy** chooses one level: **Teaching set** (`learning.glb`), **FreeSurfer aseg** (`structures.glb`) or **NextBrain** (`nextbrain.glb`). The URL key is `detail=learning|aseg|nextbrain`. A link that names no level opens on the teaching set, or on aseg where there is none (`defaultDetailOf`), and the list marks that level **(Default)**. **Show internal anatomy** (**Display**, key **U**) shows or hides the level. The ten [arousal nuclei](arousal-nuclei.md) (layer `aan`, `arousal-nuclei.glb`) are listed under Brainstem at every level.

The **Anatomy** tab groups teaching units by system (URL key `system`). A unit's sheet lists its `constituent_regions`: its NextBrain labels and the hippocampal fields drawn over some of them, whose layers are listed under the field alone. Each part opens its own sheet, a part without a surface on a cut. A part that no cut shows is listed without a link. Where a unit's drawn constituents share one level and one system and are more than half of that system's structures on its side, its sheet offers **Parts**: the level changes to the constituents', the cortex is hidden and that system alone is listed and drawn (`partsSystem`, `showParts`). On CDMD these are the thalamus, hypothalamus, hippocampus, amygdala, septal nuclei and subthalamic nucleus (NextBrain), and the lateral ventricles (FreeSurfer aseg). Leaving internal anatomy restores the level. **Download table as CSV**, under **About this data** at the foot of the Anatomy list, writes every region of the anatomy, atlas and level shown to `planum-regions-<anatomy>-<atlas>-<detail>.csv`. Each row gives the id, atlas, English and French name and group, hemisphere, source label, pial surface area (`surface_area_mm2`) or volume (`volume_mm3`, and `drawn_volume_mm3` for the voxels of the drawn label), centroid and anchor, and the largest network and arterial territory with their shares (`region-table.ts`).

The sheet of every teaching unit opens with a definition: what the structure is, where it sits and the papers that say so. The 62 texts, in English and French, and their references are in `data/region-definitions.yaml`, one entry for both sides. Every aseg structure has one too. A structure that is the same in two levels shares its text (`also`): 13 aseg structures, and the 25 NextBrain structures that a teaching unit draws alone or under the same name. Another 104 NextBrain nuclei and divisions of nuclei have a text of their own: 45 in the thalamus, 25 in the hypothalamus, 13 in the amygdala and 21 elsewhere. The periaqueductal grey and the dorsal raphe nucleus share the texts of the arousal nuclei.

No text covers NextBrain's cortex, white matter, hippocampal layers and fields, or the labels that hold what is left of a larger structure, such as 580 (pons) and 578 (pulvinar). Ten small nuclei have none either. The olfactory tubercle (100), the nucleus of the field of Forel (400), the parasubthalamic nucleus (433) and the suprageniculate nucleus (512) are drawn as fragments. No paper that describes the structure was found for the fasciculosus nucleus (223), the pallidohypothalamic area (232), the central dorsal nucleus (303), and the superficial (811) and diffuse (813) nuclei of the pulvinar. The basal ventral medial nucleus (442) could not be matched to one structure in the literature.

Seven aseg structures have a text of their own, because the teaching set divides them or leaves them out. The ventral diencephalon's says what the label holds, measured against NextBrain on both brains: all of the red nucleus and at least 92% of the substantia nigra, but under a quarter of the subthalamic nucleus. The same file holds the texts of the Destrieux and Desikan-Killiany atlases ([cortical atlases](cortical-atlases.md#display)), the [spinal cord](spinal-cord.md#display), the [arousal nuclei](arousal-nuclei.md#display) and the [arterial territories](arterial-territories.md#display). A comment over each entry says what each paper supports and whether its full text or only its abstract was read. A unit's note on the labels it combines is then under **Parts**. It has a closed row of its own, **Segmentation limits** (French **Limites de la segmentation**), where the atlas misplaces or draws the structure badly (`keep_note`), such as the substantia nigra, and where the structure has no parts, as for the arousal nuclei and the spinal cord.

The definitions of 38 Destrieux and 33 Desikan-Killiany regions, and of the hippocampal formation, amygdala, nucleus accumbens and hypothalamus, end with a connection (`connection`): one region or structure that this one is connected with, the tract where one is named and, where the evidence allows it, what the pathway does or what its damage impairs. The partner's name opens its sheet, on the same side or at the midline. On a brain that does not have the partner, such as a reader's own scan, the name is plain text. The papers behind the connection are listed with the others.

The sheet of a NextBrain region can carry a note, under **Segmentation limits**. A label whose Dice with the same code of the published atlas is under the floor in `data/donor-sections.json` (49 of 263 codes) says that the published atlas gives this name another outline or another region, and gives the Dice; so do the teaching units made of one such label, the ventral tegmental area, the inferior colliculus and the optic chiasm. The ventral tegmental area gives its offset from CIT168. The two cerebellar cortical layers are named after the paravermis of the anterior lobe (PVA, in the Allen developing human brain ontology that NextBrain's names follow) and say that each covers its layer across the whole cerebellar cortex: on CDMD the two together hold 85% of the voxels aseg calls left cerebellar cortex. On CDMD the red nucleus and the subthalamic nucleus say that their sizes are the reverse of the published ones, and how both labels sit against the T2-weighted diffusion images. On the template the red nucleus says how little of CIT168's it covers. The nucleus accumbens, optic chiasm, ventral pallidum, basal nucleus of Meynert and callosal segments state the extent or size of their label ([Limitations](#limitations)). Labels 218 (thalamus), 578 (pulvinar), 214 (amygdaloid complex) and 479 (centromedian nucleus) hold only the tissue that their named nuclei leave over: on CDMD 8–9%, 3%, 5% and 8–9% of the structure's volume. Their sheets say that their volume is not that of the whole structure. The fastigial nucleus gives its post-mortem volume, about 45 mm³ per side (`notes` in `data/region-definitions.yaml`).

A cut (`cut`, `pos` in surface RAS mm) intersects each closed solid. `solid-sections.ts` triangulates the section with earcut in a worker. A non-manifold section falls back to a winding-stencil cap. With NextBrain shown, a cut samples NextBrain's labels, so labels too small to mesh and the layers of a hippocampal field appear on the cut ([which labels a cut samples](sections-and-cuts.md#which-labels-a-cut-samples)). Hiding, isolating, highlighting or painting a field applies to its layers there. The cut face of a structure drawn whole is the section of its drawn surface. On that cut the cortical ribbon keeps the surface atlas's parcels. The teaching set and aseg sample the surface atlas's volume, whose deep labels are aseg's. `label-sampling.ts` gives each point the label of greatest trilinear weight over the eight surrounding voxels. Gyral white matter lights the parcel under the pointer from the same sampling. Hiding the cortex exposes the subject's white surface from `tissue-envelopes.glb`.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Display displacement, every solid not drawn whole (`validate`) | ≤ 0.6 mm | max 0.600 mm: aseg (32), NextBrain (235), teaching set (108) |
| Misclassified voxel centres, the same solids | 0 | 0 |
| Solids drawn whole (`validate`; `whole_shapes.validate_placement`) | equal to the stored surface; ≥ 80% of the label's voxel centres within 1 mm of it, ≥ 50% of its vertices within 1 mm of one | NextBrain (10), teaching set (2): equal; at least 82% of the centres and, for the fornix, 63% (left) and 61% (right) of the vertices |
| Teaching-set source volumes | unchanged by display | unchanged |
| Cut blocks recounted from the source grid | every block its majority; ties to the rarer label | holds; 110,374 tied blocks; 96.4% of source voxels match their cut label |
| NextBrain volumes (`validate_posterior_volumes`) | every region's volume is the sum of its labels' in the CSV; median own / drawn over all labels of a side within 0.1 of 1 | equal; CDMD 1.033 left, 1.011 right; MNI template 1.017, 1.014 |
| Placement anchors inside their own label | every region | NextBrain 520, teaching set 110, aseg 32, wmparc 68 |
| Teaching unit mostly inside another source | < 0.5 | max 0.241 (stria terminalis); fornix 0.165, septal 0.158, fastigial 0.155 |
| NextBrain vs aseg, Dice on the 0.4 mm grid | ≥ 0.8, or a documented floor | 0.772–0.892; left amygdala 0.772 against its 0.77 floor ([segmentation agreement](segmentation-agreement.md)) |
| SuperSynth QC, predicted Dice of 8 tissue classes ([Billot et al. 2023](../reference/references.md#cortical-and-subcortical-atlases)) | ≥ 0.65 per class | CDMD 0.758–0.905; MNI template 0.770–0.928; grey matter lowest on both |
| CerebNet lobules vs aseg cerebellar cortex (8, 47), 1 mm | Dice ≥ 0.85 | 0.918 |
| Cerebellar fissures recomputed; lobule openness recast | equal; outlier share ≤ 0.005 | equal; outlier share 1.3 × 10⁻⁴ |
| Gyral white matter | parcel voxels identical to `wmparc.mgz` | 68 parcels, identical |
| Native envelopes | topology identical; closed | max coordinate error 3.7 × 10⁻⁶ mm |
| Unit tests | `test_learning`, `test_geometry`, `test_structures`, `test_nextbrain`, `test_whole_shapes`, `test_segment_nextbrain`, `test_segmentation_agreement`, `test_cerebellum`, `test_white_matter`, `test_solids` | pass |

The two replacement sources were compared with manual labels on the post-mortem brain of [OpenNeuro ds005422](https://openneuro.org/datasets/ds005422), one hemisphere averaged to 1 mm. SuperSynth's fornix had a Dice of 0.67 with the manual label, and NextBrain's 0.25 (recorded in `config/model.yaml`). Over 38 structures, surfaces fitted from the atlas had a mean Dice of 0.48, against 0.47 for the surfaces of NextBrain's labels, and a mean surface distance of 1.39 mm, against 1.30 mm. Fitting makes a structure whole but did not bring it closer to the manual labels. The 38-structure comparison is stored in no published file, and whether SuperSynth was trained on this brain was not checked.

## Limitations

The anatomy is one individual's. Its folds, sizes and asymmetries are not normative. The brain is small: 888 cm³ without the ventricles (`BrainSegVolNotVent`, FreeSurfer 8.2), against a mean of 1,133 cm³ (SD 144) over CDMD's 26 adults in the dataset's own FreeSurfer 6 reconstructions. **Measurements** says so under every area and volume. The scan is 1 mm. NextBrain's 0.4 mm grid is estimated from it, and where structures share T1 contrast, the atlas prior places the boundary.

NextBrain and CerebNet are model estimates. Agreement with aseg bounds their difference, not their accuracy. SuperSynth's QC is predicted from the shapes in its label map, not from the scan. It flags a failed segmentation, not a misplaced boundary. The claustrum is fragmented. On CDMD the red nucleus is smaller than the subthalamic nucleus (134 and 132 mm³ against 225 and 211 mm³, left and right). Published sizes show the reverse: 285 mm³ for the red nucleus of young adults at 7 T ([Keuken et al. 2017](../reference/references.md#cortical-and-subcortical-atlases)) and 132 ± 20 mm³ for the subthalamic nucleus by post mortem stereology ([Zwirner et al. 2017](../reference/references.md#cortical-and-subcortical-atlases)). On CDMD's *b* = 0 images (2 mm voxels), where both nuclei are dark, the subthalamic label extends above the visible nucleus and the red nucleus label covers less than half of it. On the MNI template the red nucleus is the larger (162 mm³ on both sides against 133 mm³). It holds 42% and 46% (left and right) of the CIT168 atlas's red nucleus, where that atlas's probability is above 0.5, and stops below its top. NextBrain's globose nucleus is larger than its fastigial nucleus, on CDMD (23 and 25 mm³ against 13 and 11 mm³, left and right) and on the template (14 and 16 mm³ against 7 and 6 mm³). In ten post mortem brains the globose nucleus was the smallest of the four deep cerebellar nuclei, 9.5 mm³ on each side against 46 and 45 mm³ for the fastigial nucleus ([Tellmann et al. 2015](../reference/references.md#cortical-and-subcortical-atlases)). The medial geniculate unit is the dorsal division only (label 504).

Four other NextBrain labels do not match the size or extent of the structure they name, on either brain. Their sheets say so. Volumes are in mm³, left and right.

| Label | CDMD | MNI template | Published | What the label holds |
| :--- | ---: | ---: | :--- | :--- |
| Core of the nucleus accumbens (101) | 534, 548 | 477, 454 | 397, 399 for the whole nucleus ([Pauli et al. 2018](../reference/references.md#cortical-and-subcortical-atlases)) | The core and the medial and lower sides, where the shell lies |
| Optic chiasm (161), both sides together | 52 | 54 | 157 ± 44 ([Kim et al. 2024](../reference/references.md#cortical-and-subcortical-atlases)) | The back of the crossing |
| Ventral pallidum (120) | 35, 41 | 26, 29 | 68, 74 ([Pauli et al. 2018](../reference/references.md#cortical-and-subcortical-atlases)) | Half of its size or less |
| Basal nucleus of Meynert (108) | 14, 13 | 16, 17 | 29 per side in one brain, 38 to 77 in an earlier series ([Grinberg and Heinsen 2007](../reference/references.md#cortical-and-subcortical-atlases)) | About half of its size or less |

FreeSurfer labels the corpus callosum in a slab about 5 mm thick at the midline. The volume of a callosal segment is that of the slab.

The solids drawn whole are not held to the voxel centres. On CDMD the fornix encloses 2.1 times the volume of its label and leaves out 30–32% of the label's voxels. Up to 39% of its vertices lie more than 1 mm from the label, and the farthest 6.2 mm. A surface fitted from the atlas was not traced in the scan: it leaves out 33–65% of the segmented voxels and encloses 0.8–1.8 times their volume. Both can overlap their neighbours. These shares were measured on the published surfaces and are stored in no published file.

Some thin structures stay broken. On CDMD the largest piece holds under 80% of the surface area in 9 of the 245 NextBrain solids: both striae terminales, the left stria medullaris, the right inferior thalamic peduncle, the left mammillary peduncle, the left supraoptic nucleus, the right thalamic fasciculus and both dorsal divisions of the medial geniculate nucleus. The same holds for 6 of the 110 teaching-set solids: the interposed nucleus, the stria terminalis and the medial geniculate unit on both sides. Many whole solids have small loose pieces. Fifty-one NextBrain solids have one of at least 5 mm² of surface.

On the [MNI template](mni-template.md) CerebNet's lobule borders in the hemispheres do not follow fissures that can be seen. CerebNet's protocol subdivides the vermis as it does the hemispheres except in the anterior lobe (Faber et al. 2022), so the anterior vermis cannot be shown alone. A fissure with no voxel more than half fluid stays filled.

Cut faces are coarser than surfaces (0.8 mm blocks), and 31 small labels appear on no cut. Of the 277 aseg and NextBrain solids, 89 touch themselves across voxel corners (non-manifold edges; 1 of aseg's and 88 of NextBrain's). Their enclosed volume stays definite. The 0.6 mm smoothing is a display bound and adds no resolution.

Every published `validation.json` records `clinical_accuracy_validated: false`.

## Code availability

Code
: [`scripts/segment_nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_nextbrain.py), [`scripts/segment_cerebellum.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_cerebellum.py), [`scripts/fit_whole_shapes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fit_whole_shapes.py), `scripts/freesurfer/`, [`brain_model/labels/nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/nextbrain.py), [`brain_model/labels/whole_shapes.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/whole_shapes.py), [`brain_model/labels/cerebellum.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/cerebellum.py), [`brain_model/labels/white_matter.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/white_matter.py), [`brain_model/labels/placement.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/placement.py), [`brain_model/layers/learning.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/learning.py), [`brain_model/surfaces/geometry.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/geometry.py), [`brain_model/surfaces/solids.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/surfaces/solids.py), [`brain_model/build.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/build.py)

Configuration
: [`config/learning-anatomy.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/learning-anatomy.yaml), [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`structures`, `nextbrain`, `validation`)

Tests
: `tests/test_learning.py`, `tests/test_geometry.py`, `tests/test_structures.py`, `tests/test_nextbrain.py`, `tests/test_whole_shapes.py`, `tests/test_segment_nextbrain.py`, `tests/test_cerebellum.py`, `tests/test_white_matter.py`, `tests/test_solids.py`, `web/src/lib/core/catalog/region-volume.test.ts`, `web/src/lib/core/catalog/region-table.test.ts`

```bash
# Sources (only to regenerate; CDMD's are committed; needs FreeSurfer 8.2)
uv run python scripts/segment_nextbrain.py --anatomy cdmd --record
uv run python scripts/segment_cerebellum.py --anatomy cdmd --record
# Whole surfaces, from the labels and registration the segmentation leaves in its work directory
uv run python scripts/fit_whole_shapes.py --anatomy cdmd --record
# Meshes, cut volumes, validation
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_learning.py tests/test_geometry.py tests/test_structures.py tests/test_nextbrain.py tests/test_whole_shapes.py tests/test_cerebellum.py tests/test_white_matter.py tests/test_solids.py
```

