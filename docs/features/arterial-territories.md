# Arterial territories

Planum shows the typical territories of the cerebral arteries (Liu et al. 2023) on its individual brain, subject `sub_013` of the Connectome Diffusion Microstructure Dataset (CDMD). The atlas was drawn from the acute infarcts of 1,298 stroke patients, on the Johns Hopkins University (JHU) single-subject template, and was registered onto CDMD with SynthMorph (Hoffmann et al. 2024, [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). The territories are shown as a per-vertex cortex colouring (Fig. 1a,b), a cut-label atlas (Fig. 1c,d), a supply list for every region and a territory table in the [lesion report](lesion-report.md). The registered atlas puts 99.6% of lateralised tissue in a territory of its own side and leaves 1.2% of cerebral cortex and white matter in none ([Validation](#validation)). They are typical territories; no vessel of this brain was imaged. The same registration places them on the [MNI template](mni-template.md#registered-group-maps).

```{figure} figures/arterial-territories-1-light.webp
:alt: The left hemisphere of the CDMD brain coloured by arterial territory, seen from its lateral and medial sides, and an axial and a coronal cut through the deep grey matter coloured by arterial territory, above a key of the fifteen territories.
:name: fig-arterial-territories-1

**Fifteen branch territories per hemisphere on the cortex and on cuts through the deep grey matter.** **a**, [Lateral surface](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&hemi=left&internal=0&colors=territory) of the left hemisphere. **b**, [Medial surface](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=right&hemi=left&internal=0&colors=territory) of the left hemisphere. In **a** and **b**, **Colour** is set to **Arterial territories** and the internal anatomy is hidden; in **b** the medial wall, which is not cortex, takes the territory of the atlas voxel beneath it and keeps its tissue colour where the atlas has none. **c**, [Axial cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=territory&cut=axial&pos=24&view=superior) at surface RAS z = 24 mm, seen from above, anterior up. **d**, [Coronal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=territory&cut=coronal&pos=-12&view=anterior) at surface RAS y = −12 mm through the thalamus, seen from the front (the subject's right on the image's left). In **c** and **d** the cut is labelled by territory voxel by voxel under the same colour. The key gives the territories. Blues are the anterior cerebral artery (ACA), greens the middle cerebral artery (MCA), oranges the posterior cerebral artery (PCA) and purples the vertebro-basilar system, with lighter shades for deep branches. Ventricles and cerebrospinal fluid keep their FreeSurfer colours. All panels show CDMD `sub_013`, and scale bars are valid at the depth of the camera's target.
```

## Data

All files are from Chin-Fu-Liu/Acute-stroke_Detection_Segmentation at commit `159df3a34a769f804d22790752013d4e5ed04944`. They are pinned by sha256 in `config/arterial-territories.yaml` and cached in `data/cache/arterial-territories/`.

| Role | File | sha256 (first 12) |
| :--- | :--- | :--- |
| Atlas | `data/template/ArterialAtlas_padding.nii.gz` | `365944739786` |
| Label table | `data/template/ArterialAtlasLables.txt` | `480ffc17764e` |
| Template b0 | `data/template/JHU_SS_b0_ss_padding.nii.gz` | `445c077024e4` |

The files used are padded copies, 192 × 224 × 192 voxels of 1 mm (read from the pinned files; no repository file records the shape). The paper describes the atlas on the JHU template with a 181 × 217 × 181 matrix in MNI coordinates (Liu et al. 2023, Data Records). The template is the skull-stripped b0 image of the JHU single-subject template, the volume acquired without diffusion weighting. Values 1–30 code 15 branches, each with an odd value on the left and the next even value on the right. Values 31 and 32 are the lateral ventricles, which are used only to score the registration. The atlas is published in Sci Data 10:74, [doi:10.1038/s41597-022-01923-0](https://doi.org/10.1038/s41597-022-01923-0).

The atlas's second level groups the branches under four major arteries: the anterior cerebral artery (ACA), the middle cerebral artery (MCA), the posterior cerebral artery (PCA) and the vertebro-basilar arteries.

| Branch (`id`) | Values (L, R) | Major artery |
| :--- | ---: | :--- |
| Anterior cerebral artery (`aca`) | 1, 2 | ACA |
| ACA, callosal (`medial-lenticulostriate`) | 3, 4 | ACA |
| Lateral lenticulostriate (`lateral-lenticulostriate`) | 5, 6 | MCA |
| MCA frontal, parietal, temporal, occipital, insular (`mca-*`) | 7–16 | MCA |
| PCA temporal, occipital (`pca-*`) | 17–20 | PCA |
| Posterior choroidal and thalamoperforating (`posterior-choroidal-thalamoperforating`) | 21, 22 | PCA |
| Anterior choroidal and thalamoperforating (`anterior-choroidal-thalamoperforating`) | 23, 24 | PCA |
| Basilar, superior cerebellar, inferior cerebellar (`basilar`, `superior-cerebellar`, `inferior-cerebellar`) | 25–30 | Vertebro-basilar |

Infarcts do not set every border. Liu et al. (2023) placed the borders of the four major territories, and of six branches within them, where the lesion frequency of one artery overtakes the next: `aca`, `lateral-lenticulostriate`, `posterior-choroidal-thalamoperforating`, `basilar`, `superior-cerebellar` and `inferior-cerebellar`. The seven lobar parts of the MCA and PCA follow gyral landmarks. The other two, `medial-lenticulostriate` and `anterior-choroidal-thalamoperforating`, had fewer than ten exclusive lesions each and were drawn from anatomical knowledge.

The atlas places the anterior choroidal and thalamoperforating territory under the posterior circulation. Planum keeps it there.

The label table names values 3 and 4 "medial lenticulostriate". The authors had fewer than ten cases with a lesion confined to that territory, so they drew it from anatomical knowledge, and state that it corresponds to the topography of the corpus callosum. The callosum is supplied mainly by the pericallosal and posterior pericallosal arteries (Türe et al. 1996, [doi:10.1097/00006123-199612000-00001](https://doi.org/10.1097/00006123-199612000-00001)). Planum therefore names the territory **Anterior cerebral artery, callosal**, and keeps the source's name in the `id`.

The label table miscodes several rows. The right parietal, temporal, occipital and insular MCA rows (values 10, 12, 14, 16) repeat the left codes (`MCAPL`, `MCATL`, `MCAOL`, `MCAIL`). At level two the temporal PCA rows are swapped (left `PCAR`, right `PCAL`), and the left ventricle is coded `LVR`. Names, sides and levels are therefore taken from the values and the YAML, not the codes. These rows were read in the pinned label table, which the repository caches but does not keep; `read_definition` and `check_atlas_sides` test the values, not the codes.

The paper describes the template as being in Montreal Neurological Institute (MNI) coordinates. In the padded file used here, the brain centroid lay about 17 mm anterior and 20 mm inferior of the MNI152NLin6Asym brain-mask centroid (measured once; no file records it). The template was therefore registered image to image, not through CDMD's MNI field.

The label file names CC BY-SA 4.0 but links the CC BY legal code. Planum takes the stricter reading, CC BY-SA 4.0. Files derived for each brain stay under it, with the changes stated ([references](../reference/references.md)).

## Method

### Registration

`scripts/register_arterial_territories.py` checked its inputs before it registered anything. It compared the FreeSurfer build against the one the anatomy was reconstructed with (`freesurfer_build` in `config/model.yaml`, or the anatomy's own). `read_definition` refused a branch that was not an odd left value with the next even right value, and values that did not cover 1–32 once each. The script then fetched the three files by checksum, and `check_atlas_sides` required every odd value's centroid to lie left of the template midline and every even value's right. SynthMorph (FreeSurfer 8.2) then ran in two steps.

1. `mri_synthmorph register -m joint -j <threads> -t warp.nii.gz <template b0> mri/brain.mgz` registered the skull-stripped b0 to the skull-stripped T1-weighted image, with a joint affine and deformable transform.
2. `mri_synthmorph apply -m nearest warp.nii.gz <atlas> atlas.nii.gz` carried the atlas across by nearest neighbour.

The output grid was checked against the grid of `aseg`, FreeSurfer's segmentation of this brain. The values were rounded to `int16` and written to `mri/arterial-territories.mgz`, and the file was read back to verify that no value had changed. The checks, which score the registration before the step below, the acceptance limits, the pins and the FreeSurfer build went to `arterial-registration.json`. SynthMorph ran on the central processing unit (CPU). Its output is recorded by checksum, not expected to reproduce bit for bit.

### Acceptance

`arterial_territories.checks` scored the registered atlas against `aseg`, and `accept` stopped the script if any of four limits failed.

- The Dice coefficient between each lateral ventricle of `aseg` (labels 4 and 43) and the atlas's ventricle label (31 and 32) had to be ≥ 0.6 per side. The atlas's ventricle label spills into periventricular white matter, so the threshold is a lower bound.
- The share of `aseg` cerebellar cortex (labels 8 and 47) in the superior or inferior cerebellar territories had to be ≥ 95%.
- The share of `aseg` cerebral cortex and white matter (labels 2, 3, 41 and 42) in no territory, counting the ventricle labels as none, had to be ≤ 2%.
- Among the lateralised tissue that lies in a territory (left labels 2, 3, 8, 10–13, 17 and 18; right labels 41, 42, 47 and 49–54), the share in a territory of its own side, judged by the parity of the value, had to be ≥ 98%.

### Cerebral tissue under a cerebellar label

The atlas's superior cerebellar label rises past the tentorium into the occipitotemporal cortex, which the PCA supplies and no cerebellar artery does. `cerebral` gave every voxel under a vertebro-basilar label the nearest cerebral territory of its own side (Euclidean distance on the `aseg` grid). `load` kept that value in `aseg` cerebral cortex and white matter (labels 2, 3, 41 and 42) and left every other tissue as registered. On CDMD this changed 8,385 voxels of 1 mm³, of which 97.8% took a PCA lobar territory; on the MNI template 9,148 voxels, 98.1%. The nearest cerebral label lay a median 1.4 mm away and at most 5.7 mm.

The same overlap occurs on both brains, and it appears in the atlas's own template. Along the 4,311 columns of the template where a superior cerebellar label lies directly under a PCA label, the brightest b0 voxel within 12 mm, taken as the cerebrospinal fluid of the tentorial cleft, lay a median 4 mm below the border between the two labels (interquartile range 0 to 7 mm; measured once, no file records it).

### Cortical vertices

`cortical_index` mapped the atlas on the `aseg` grid to a 1-based territory index, with 0 for background and ventricles, after `cerebral` had replaced the vertebro-basilar labels everywhere: a cortical vertex is above the tentorium whatever `aseg` calls its voxel. `vertex_indices` gave each cortical vertex the index of the voxel nearest the midpoint of its pial and white positions. It fails if a sample leaves the grid. `partition_vertex_labels` carried the index onto the partitioned mesh by majority, as for [Yeo 7](functional-networks.md#method). The index is written as the vertex attribute `_TERRITORY` (`uint8`; 0 none). A cortical region's shares count its source vertices. The medial wall's own region and unmapped cortex carry no shares, although the medial wall's vertices are coloured by the atlas voxel beneath them (Fig. 1b).

### Volumetric shares

`compose` counted, for every label of `aseg`, `wmparc`, NextBrain and CerebNet on its own grid, the voxels falling in each territory. For this, `grid_counts` mapped each voxel through both grids' matrices to the nearest territory voxel, 2,000,000 voxels at a time. A teaching-set unit was counted on the grid the teaching set builds from (`unit_grids`), so a unit clipped below a NextBrain floor, such as the caudal medulla, has shares of its own. NextBrain's cortical labels (2001–2035 on each side) were counted on the index of the cortical vertices, because some of their voxels are not cortex in `aseg` and would keep a cerebellar territory. Fluid spaces take none: these are `aseg` labels 4, 5, 14, 15, 24, 30, 31, 43, 44, 62, 63 and 72, and teaching-set units made only of them. Shares ≥ 1% (`MINIMUM_FRACTION`) are stored as `territories`, largest first. The share in no territory is counted, not inferred, and stored as `territory_unassigned`.

A structure under 100 mm³ takes no shares ([registration landing](registration-landing.md#the-small-structure-rule)). It stores `territories_near` instead: the territories holding at least 1% of the labelled atlas voxels within 3 mm of it, largest first. On CDMD 344 structures are named this way (317 NextBrain, 27 teaching-set units; `small_structures_named` in `validation.json`). Of these, 82 are named by one territory and 262 by two to five, where a border passes within 3 mm. For each of the 67 one-territory structures that had shares before the rule, the name is the territory that held its largest share (a comparison made when the rule was introduced and stored in no file). The MNI template has no landing record, so there a structure under 100 mm³ takes no shares and names no territory.

### Regions and cut volume

`build_regions` made one cut-only region per branch and side, 30 in all (`arterial:<side>:<branch>`). Each region carries its colour, its major artery as system name, its voxel count, its volume and its placement, all measured on the parenchyma voxels its cut draws (`drawn`). The function fails if a branch has no voxel. `export_cut_atlas` gave every parenchyma voxel that the atlas reaches its branch label, over the `aparc.a2009s+aseg` labels, and wrote `tissues-arterial.volume` (unsigned 16-bit, cropped). Cerebrospinal fluid, ventricles, choroid plexus and vessel keep their FreeSurfer labels.

## Display

Colour **Arterial territories** (URL `colors=territory`) paints the cortex per vertex (Fig. 1a,b). `paletteTexture` (`network-colors.ts`) holds one colour per published territory, and each vertex's colour is looked up by its `_TERRITORY` index. `checkTerritories` throws on an index beyond the published territories. The material mixes the colour in by `territoryMix`, which is 1 only with no paint or ghost.

A deep structure drawn whole takes the territory holding ≥ 50% of it (`majorityTerritoryColor`), otherwise its tissue colour. A structure under 100 mm³ takes a territory's colour only when it is the sole territory to cover at least 1% of the labelled voxels within 3 mm of the structure.

A cut under this colour samples `tissues-arterial.volume` ([which labels a cut samples](sections-and-cuts.md#which-labels-a-cut-samples)). Each voxel shows its own territory, structure caps included, and nothing else is recoloured (Fig. 1c,d). The stage's surfaces keep painting per vertex. Only a build without the arterial volume paints a cut region by its majority territory, as the status line then says.

`SupplySection.svelte` (**Arterial territory**) lists a region's shares, of vertices for cortex and of voxels otherwise, and the unassigned share when it is ≥ 0.5%. For a structure under 100 mm³ it lists the names in `territories_near` without bars or percentages and says whether a border passes within 3 mm. Its closed line gives the largest share, or for such a structure the first two names, with the count when there are more. In the lesion report, `territoryRows` (`web/src/lib/core/lesion/report.ts`) gives each territory's share of the lesion volume that lies in any territory. Rows under 1% fold away.

The sheet of a territory opens with a definition and its references, from `data/region-definitions.yaml` ([internal anatomy](internal-anatomy.md#display)): the area it covers, the arteries that supply it and what a stroke there does. The areas named are those the atlas covers on both brains. Two definitions say that Liu et al. drew the territory from prior anatomical knowledge, having too few infarcts limited to it: the callosal territory of the anterior cerebral artery and the anterior choroidal and thalamoperforating territory.

### Find regions by territory

Set **Colour** to **Arterial territories**, unfold the key and choose **Find regions by territory**. Choose a single branch or all branches of a major group. Choose a second, disjoint set to require both in the same region. For example, choose MCA and PCA, open **Structures** on the CDMD teaching set and search for the left caudate. Expand the row to see the contributions of each branch. **Show on brain** selects that region and reveals it if hidden.

The lookup reads the region records in the current brain's `manifest.json`. It covers the chosen surface atlas and internal anatomy level, including regions hidden on the stage. Side refers to the **region**. Cut-only labels and unlabelled surfaces are outside the search. Cortical rows count vertices and structure rows count voxels. Each denominator is the entire region. The branch colours match the key, hatching denotes omitted shares and grey denotes samples without a territory label. Each group sums the listed branches only. An absent branch can be below the reporting threshold. For a pair the order is descending by the smaller of the two shares. Two labels in the same region do not establish adjacency, a watershed zone or dual blood supply.

On CDMD, **Nearby** searches the stored neighbourhood labels for small structures separately, with the same requirement that both choices occur for a pair. This list has no numerical shares. The MNI template has no such neighbourhoods. See [Volumetric shares](#volumetric-shares) and [Limitations](#limitations).

**Download matches (CSV)** includes every result for the selected list, name and side, including results beyond the first page. Each row represents one reported branch, including branches outside the query. Fractions are unrounded on a 0–1 scale. The group totals (`fraction_a` and `fraction_b`), unassigned and omitted fractions repeat for each branch of a region. Read these fields once per `region_id`. Nearby rows give the radius and leave all fractions blank. The file records the anatomy, annotation sources, registered atlas source and licence. The filters are local to the browser and do not change the shared view link.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Lateral ventricle Dice, left / right | ≥ 0.6 | 0.68 / 0.74 |
| Cerebellar cortex in the cerebellar territories | ≥ 95% | 97.3% |
| Cerebral cortex and white matter in no territory | ≤ 2% | 1.2% |
| Lateralised tissue in a territory of its own side | ≥ 98% | 99.6% |
| `arterial_territories.validate`; `_TERRITORY` check in `validate_atlas` | Report re-measures; every region, vertex field and share recomputes | Exact |
| `test_a_branch_must_be_an_odd_left_value_and_the_next_even_right_one` | Definition refused otherwise | Passes |
| `test_the_checks_score_this_brain_and_a_shifted_atlas_fails_acceptance` | A shifted atlas fails acceptance | Passes |
| `test_a_composition_counts_the_unassigned_share_rather_than_inferring_it` | Unassigned share counted | Passes |
| `test_the_published_deep_structures_fall_in_their_textbook_territories` | Deep structures in their textbook territories; fluid spaces in none | Passes |
| `test_no_cortex_takes_a_cerebellar_or_basilar_artery` | No cortical region of either anatomy, NextBrain's included, lists a vertebro-basilar territory; only `aseg` cerebral cortex and white matter differ from the registration | Passes |
| `test_cerebral_tissue_under_a_cerebellar_label_takes_its_sides_nearest_cerebral_territory` | The nearest label of the same side is taken, and a gap stays a gap | Passes |
| `test_every_territory_region_is_on_its_own_side_and_in_the_cut_labels` | 30 regions, each on its side | Passes |
| `network-colors.test.ts` | Territory index past the palette fails | Passes |

The first four rows are the acceptance checks, as measured on CDMD and recorded in `arterial-registration.json`. `arterial_territories.validate` reports 1,623 regions with shares and 344 small structures named (`arterial_territories` in `validation.json`).

`test_the_published_deep_structures_fall_in_their_textbook_territories` reads the published manifest. It requires the largest territory of the putamen to be the lateral lenticulostriate, that of the thalamus the posterior choroidal and thalamoperforating, and that of the hippocampus the anterior choroidal and thalamoperforating. It requires > 95% of the left cerebellar cortex to lie in the cerebellar arteries' territories, and the fluid spaces to carry no share. It also requires the teaching set's caudal medulla to have shares of its own that reach no thalamoperforating territory. On CDMD the largest territory holds 86.8% of the left putamen, 94.3% of the teaching set's left thalamus (95.4% of aseg's) and 56.7% of the left hippocampus, and the cerebellar arteries hold 97.9% of the left cerebellar cortex.

## Limitations

The territories are typical, not this brain's vessels. Collateral flow and variants such as a fetal posterior communicating artery move real territories by centimetres.

Anatomical studies differ from this atlas in six places. The sheet of each region concerned says so under its shares, where the disputed territory is the largest (`supply` in `data/region-definitions.yaml`). In the atlases without a straight gyrus, the regions concerned by the first are those with at least 40% of their pial surface on Destrieux's straight gyrus, medial orbital sulcus or suborbital sulcus, on either brain.

- The ACA supplies the straight gyrus and medial orbital cortex ([Perlmutter and Rhoton 1978](https://pubmed.ncbi.nlm.nih.gov/671075/); [Hoz et al. 2021](https://pubmed.ncbi.nlm.nih.gov/35350826/)). The atlas gives them to the frontal MCA territory: 93% and 99% of the left and right straight gyrus on CDMD, 94% and 99% on the template.
- The superior cerebellar artery supplies much of the dentate nucleus ([Marinković et al. 1995](https://pubmed.ncbi.nlm.nih.gov/8629230/); [Kim et al. 2019](https://pubmed.ncbi.nlm.nih.gov/31108077/)). The atlas gives the inferior cerebellar arteries 88% and 51% of the left and right nucleus on CDMD, 99% and 81% on the template.
- The superior cerebellar artery supplies most of the superior cerebellar peduncle ([Serrato-Avila et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35948221/)). The atlas gives the basilar territory 97% and 95% of the left and right peduncle on CDMD, 92% and 87% on the template.
- The posterior cerebral artery contributes much more to the hippocampus than the anterior choroidal artery ([Erdem et al. 1993](https://pubmed.ncbi.nlm.nih.gov/8331410/); [Marinković et al. 1992](https://pubmed.ncbi.nlm.nih.gov/1631758/)). The atlas gives the anterior choroidal and thalamoperforating territory 65% and 71% of the teaching set's left and right hippocampus on CDMD, 62% and 72% on the template.
- The recurrent artery of Heubner, a branch of the ACA, supplies the nucleus accumbens ([Feekes and Cassell 2006](https://pubmed.ncbi.nlm.nih.gov/16815876/)). The atlas gives the frontal MCA territory 40% and 49% of the left and right nucleus on CDMD, 42% and 58% on the template, more than any other.
- The vertebral arteries and their branches supply most of the medulla ([Salerno et al. 2022](https://pubmed.ncbi.nlm.nih.gov/34581223/)). The atlas has no vertebral territory, and gives the basilar territory over 99% and 89% of the left and right medulla on CDMD, 99% and 83% on the template.

The ACA territory rests on 29 cases. The lobar parts of the MCA and PCA follow gyri, and the callosal and anterior thalamoperforating territories rest on anatomical knowledge, rather than lesions ([Data](#data)).

Borders between major territories are where one territory's lesions give way to another's, not watershed zones. The authors also publish probability maps and border-zone probability-ratio maps (Liu et al. 2023, Data Records); Planum uses only the hard-bordered atlas, so it shows no border-zone probability.

The cortex above the cerebellum takes its territory from the nearest cerebral label, not from the atlas ([Cerebral tissue under a cerebellar label](#cerebral-tissue-under-a-cerebellar-label)). On CDMD this supplies 46% of the left and 33% of the right lateral occipitotemporal (fusiform) gyrus and 31% and 18% of the lingual gyri (Destrieux), so the border between the temporal and occipital PCA territories there is approximate.

Shares under 1% are omitted from the list but not counted as unassigned.

The files derived from the atlas stay under CC BY-SA 4.0.

## Code availability

Code
: [`scripts/register_arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_arterial_territories.py) (registration), [`brain_model/layers/arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/arterial_territories.py) (checks, vertex field, shares, regions, cut volume), called from [`brain_model/build.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/build.py)

Configuration
: [`config/arterial-territories.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/arterial-territories.yaml) (pins, acceptance limits, branches, colours); the `arterial_territories` layer in the anatomy's `layers` list in `config/model.yaml`

Tests
: [`tests/test_arterial_territories.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_arterial_territories.py), `web/src/lib/engine/render/network-colors.test.ts`

```bash
# needs FreeSurfer 8.2 (SynthMorph); rerun only after a reconstruction changes
uv run python scripts/register_arterial_territories.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_arterial_territories.py
```

