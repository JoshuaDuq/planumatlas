# Language network

**Circuits** › **Maps** › **Language network** colours each point of the cortex by the share of 804 people whose language areas include it, from the LanA atlas (Fig. 1). Each person read or heard sentences. The atlas defines their language areas as the 10% of surface vertices with the highest t-values for sentences versus a control, pooling both hemispheres. The atlas is carried onto each brain through the registration of its folding, so the map is a group's and not this brain's own. After the carry, the left hemisphere holds 0.619 of the overlap on CDMD against 0.612 on `fsaverage`, and parcel means correlate with `fsaverage`'s at r ≥ 0.969 ([Validation](#validation)). It is published for sub_013 of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and for the Montreal Neurological Institute (MNI) template.

```{figure} figures/language-network-1-light.webp
:alt: Three panels. a, the left hemisphere of CDMD from its lateral side, grey, with red to yellow along the superior temporal sulcus and gyrus and over the inferior frontal gyrus. b, the right hemisphere from its lateral side, with less of it coloured, mostly red, along the superior temporal sulcus and over the frontal lobe. c, the map's panel, with the key, the share of each hemisphere's cortex at 10, 25 and 50% of people and above, and what the map leaves out.
:name: fig-language-network-1

**The language network's overlap across 804 people on both hemispheres.** **a**, [The left hemisphere from its lateral side](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=language-network&internal=0&colors=tissue&view=left), as the map opens. Each vertex takes the share of the 804 people whose language areas include it, red at 10% to yellow at 90%; under 10% the cortex stays grey. **b**, [The right hemisphere from its lateral side](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=language-network&internal=0&colors=tissue&view=right). **c**, The map's panel. Its table gives each hemisphere's share of cortex at each share of people: at 10% or more, 38% of the left hemisphere's cortex and 24% of the right's. The left hemisphere holds 62% of the overlap summed over the cortex, and the highest share is 90% on the left and 80% on the right. Panels **a** and **b** show CDMD `sub_013` under the Destrieux atlas, and scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Detail |
| :--- | :--- |
| Atlas | LanA, the probabilistic language atlas ([Lipkin et al. 2022](../reference/references.md#group-data-and-templates)), surface version on `fsaverage`: `FS/LH_LanA_n804.nii.gz` and `FS/RH_LanA_n804.nii.gz` from `FS Atlas.zip` on [figshare](https://doi.org/10.6084/m9.figshare.20425209.v1), the archive and each map pinned by SHA-256 in `config/language-network.yaml`; CC BY 4.0 |
| Localiser | Per person, reading or listening to sentences against lists of non-words or degraded speech; the 10% of vertices with the highest response, pooled across both hemispheres |
| Registration | Each brain's `?h.sphere.reg` against `fsaverage`'s |

`scripts/fetch_language_network.py` downloads the archive, checks it and writes both maps unchanged to `data/fsaverage/surf/?h.LanA_n804.nii.gz` (pinned in `data/sources.json`), so a build reads no file from outside the repository.

| Published | Content |
| :--- | :--- |
| `language-<atlas>.field` | One byte per vertex of `cortex-<atlas>.glb`, region by region in the manifest's region order, each region's in its mesh's vertex order: round(255 × share). CDMD: Destrieux 358,511 bytes (229 kB compressed), HCP-MMP 447,870, Julich-Brain 422,464, Schaefer 434,569, Desikan-Killiany 296,804; the template 337,167 to 507,207 |
| `language-network.volume` | The same bytes on the native 1 mm grid, for [Linked MRI](linked-mri.md): each cortex voxel in the grey ribbon holds its nearest pial or white vertex's byte, every other voxel 0. `uint8`, cropped to the non-zero voxels and one voxel about them: CDMD 130 × 104 × 148 (349 kB compressed), the template 132 × 123 × 165 (425 kB) |
| `manifest.json` › `language_network` | The files, the display range, each hemisphere's cortex at 10, 25 and 50% of people and its highest share, the left share and the validation below |

## Method

`brain_model/layers/language_network.py` reads both maps and checks that each value is a share of 804 people and that each hemisphere's maximum is the published one (0.90 left, 0.80 right). Each cortex vertex of the brain takes the value of its nearest `fsaverage` vertex on the registered spheres; the medial wall is 0. A vertex that the parcel borders add takes the mean of the cortex vertices it is made from. Areas are measured on the mid-thickness surface. The left share is the left hemisphere's part of the share summed over cortex area.

For Linked MRI each cortex voxel of `aparc.a2009s+aseg.mgz` (11101–11199 left, 12101–12199 right) inside `ribbon.mgz` takes the byte of its nearest pial or white vertex, the rule that projects a surface atlas onto the cut ([sections and cuts](sections-and-cuts.md#label-volumes); `ribbon_vertices`). Every other voxel is 0.

In the viewer the shown atlas's file downloads when the map first opens, and again for another atlas chosen while it is open. Each mesh reads its bytes from a small texture by vertex index (`gl_VertexID`), through the slot the body map uses, so the map adds no vertex attribute to the cortex. The two maps take turns in the slot: opening one clears the other at once.

The volume downloads the first time the map is shown with Linked MRI open, after the files that a first visit needs. The planes read it as they read the reader's maps ([overlays](overlays.md#sampling)): trilinear between the voxels that hold a share, where those carry half the weight or more. The map therefore ends halfway between a ribbon voxel and the zero voxel beside it.

## Display

The cortex is grey, and a share of 10% or more takes FSL's red–yellow scale, red at 10% to yellow at 90%, held above. The panel's key gives the range. Its table gives each hemisphere's share of cortex at 10, 25 and 50% of people, and a note under it the left share and each hemisphere's highest share. The map opens from the left on both hemispheres, uncut and opaque, with the internal anatomy hidden, nothing selected and **Colour** set to **Tissue**; leaving it restores the earlier view, colour included. The URL parameter is `map=language-network`. Search also finds the map by "language map".

On [Linked MRI](linked-mri.md) the planes and serial sections draw the map as they draw a paint: opaque over the scan whatever the window, over any paint and the selection's tint, under the selection's outline and the reader's maps. Under 10% the scan keeps its grey.

## Language overlap by region

Open **Language overlap by region** in the map panel to ask how much of each cortical label reaches a chosen group overlap. Pick an atlas, hemisphere and threshold from 10 to 90%. Search by name, original label or Planum ID. Choose a region to see how its count changes across thresholds, or go to the first voxel with its highest stored value in **Linked MRI**. This action keeps the stage atlas and the map’s own colour scale, which begins at 10%. The table settings stay local.

The input is the [LanA group overlap](https://doi.org/10.6084/m9.figshare.20425209.v1) of [Lipkin et al.](https://doi.org/10.1038/s41597-022-01645-3), CC BY 4.0. Planum matches native voxel centres between `language-network.volume` and the chosen [label grid](sections-and-cuts.md#label-volumes) using their integer crop offsets in surface RAS. It rejects a different basis, a fractional offset and a positive value without either a cortical label or an explicit unassigned cortical voxel. A region’s denominator counts every 1 mm³ voxel with its label, including zeros and centres outside the cropped map. Destrieux retains the original voxel labels, which can extend beyond the ribbon. The other four atlases project surface labels into the ribbon. These volume fractions differ from the area fractions in the main panel.

The minimum count at threshold *t* percent is the ceiling of 804 × *t* / 100. For each positive byte *q*, keep the integers from (q − 0.5) × 804 / 255 − 0.01 to (q + 0.5) × 804 / 255 + 0.01 inclusive. This covers both half-byte boundaries and the source tolerance in [Validation](#validation). Count a voxel toward the lower bound when every retained count reaches the threshold, toward the upper when any does. For instance, byte 127 permits 399–402 people. At 50%, it enters only the upper bound. Zero also encodes off-ribbon voxels and never reaches an offered threshold. The intervals describe encoding precision alone. An unrepresented label has no fraction. Missing coverage cannot exclude a role in language.

The panel shows the lower bound alone: the voxels certain to reach the threshold. The list ranks regions by that fraction, that count or the highest byte. Ties at the maximum are reported together with the centre of the first one in file order (first axis fastest). A voxel with a stored fraction below 10% has no MRI jump. Totals and CSV include the chosen hemispheres’ explicit gaps and ignore the text filter. The CSV gives both bounds, source files, peak positions in this anatomy’s FreeSurfer surface RAS (and, on the MNI template, in MNI152NLin2009cAsym millimetres), references and the HCP acknowledgement for HCP-MMP.

## Validation

A gate, set before either map was downloaded, held the source, the carry to each brain and the map's agreement with other evidence. Every build and `brain_model.validate` recheck the first five criteria and refuse a brain that fails one (`language_network.read_map` and `check`). The last two were checked once, at the gate. `validate` also requires the published files and record to be what the pinned maps give now, in each mesh's vertex order (`check_order`). The volume, placed on the source grid, must equal the ribbon's bytes voxel for voxel, with a voxel of zeros about the cortex (`check_volume`).

| Criterion | Bar | Result |
| :--- | :--- | :--- |
| Source: values are shares of 804 people; maxima as published | 804 × value within 0.01 of a whole number; maxima within 0.005 of 0.90 and 0.80 | 2.4 × 10⁻⁵; 0.903 and 0.796 |
| Left share on the brain against `fsaverage`'s (0.612) | within 0.02 | CDMD 0.619, template 0.613 |
| Core: the Destrieux parcel with the most area at 90% of the hemisphere's maximum or more | `fsaverage`'s | `S_temporal_sup` in each hemisphere of both brains |
| Profile: Pearson r of Destrieux parcel means against `fsaverage`'s, parcels of 100 mm² or more | ≥ 0.95 | CDMD 0.979 / 0.969, template 0.984 / 0.971 (left / right) |
| Landmarks: an inferior frontal and a lateral temporal parcel among the left's ten highest | both | both, on `fsaverage` and both brains |
| Neurosynth: the left's ten highest HCP-MMP areas among the twenty highest for "language" | ≥ 6 of 10 | 6 (55b, A5, IFSp, STSdp, STSvp, TPOJ1); chance about 1 |
| Lateralisation on `fsaverage` | left share ≥ 0.55 | 0.612 |

## Limitations

The map is a group overlap of 804 other people, carried onto each brain through the registration of its folding: it is not this brain's own language network, and where language lies varies between people. Its authors advise an individual localiser wherever one can be run. The contrast picks out high-level comprehension and production of language; hearing speech sounds and moving the mouth to speak lie largely outside it. Each person's tenth of cortex is pooled across both hemispheres, so a person whose network is strongly left-lateralised adds little on the right. The nearest-vertex carry can miss a single peak vertex, so a brain's highest share can sit slightly under `fsaverage`'s (CDMD 0.899 against 0.903 on the left). The 3D cut faces show tissue, not the map. Linked MRI draws it on the 1 mm ribbon, so it is coarser there than on the surface, and cortex that `ribbon.mgz` leaves out of the ribbon takes no share.

## Code availability

Code
: [`brain_model/layers/language_network.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/language_network.py), [`scripts/fetch_language_network.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_language_network.py), [`web/src/lib/engine/model/circuit-maps.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/model/circuit-maps.ts), [`web/src/lib/engine/model/language-network.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/model/language-network.ts), [`web/src/lib/engine/slices/sections.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/slices/sections.ts), [`web/src/features/circuits/LanguageNetwork.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/circuits/LanguageNetwork.svelte)

Configuration
: [`config/language-network.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/language-network.yaml); `language_network` in an anatomy's `layers` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml)

Tests
: `tests/test_language_network.py`, `web/src/lib/core/learning/language-network.test.ts`, `web/src/lib/engine/model/brain-atlas.test.ts`, `web/src/lib/engine/model/language-network.test.ts`, `web/src/lib/engine/slices/sampling.test.ts`, `web/src/lib/engine/slices/sections.test.ts`, `web/src/features/sections/mpr-plane-cache.svelte.test.ts`, `web/src/lib/engine/model/body-map.test.ts`, `web/src/lib/engine/render/body-map.svelte.test.ts`, `web/src/lib/state/language-network.svelte.test.ts`, `web/src/lib/controller/lesson.test.ts`, `web/src/features/circuits/LanguageNetwork.svelte.test.ts`

```bash
uv run python scripts/fetch_language_network.py
uv run python -m brain_model.build --anatomy cdmd --only language_network
uv run pytest tests/test_language_network.py
npm test --prefix web -- language-network
```
