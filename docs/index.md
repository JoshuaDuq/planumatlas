# Planum methods

```{rst-class} hero-lede
How each feature of the Planum brain atlas is built, displayed and validated.
```

Planum is an atlas of the human brain that draws cortical and deep parcellations, white-matter tracts and published group findings on one anatomy, so that they can be read against one another (Fig. 1). The anatomy is a single healthy adult, subject `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD; [Tian et al., 2022](reference/references.md#reference-datasets-and-tools)), reconstructed from its T1-weighted scan with FreeSurfer 8.2 and tracked from its own diffusion scan. The MNI template can be chosen instead. A reader's own T1-weighted scan can also be opened as the subject, segmented in the browser ([your scan](features/your-scan.md)). A layer carried onto this brain from a template arrives with an error. Its agreement with this brain's own labels, where it has them, is reported [below](#how-accurate).

Each page documents one feature in a fixed order: data, method, display, validation, limitations and code availability. Every parameter and measured value is taken from the repository's code, published files and tests. Planum is for research and education. It is not a medical device and must not inform diagnosis, treatment or any other clinical decision.

```{figure} ../.github/assets/readme/overview-light.webp
:alt: Three panels. a, the brain seen from the front in an exploded view, the two hemispheres in Destrieux colours pulled apart sideways, with the deep structures in NextBrain colours spread apart one by one between them, the corpus callosum on the midline, and the brainstem, cerebellum and cervical cord below. b, the left arcuate fasciculus and corticospinal tract inside a translucent cortex, coloured by orientation. c, the left hemisphere with language areas painted in three blues, and a key of the three z bands under it.
:name: fig-index-1

**Anatomy, tracts and group evidence on one brain.** All panels show CDMD `sub_013`. **a**, [Exploded view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&view=anterior&explode=1), seen from the front. The hemispheres carry the Destrieux parcels and the deep structures are NextBrain's. Each structure is moved whole along its own direction from the centre until it clears the structures nearer the centre ([dissection and display](features/dissection-and-display.md#exploded-view)); the caudate, putamen and lateral ventricle of each side move as one piece. The cerebellar lobules, corpus callosum and ventricles are those of the teaching set, drawn on this level. **b**, [Left arcuate fasciculus and corticospinal tract](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left) reconstructed from the subject's own diffusion MRI, seen from the left inside a cortex at 16% opacity. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior). **c**, [Neurosynth consistency map for language](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=language), averaged within HCP-MMP areas and seen from the left. Areas with a mean *z* of at least 3 are painted in the three bands of the key; unpainted cortex is below that threshold. Scale bars are valid at the depth of the camera's target.
```

(why-one-brain)=
## Why one brain

The subject
: One of the 26 healthy adults of the MGH CDMD ([Tian et al., 2022](reference/references.md#reference-datasets-and-tools); CC0). The cohort was aged 22 to 72 years (17 women and 9 men) and was scanned on a system with gradients of up to 300 mT/m. The paper reports age and sex for the group only.

The choice
: The build configuration (`config/model.yaml`) records that `sub_013` was chosen among the dataset's 33 published FreeSurfer 6 reconstructions (26 participants and seven rescans) for the fewest surface defect holes (14). Its field of view reaches the cervical cord, its diffusion scan has eight *b*-values at each of two diffusion times, and its data are in the public domain. Planum reconstructed it again from the same T1-weighted scan with FreeSurfer 8.2 (8 defect holes before repair; [internal anatomy](features/internal-anatomy.md), [tracts](features/tracts.md)).

The alternative
: A template's folds are an average, which smooths them where people differ, and its tracts come from other people's diffusion scans. In Planum the surfaces, sections, MRI and tracts all come from one person (Fig. 1).

The cost
: Group data must be registered onto this brain. Surface atlases arrive through `fsaverage` sphere registration ([cortical atlases](features/cortical-atlases.md)). Group volumes arrive through a SynthMorph registration of the template each one is drawn on. Coordinates and a reader's own maps arrive through that of two MNI templates: after it, deep grey matter and the lateral ventricles overlap this brain's own at Dice 0.80–0.92 and cortex at 0.72–0.74. A single cortical parcel looked up from template space agrees with this brain's own parcellation at only 47% of points in template cortex (65% where the point lands in a parcel), and a landing that misses lies a median of 1.6 mm from the parcel's nearest voxel (90th percentile 5.4 mm). **Coordinate** therefore reports each region's share of a sphere of 5 mm radius ([published coordinates](features/published-coordinates.md)). Fine structures land a median of 1.2 mm from this brain's own and overlap poorly below about 100 mm³, so a structure that small takes no value from a registered map; for a published atlas it lists the territories or networks within 3 mm instead ([registration landing](features/registration-landing.md)).

The template
: The MNI template (ICBM 152 2009c, drawn at 0.9 of its size) can be chosen as the brain instead. Coordinates and maps in its space are then placed with no registration, and its tracts are those of a population-averaged atlas. Its folds are smoothed, and it has no spinal cord ([MNI template](features/mni-template.md)).

The limit
: One person's folding is not typical everywhere, and one brain cannot show how much people differ.

(how-accurate)=
## How accurate it is

Each value in Table 1 was measured on CDMD `sub_013`, except where the template is named, and comes from the Validation section of the page named beside it.

**Table 1 | Measured accuracy and agreement of what Planum draws.** Dice, Dice overlap coefficient (0, no overlap; 1, identical).

| What is read | What was measured | Page |
| :--- | :--- | :--- |
| The surface of a deep structure | Smoothing moves no point of the surface by more than 0.6 mm and moves no voxel centre across it. A few thin structures are drawn from another surface, because their own voxels break into pieces | [Internal anatomy](features/internal-anatomy.md) |
| HCP-MMP, Julich-Brain and Schaefer areas | Carried from `fsaverage` through registered spheres. FreeSurfer's own parcellations, carried the same way, agree with the subject's on 94% (Desikan-Killiany) and 83–84% (Destrieux) of the cortex | [Cortical atlases](features/cortical-atlases.md) |
| The outline of a deep structure | NextBrain and FreeSurfer's aseg agree at Dice 0.77–0.89 on the 0.4 mm grid | [Segmentation agreement](features/segmentation-agreement.md) |
| A coordinate from an MNI template | Deep grey matter and the lateral ventricles overlap at Dice 0.80–0.92 and cortex at 0.72–0.74 across the two templates; a point carried there and back returns within 0.06 mm (median) | [Published coordinates](features/published-coordinates.md) |
| A structure carried from the template | Its centre lands a median of 1.2 mm from this brain's own (90th percentile 2.9 mm); a structure under 100 mm³ takes no value from a registered map | [Registration landing](features/registration-landing.md) |
| A cortical parcel looked up from template space | Agrees with this brain's own parcellation for 47% of points in template cortex (65% where the point lands in a parcel), a miss lying a median of 1.6 mm from the parcel, so **Coordinate** reports shares of a sphere of 5 mm radius | [Published coordinates](features/published-coordinates.md) |
| A structure of a reader's own scan | MindSnap's labels and FreeSurfer 8.2's aseg overlap at a median Dice of 0.858 over 32 structures in 21 healthy adults aged 20 to 32 and 60 to 86 (0.779 to 0.872 per scan, falling with age); agreement, not accuracy | [Your scan](features/your-scan.md) |
| Tracts on the template | 93.4% of the published streamline length of the averaged atlas's 23 bundles lies in the template's white matter | [Tracts](features/tracts.md) |

(methods)=
## Methods by feature

::::{container} methods-directory

:::{container}
<h3 id="stage-and-tools">Stage and tools</h3>

- [Sections and cuts](features/sections-and-cuts.md)
- [Linked MRI](features/linked-mri.md)
- [Dissection and display](features/dissection-and-display.md)
- [Lesion report](features/lesion-report.md)
- [Published coordinates](features/published-coordinates.md)
- [Overlays](features/overlays.md)
- [Sharing and snapshots](features/sharing-and-snapshots.md)
- [Claude connector](features/claude-connector.md)
:::

:::{container}
<h3 id="anatomy">Anatomy</h3>

- [Cortical atlases](features/cortical-atlases.md)
- [Atlas comparison](features/atlas-comparison.md)
- [Internal anatomy](features/internal-anatomy.md)
- [Boundary certainty](features/boundary-certainty.md)
- [Segmentation agreement](features/segmentation-agreement.md)
- [Donor tissue](features/donor-tissue.md)
- [Registration landing](features/registration-landing.md)
- [MNI template](features/mni-template.md)
- [Your scan](features/your-scan.md)
- [Spinal cord](features/spinal-cord.md)
- [Arousal nuclei](features/arousal-nuclei.md)
- [Tracts](features/tracts.md)
:::

:::{container}
<h3 id="functional-and-vascular-layers">Functional and vascular layers</h3>

- [Functional networks](features/functional-networks.md)
- [Functional divisions](features/functional-divisions.md)
- [Cerebellar functions](features/cerebellar-functions.md)
- [Striatal networks](features/striatal-networks.md)
- [Arterial territories](features/arterial-territories.md)
- [Receptor fingerprints](features/receptor-fingerprints.md)
- [Cell density by layer](features/cortical-layers.md)
- [Cortical thickness](features/cortical-thickness.md)
- [Sulcal depth](features/sulcal-depth.md)
- [Body map](features/body-map.md)
- [Language network](features/language-network.md)
:::

:::{container}
<h3 id="evidence-and-tours">Evidence and tours</h3>

- [Functions](features/functions.md)
- [Deficits](features/deficits.md)
- [Circuits](features/circuits.md)
- [Visual field map](features/visual-field-map.md)
- [Stroke cases](features/stroke-cases.md)
- [Stimulation responses](features/stimulation-responses.md)
- [Functional connectivity](features/functional-connectivity.md)
- [Disorder effects](features/disorder-effects.md)
:::

::::

The sources, their citations and the terms of their data are listed in [References](reference/references.md).

## Common basis

Subject
: MGH Connectome Diffusion Microstructure Dataset (CDMD) `sub_013`; FreeSurfer 8.2 reconstruction of its T1-weighted scan ([Tian et al., 2022](reference/references.md#reference-datasets-and-tools)).

Template
: MNI152NLin2009cAsym drawn at 0.9 of its size, reconstructed and segmented as CDMD is ([MNI template](features/mni-template.md)). Pages describe CDMD unless they name the template.

Coordinate frame
: FreeSurfer surface RAS in millimetres ($+R$ right, $+A$ anterior, $+S$ superior), centred on the conformed 256³ volume. Every coordinate, cut position and crosshair in these pages uses this frame unless MNI152 is named.

Build
: An offline Python compiler (`brain_model`) turns the reconstruction and source atlases into meshes (glTF), gzipped categorical label volumes and JSON layers under `public/models/<anatomy>/` (`cdmd`, `mni152`). A WebGL 2 viewer on Three.js (`web/`) renders them in the browser.

Validation
: The compiler writes its measurements to `validation.json`. Each page's Validation table lists the tests that check the feature and the values they measure.

## Data availability

The published models and tracts are in the repository under `public/models/` and `public/diffusion/`, with the measurements of each build in `validation.json` and the origin of each tract file in `provenance.json`. Third-party data keep the terms of their origin, which [References](reference/references.md#licences) lists with the acknowledgement each source requires.

(code-availability)=
## Code availability

The viewer, the compiler, the published assets and these pages are in one repository, [JoshuaDuq/planumatlas](https://github.com/JoshuaDuq/planumatlas), under the GNU AGPL 3.0 or later. Each methods page ends with the code, configuration, tests and commands of its feature.

The pages are built by Sphinx from `docs/`, on Python 3.13, and any warning stops the build.

```bash
uv sync --locked --group docs
uv run sphinx-build -W -b html -d docs/_build/doctrees docs docs/_build/html
```

Every figure of these pages and of the README is regenerated by one script, [`scripts/figures.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/figures.mjs), from the figure definitions in [`scripts/figure-definitions.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/figure-definitions.mjs).

```bash
npm ci --prefix web
npx --prefix web playwright install chromium
npm run dev --prefix web          # in a second terminal: the viewer at http://127.0.0.1:5173/
node scripts/figures.mjs          # every figure; name figures to render only those
node scripts/figures.mjs --links  # each legend's live-view links against the captured states
```

Each anatomical panel is a capture of the viewer in headless Chromium: the stage, a plane of Linked MRI, a panel of the interface or a saved image. Captures are cropped and composed and are never recoloured. The script draws the panel letters, the scale bars, which it takes from the viewer's own, and the colour keys, which it reads from the stage's. A legend's link to a live view is the state the script captured, and the script stops if the viewer rewrites a state. Plots are drawn by [`scripts/figure_plots.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/figure_plots.py) from the published files alone, with Matplotlib 3.11.2 run through uv, and series colours come from the palette for colour-blind readers presented by Wong (2011; *Nature Methods* 8, 441, [doi:10.1038/nmeth.1618](https://doi.org/10.1038/nmeth.1618), PMID 21774112). The figure of [Your scan](features/your-scan.md) opens the published T1 of CDMD `sub_013` as a reader's scan in each of its panels, so it takes about a minute a panel on a computer with WebGPU; those panels are captured in the full Chromium build that Playwright installs, because on Windows its headless shell cannot give the surface fit a WebGPU device. Passing `https://planumatlas.com/` as the first argument renders from the live site instead of the working tree.

Figures follow Nature's specifications for research figures where they apply to a web page: 2,400 px for the 183 mm double-column width, lowercase bold panel letters at 8 pt, other text at 7 pt, a height of no more than 170 mm, and scale bars in place of magnifications. They depart from them in four ways. The typeface is Source Sans 3, the face of these pages' captions, not Helvetica or Arial. Figures are WebP rasters, not vector files. Each figure comes in a light and a dark version, with a transparent ground, to follow the theme. Panels of the interface keep the viewer's own type sizes, drawn at 1.9 figure pixels per CSS pixel.

```{toctree}
:hidden:
:caption: Stage and tools

features/sections-and-cuts
features/linked-mri
features/dissection-and-display
features/lesion-report
features/published-coordinates
features/overlays
features/sharing-and-snapshots
features/claude-connector
```

```{toctree}
:hidden:
:caption: Anatomy

features/cortical-atlases
features/atlas-comparison
features/internal-anatomy
features/boundary-certainty
features/segmentation-agreement
features/donor-tissue
features/registration-landing
features/mni-template
features/your-scan
features/spinal-cord
features/arousal-nuclei
features/tracts
```

```{toctree}
:hidden:
:caption: Functional and vascular layers

features/functional-networks
features/functional-divisions
features/cerebellar-functions
features/striatal-networks
features/arterial-territories
features/receptor-fingerprints
features/cortical-layers
features/cortical-thickness
features/sulcal-depth
features/body-map
features/language-network
```

```{toctree}
:hidden:
:caption: Evidence and tours

features/functions
features/deficits
features/circuits
features/visual-field-map
features/stroke-cases
features/stimulation-responses
features/functional-connectivity
features/disorder-effects
```

```{toctree}
:hidden:
:caption: References

reference/references
reference/connector-privacy
```

```{toctree}
:hidden:
:caption: Project

Open the viewer <https://planumatlas.com/>
Source on GitHub <https://github.com/JoshuaDuq/planumatlas>
```
